# endpointi za prijave na prilike: predaja, povlacenje i dopuna (umjetnik),
# pregled, zahtjev za dopunu i odabir pobjednika (organizator) te sudjelovanja na profilu
# privitci su u istom bucketu kao djela, u mapi "prijave" (vidi kljuc_datoteke_prijave u jezgra/s3.py)

import uuid

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.auth.ovisnosti import TrenutniKorisnik, get_current_user, require_role
from app.auth.sesija import Uloga
from app.datoteke.rute import PostavkeMedia, dohvati_postavke_media
from app.jezgra.baza import get_db
from app.prijave.modeli import (
    MojaPrijava,
    OdabirUnos,
    PrijavaDetalji,
    PrijavaUPopisu,
    Sudjelovanje,
    SudjelovanjeUnos,
    ZahtjevZaDopunuUnos,
)
from app.prijave.pomocne import (
    dohvati_datoteke_prijave,
    dohvati_prijavu,
    dohvati_sudjelovanja,
    obrisi_s3_objekte,
    ocisti_poruku,
    prijava_organizatora,
    prijave_otvorene,
    procitaj_dopunu,
    procitaj_prijavu,
    provjeri_djela,
    provjeri_privitke,
    slozi_detalje,
    spremi_privitke_i_commitaj,
    upisi_djela,
    vlastita_prijava,
)
from app.prilike.pomocne import vlastita_prilika

router = APIRouter(prefix="/prijave", tags=["prijave"])

# organizator smije traziti dopunu samo prije pocetka odabira
# a prijava ne smije vec cekati dopunu jer smije imati samo jedan otvoreni zahtjev (ux_otvorena_dopuna)
STATUSI_PRILIKE_ZA_DOPUNU = ("otvoreno_za_prijave", "prijave_zatvorene")
STATUSI_PRIJAVE_ZA_DOPUNU = ("predana", "u_pregledu")


# rute s fiksnim putanjama (/moje, /sudjelovanja, /prilika/...) moraju biti iznad GET /{prijava_id}


# predaja prijave, zahtjev je multipart: "data" je JSON (PrijavaUnos), a "files" su privitci
@router.post("", response_model=PrijavaDetalji, status_code=status.HTTP_201_CREATED)
def predaj_prijavu(
    data: str = Form(),
    files: list[UploadFile] | None = None,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    postavke: PostavkeMedia = Depends(dohvati_postavke_media),
    db: Session = Depends(get_db),
):
    unos = procitaj_prijavu(data)
    umjetnik_id = trenutni.korisnik.id

    prilika = db.execute(
        text("SELECT id, status, prijave_do FROM prilike WHERE id = :id AND uklonjeno_zbog IS NULL"),
        {"id": unos.prilika_id},
    ).first()
    if prilika is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prilika nije pronađena.")
    if not prijave_otvorene(prilika.status, prilika.prijave_do):
        raise HTTPException(status.HTTP_409_CONFLICT, "Prijave na ovu priliku nisu otvorene.")

    postojeca = db.execute(
        text("SELECT id FROM prijave WHERE prilika_id = :prilika_id AND umjetnik_id = :umjetnik_id"),
        {"prilika_id": prilika.id, "umjetnik_id": umjetnik_id},
    ).first()
    if postojeca is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Već si se prijavio/la na ovu priliku.")

    poruka = ocisti_poruku(unos.poruka)
    djela = provjeri_djela(db, umjetnik_id, unos.djela)
    privitci = []
    if files is not None:
        privitci = files
    provjeri_privitke(privitci, postavke, postojece=0)

    prijava_id = db.execute(
        text("""
            INSERT INTO prijave (prilika_id, umjetnik_id, poruka)
            VALUES (:prilika_id, :umjetnik_id, :poruka)
            RETURNING id
        """),
        {"prilika_id": prilika.id, "umjetnik_id": umjetnik_id, "poruka": poruka},
    ).scalar_one()
    upisi_djela(db, prijava_id, umjetnik_id, djela)
    spremi_privitke_i_commitaj(db, prilika.id, prijava_id, privitci)

    return slozi_detalje(db, dohvati_prijavu(db, prijava_id), za_umjetnika=True)


# sve prijave prijavljenog umjetnika, najnovije prve
# razlog odbijanja vidi se samo kod odbijene prijave, a poruka_dopune je poruka otvorenog zahtjeva za dopunu
@router.get("/moje", response_model=list[MojaPrijava])
def moje_prijave(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    db: Session = Depends(get_db),
):
    redovi = db.execute(
        text("""
            SELECT p.id, p.prilika_id, pr.naziv AS naziv_prilike, pr.status AS status_prilike,
                   pr.prijave_do, p.status, p.trenutak_prijave, p.razlog_odbijanja,
                   z.poruka AS poruka_dopune
            FROM prijave p
            JOIN prilike pr ON pr.id = p.prilika_id
            LEFT JOIN zahtjevi_za_dopunu z ON z.prijava_id = p.id AND z.trenutak_dopune IS NULL
            WHERE p.umjetnik_id = :umjetnik_id AND pr.uklonjeno_zbog IS NULL
            ORDER BY p.trenutak_prijave DESC
        """),
        {"umjetnik_id": trenutni.korisnik.id},
    ).all()

    prijave = []
    for redak in redovi:
        razlog_odbijanja = None
        if redak.status == "odbijena":
            razlog_odbijanja = redak.razlog_odbijanja

        prijave.append({
            "id": redak.id,
            "prilika_id": redak.prilika_id,
            "naziv_prilike": redak.naziv_prilike,
            "status_prilike": redak.status_prilike,
            "prijave_do": redak.prijave_do,
            "status": redak.status,
            "trenutak_prijave": redak.trenutak_prijave,
            "razlog_odbijanja": razlog_odbijanja,
            "poruka_dopune": redak.poruka_dopune,
        })
    return prijave


# sudjelovanja prijavljenog umjetnika (i skrivena, da ih moze ponovno prikazati)
@router.get("/sudjelovanja", response_model=list[Sudjelovanje])
def moja_sudjelovanja(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    db: Session = Depends(get_db),
):
    return dohvati_sudjelovanja(db, trenutni.korisnik.id, samo_vidljiva=False)


# javna sudjelovanja umjetnika, za javni profil; za nepostojeceg umjetnika vraca se prazna lista
@router.get("/sudjelovanja/{umjetnik_id}", response_model=list[Sudjelovanje])
def sudjelovanja_umjetnika(umjetnik_id: uuid.UUID, db: Session = Depends(get_db)):
    return dohvati_sudjelovanja(db, umjetnik_id, samo_vidljiva=True)


# sve prijave na prilici organizatora, redom kako su stigle
# vlastita_prilika (prilike/pomocne.py) vraca 404 ako prilika nije organizatorova
@router.get("/prilika/{prilika_id}", response_model=list[PrijavaUPopisu])
def prijave_na_prilici(
    prilika: Row = Depends(vlastita_prilika),
    db: Session = Depends(get_db),
):
    return db.execute(
        text("""
            SELECT p.id, p.umjetnik_id, u.ime_prezime, p.trenutak_prijave, p.status,
                   p.oznacena_kao_pobjednik, p.razlog_odbijanja
            FROM prijave p
            JOIN umjetnici u ON u.id = p.umjetnik_id
            WHERE p.prilika_id = :prilika_id
            ORDER BY p.trenutak_prijave
        """),
        {"prilika_id": prilika.id},
    ).mappings().all()


# detalji prijave za umjetnika koji ju je predao ili organizatora prilike, ostali dobivaju 404
# kad je organizator prvi put otvori, prijava iz "predana" prelazi u "u_pregledu"
@router.get("/{prijava_id}", response_model=PrijavaDetalji)
def dohvati_prijavu_po_id(
    prijava_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    prijava = dohvati_prijavu(db, prijava_id)
    if prijava is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")

    je_vlasnik = trenutni.uloga == Uloga.umjetnik and trenutni.korisnik.id == prijava.umjetnik_id
    if je_vlasnik:
        return slozi_detalje(db, prijava, za_umjetnika=True)

    je_organizator = trenutni.uloga == Uloga.organizator and trenutni.korisnik.id == prijava.organizator_id
    if not je_organizator:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")

    if prijava.status == "predana":
        db.execute(text("UPDATE prijave SET status = 'u_pregledu' WHERE id = :id"), {"id": prijava.id})
        db.commit()
        # ponovno citanje da odgovor ima novi status
        prijava = dohvati_prijavu(db, prijava.id)

    return slozi_detalje(db, prijava, za_umjetnika=False)


# povlacenje prijave: brise se zajedno s djelima, privitcima i zahtjevima (ON DELETE CASCADE)
# dopusteno samo dok su prijave na prilici otvorene, poslije toga 409
@router.delete("/{prijava_id}", status_code=status.HTTP_204_NO_CONTENT)
def povuci_prijavu(
    prijava: Row = Depends(vlastita_prijava),
    db: Session = Depends(get_db),
):
    if not prijave_otvorene(prijava.status_prilike, prijava.prijave_do):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Prijava se može povući samo dok su prijave na priliku otvorene.")

    # datoteke se dohvate prije brisanja jer poslije trebaju za brisanje sa S3
    datoteke = dohvati_datoteke_prijave(db, prijava.id)
    db.execute(text("DELETE FROM prijave WHERE id = :id"), {"id": prijava.id})
    db.commit()
    obrisi_s3_objekte(prijava.prilika_id, prijava.id, datoteke)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# dopuna prijave: umjetnik mijenja poruku, djela i privitke, isto kao kod predaje
# removedFileIds su id-evi privitaka koje treba maknuti
# nakon dopune prijava se vraca u "u_pregledu", a otvoreni zahtjev dobiva trenutak_dopune
@router.put("/{prijava_id}/dopuna", response_model=PrijavaDetalji)
def dopuni_prijavu(
    data: str = Form(),
    removedFileIds: list[uuid.UUID] = Form([]),
    files: list[UploadFile] | None = None,
    prijava: Row = Depends(vlastita_prijava),
    postavke: PostavkeMedia = Depends(dohvati_postavke_media),
    db: Session = Depends(get_db),
):
    if prijava.status != "potrebna_dopuna":
        raise HTTPException(status.HTTP_409_CONFLICT, "Organizator nije zatražio dopunu ove prijave.")
    if prijava.status_prilike == "zavrseno":
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Prilika je završena pa se prijava više ne može dopuniti.")

    unos = procitaj_dopunu(data)
    poruka = ocisti_poruku(unos.poruka)
    djela = provjeri_djela(db, prijava.umjetnik_id, unos.djela)
    privitci = []
    if files is not None:
        privitci = files

    # brisu se samo privitci koji stvarno pripadaju ovoj prijavi
    za_brisanje = []
    broj_preostalih = 0
    for datoteka in dohvati_datoteke_prijave(db, prijava.id):
        if datoteka.id in removedFileIds:
            za_brisanje.append(datoteka)
        else:
            broj_preostalih = broj_preostalih + 1
    provjeri_privitke(privitci, postavke, postojece=broj_preostalih)

    db.execute(
        text("UPDATE prijave SET poruka = :poruka, status = 'u_pregledu' WHERE id = :id"),
        {"poruka": poruka, "id": prijava.id},
    )
    db.execute(text("DELETE FROM prijave_djela WHERE prijava_id = :id"), {"id": prijava.id})
    upisi_djela(db, prijava.id, prijava.umjetnik_id, djela)
    for datoteka in za_brisanje:
        db.execute(text("DELETE FROM datoteke_prijave WHERE id = :id"), {"id": datoteka.id})
    db.execute(
        text("""
            UPDATE zahtjevi_za_dopunu SET trenutak_dopune = now()
            WHERE prijava_id = :id AND trenutak_dopune IS NULL
        """),
        {"id": prijava.id},
    )

    spremi_privitke_i_commitaj(db, prijava.prilika_id, prijava.id, privitci)
    # sa S3 se brise tek nakon uspjesnog commita, ako spremanje pukne maknute datoteke ostaju
    obrisi_s3_objekte(prijava.prilika_id, prijava.id, za_brisanje)
    return slozi_detalje(db, dohvati_prijavu(db, prijava.id), za_umjetnika=True)


# umjetnik sakriva ili istice sudjelovanje na svom profilu
@router.patch("/{prijava_id}/sudjelovanje", response_model=SudjelovanjeUnos)
def uredi_sudjelovanje(
    podaci: SudjelovanjeUnos,
    prijava: Row = Depends(vlastita_prijava),
    db: Session = Depends(get_db),
):
    if prijava.status != "prihvacena" or prijava.status_prilike != "zavrseno":
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Sakriti i istaknuti se mogu samo sudjelovanja na završenim prilikama.")

    db.execute(
        text("""
            UPDATE prijave SET sudjelovanje_skriveno = :skriveno, sudjelovanje_istaknuto = :istaknuto
            WHERE id = :id
        """),
        {"skriveno": podaci.skriveno, "istaknuto": podaci.istaknuto, "id": prijava.id},
    )
    db.commit()
    return podaci


# organizator trazi dopunu porukom, prijava prelazi u "potrebna_dopuna"
@router.post("/{prijava_id}/zatrazi-dopunu", response_model=PrijavaDetalji)
def zatrazi_dopunu(
    unos: ZahtjevZaDopunuUnos,
    prijava: Row = Depends(prijava_organizatora),
    db: Session = Depends(get_db),
):
    if prijava.status_prilike not in STATUSI_PRILIKE_ZA_DOPUNU:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Dopuna se ne može tražiti kad je prilika u odabiru ili završena.")
    if prijava.status not in STATUSI_PRIJAVE_ZA_DOPUNU:
        raise HTTPException(status.HTTP_409_CONFLICT, "Za ovu prijavu trenutno se ne može tražiti dopuna.")
    if unos.poruka == "":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Upiši poruku umjetniku.")
    if len(unos.poruka) > 2000:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Poruka može imati najviše 2000 znakova.")

    db.execute(
        text("INSERT INTO zahtjevi_za_dopunu (prijava_id, poruka) VALUES (:prijava_id, :poruka)"),
        {"prijava_id": prijava.id, "poruka": unos.poruka},
    )
    db.execute(text("UPDATE prijave SET status = 'potrebna_dopuna' WHERE id = :id"), {"id": prijava.id})
    db.commit()
    return slozi_detalje(db, dohvati_prijavu(db, prijava.id), za_umjetnika=False)


# tijekom odabira organizator oznacava pobjednika ili upisuje razlog odbijanja
# oznake su privremene, statusi prijava mijenjaju se tek kad se odabir zavrsi (POST /prilike/zavrsi-odabir)
@router.put("/{prijava_id}/odabir")
def oznaci_prijavu(
    unos: OdabirUnos,
    prijava: Row = Depends(prijava_organizatora),
    db: Session = Depends(get_db),
):
    if prijava.status_prilike != "u_procesu_odabira":
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Pobjednici se biraju samo dok je prilika u procesu odabira.")

    razlog_odbijanja = unos.razlog_odbijanja
    if razlog_odbijanja == "":
        razlog_odbijanja = None
    # pobjednik ne smije imati razlog odbijanja (chk_pobjednik_bez_razloga u bazi)
    if unos.pobjednik:
        razlog_odbijanja = None
    if razlog_odbijanja is not None and len(razlog_odbijanja) > 500:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            "Razlog odbijanja može imati najviše 500 znakova.")

    db.execute(
        text("""
            UPDATE prijave SET oznacena_kao_pobjednik = :pobjednik, razlog_odbijanja = :razlog
            WHERE id = :id
        """),
        {"pobjednik": unos.pobjednik, "razlog": razlog_odbijanja, "id": prijava.id},
    )
    db.commit()
    return {"oznacena_kao_pobjednik": unos.pobjednik, "razlog_odbijanja": razlog_odbijanja}
