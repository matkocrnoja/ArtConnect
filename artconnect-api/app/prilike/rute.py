# endpointi za prilike (stranice "Moje prilike" i "Otvorene prilike" te stranica pojedine prilike)
# nazivi polja su isti kao stupci u db-sql/4_prilike.sql i kao tipovi na frontendu (vite-frontend/src/api/types.ts)
# privitci su u istom bucketu kao djela, u mapi "prilike" (vidi kljuc_datoteke_prilike u jezgra/s3.py),
# a dohvacaju se preko GET /media/prilike/... (datoteke/rute.py)
# poruke gresaka su odmah recenice za korisnika jer ih frontend samo ispise, za razliku od drugih ruta koje vracaju kodove

#library imports
import datetime
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse, Response
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

#importovi iz drugih fajlova
from app.auth.ovisnosti import TrenutniKorisnik, get_optional_user, require_role
from app.auth.sesija import Uloga
from app.datoteke.rute import PostavkeMedia, dohvati_postavke_media
from app.jezgra.baza import get_db
from app.prilike.modeli import (
    Pobjednik,
    Prilika,
    PrilikaImaPrijave,
    PrilikaKartica,
    Statistike,
    VrstaPrilike,
    ZavrsenaPrilika,
)
from app.prilike.pomocne import (
    STATUSI_ZA_UREDIVANJE,
    broj_prijava,
    cijela_prilika,
    dohvati_datoteke,
    obrisi_s3_objekte,
    procitaj_unos,
    provjeri_privitke,
    provjeri_unos,
    spremi_i_commitaj,
    u_priliku,
    vlastita_prilika,
)

router = APIRouter(prefix="/prilike", tags=["prilike"])


# endpointi
# rute s fiksnim putanjama (/vrste-prilika, /otvorene, /zavrsene, /statistike, /create, ...) moraju biti iznad
# GET /{prilika_id}, inace bi FastAPI npr. "vrste-prilika" pokusao procitati kao id prilike

# sve prilike prijavljenog organizatora za stranicu "Moje prilike", najnovije prve
@router.get("", response_model=list[Prilika])
def moje_prilike(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
):
    prilike = db.execute(
        text("""
            SELECT * FROM prilike
            WHERE organizator_id = :organizator_id AND uklonjeno_zbog IS NULL
            ORDER BY trenutak_izrade DESC
        """),
        {"organizator_id": trenutni.korisnik.id},
    ).all()
    return [u_priliku(db, p, dohvati_datoteke(db, p.id)) for p in prilike]


# vrste prilika za izbornik u formi i nazive na karticama (javno)
# vracaju se i neaktivne jer ih postojece prilike mogu jos koristiti
# mappings() vraca retke kao rjecnike pa ih FastAPI moze odmah pretvoriti u VrstaPrilike
@router.get("/vrste-prilika", response_model=list[VrstaPrilike])
def vrste_prilika(db: Session = Depends(get_db)):
    return db.execute(
        text("SELECT sifra_vrste, naziv_vrste, aktivno FROM vrste_prilika ORDER BY naziv_vrste")
    ).mappings().all()


# prilike otvorene za prijave (stranica "Otvorene prilike"), javno
# pretraga trazi u nazivu prilike i nazivu organizacije, a vrsta i podrucje su sifre iz izbornika
# filteri koji nisu poslani se ne dodaju u upit
@router.get("/otvorene", response_model=list[PrilikaKartica])
def otvorene_prilike(
    pretraga: str | None = None,
    vrsta: uuid.UUID | None = None,
    podrucje: uuid.UUID | None = None,
    poredaj: Literal["prijave_do", "pocetak_dogadanja", "trenutak_objave"] = "prijave_do",
    smjer: Literal["asc", "desc"] = "asc",
    db: Session = Depends(get_db),
):
    # prijave_do > now() jer cron mozda jos nije zatvorio prilike kojima je istekao rok
    upit = """
        SELECT p.id, p.sifra_vrste, p.sifra_podrucja, p.naziv, o.naziv_organizacije,
               p.prijave_do, p.pocetak_dogadanja, p.zavrsetak_dogadanja, p.mjesto, p.adresa
        FROM prilike p
        JOIN organizatori o ON o.id = p.organizator_id
        WHERE p.status = 'otvoreno_za_prijave'
          AND p.uklonjeno_zbog IS NULL
          AND p.prijave_do > now()
    """
    parametri = {}

    if pretraga:
        upit += " AND (p.naziv ILIKE :pretraga OR o.naziv_organizacije ILIKE :pretraga)"
        parametri["pretraga"] = "%" + pretraga + "%"
    if vrsta:
        upit += " AND p.sifra_vrste = :vrsta"
        parametri["vrsta"] = vrsta
    if podrucje:
        upit += " AND p.sifra_podrucja = :podrucje"
        parametri["podrucje"] = podrucje

    # poredaj i smjer smiju se staviti ravno u upit jer Literal propusta samo vrijednosti navedene gore
    # NULLS LAST da prilike bez trenutka objave budu na kraju u oba smjera
    upit += f" ORDER BY p.{poredaj} {smjer} NULLS LAST"

    return db.execute(text(upit), parametri).mappings().all()


# zavrsene prilike s pobjednicima (stranica "Zavrsene prilike"), javno, najnovije prve
@router.get("/zavrsene", response_model=list[ZavrsenaPrilika])
def zavrsene_prilike(db: Session = Depends(get_db)):
    prilike = db.execute(
        text("""
            SELECT p.id, p.sifra_vrste, p.sifra_podrucja, p.naziv, o.naziv_organizacije,
                   p.pocetak_dogadanja, p.zavrsetak_dogadanja, p.mjesto, p.adresa
            FROM prilike p
            JOIN organizatori o ON o.id = p.organizator_id
            WHERE p.status = 'zavrseno' AND p.uklonjeno_zbog IS NULL
            ORDER BY p.pocetak_dogadanja DESC
        """)
    ).all()

    # pobjednici svih zavrsenih prilika dohvacaju se jednim upitom pa se rasporede po prilikama
    pobjednici = db.execute(
        text("""
            SELECT pr.prilika_id, u.id AS umjetnik_id, u.ime_prezime
            FROM prijave pr
            JOIN umjetnici u ON u.id = pr.umjetnik_id
            JOIN prilike p ON p.id = pr.prilika_id
            WHERE pr.status = 'prihvacena' AND p.status = 'zavrseno'
            ORDER BY u.ime_prezime
        """)
    ).all()

    # rjecnik prilika_id -> lista pobjednika; prilika bez pobjednika dobije praznu listu
    pobjednici_po_prilici = {}
    for pobjednik in pobjednici:
        if pobjednik.prilika_id not in pobjednici_po_prilici:
            pobjednici_po_prilici[pobjednik.prilika_id] = []
        pobjednici_po_prilici[pobjednik.prilika_id].append({
            "umjetnik_id": pobjednik.umjetnik_id,
            "ime_prezime": pobjednik.ime_prezime,
        })

    rezultat = []
    for prilika in prilike:
        pobjednici_prilike = []
        if prilika.id in pobjednici_po_prilici:
            pobjednici_prilike = pobjednici_po_prilici[prilika.id]

        rezultat.append({
            "id": prilika.id,
            "sifra_vrste": prilika.sifra_vrste,
            "sifra_podrucja": prilika.sifra_podrucja,
            "naziv": prilika.naziv,
            "naziv_organizacije": prilika.naziv_organizacije,
            "pocetak_dogadanja": prilika.pocetak_dogadanja,
            "zavrsetak_dogadanja": prilika.zavrsetak_dogadanja,
            "mjesto": prilika.mjesto,
            "adresa": prilika.adresa,
            "pobjednici": pobjednici_prilike,
        })
    return rezultat


# statistike prijavljenog organizatora: broj prijava i pobjednika po prilici te broj prijava po podrucju
# pobjednici su prijave sa statusom "prihvacena", dakle tek kad je odabir zavrsen
@router.get("/statistike", response_model=Statistike)
def statistike(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
):
    po_prilikama = db.execute(
        text("""
            SELECT pr.id AS prilika_id, pr.naziv,
                   count(p.id) AS broj_prijava,
                   sum(CASE WHEN p.status = 'prihvacena' THEN 1 ELSE 0 END) AS broj_pobjednika
            FROM prilike pr
            LEFT JOIN prijave p ON p.prilika_id = pr.id
            WHERE pr.organizator_id = :organizator_id AND pr.uklonjeno_zbog IS NULL
            GROUP BY pr.id, pr.naziv
            ORDER BY pr.naziv
        """),
        {"organizator_id": trenutni.korisnik.id},
    ).mappings().all()

    po_podrucjima = db.execute(
        text("""
            SELECT pd.naziv_podrucja, count(p.id) AS broj_prijava
            FROM prilike pr
            JOIN podrucja_djelovanja pd ON pd.sifra_podrucja = pr.sifra_podrucja
            LEFT JOIN prijave p ON p.prilika_id = pr.id
            WHERE pr.organizator_id = :organizator_id AND pr.uklonjeno_zbog IS NULL
            GROUP BY pd.naziv_podrucja
            ORDER BY pd.naziv_podrucja
        """),
        {"organizator_id": trenutni.korisnik.id},
    ).mappings().all()

    return {"po_prilikama": po_prilikama, "po_podrucjima": po_podrucjima}


# stvaranje nove prilike, zahtjev je multipart: "data" je JSON (PrilikaUnos), a "files" su privitci
# Form() znaci da se polje cita iz forme, a ne iz JSON tijela
# nova prilika dobiva status "priprema" jer je to zadana vrijednost stupca u bazi
@router.post("/create", response_model=Prilika, status_code=status.HTTP_201_CREATED)
def stvori_priliku(
    data: str = Form(),
    files: list[UploadFile] | None = None,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    postavke: PostavkeMedia = Depends(dohvati_postavke_media),
    db: Session = Depends(get_db),
):
    vrijednosti = provjeri_unos(db, procitaj_unos(data), postojeca=None)
    # files je None kad nema privitaka
    privitci = files or []
    provjeri_privitke(privitci, postavke, postojece=0)

    # **vrijednosti raspakira rjecnik iz provjeri_unos u parametre upita
    prilika_id = db.execute(
        text("""
            INSERT INTO prilike (
                organizator_id, sifra_vrste, sifra_podrucja, naziv, markdown_opis,
                prijave_do, pocetak_dogadanja, zavrsetak_dogadanja,
                mjesto, adresa, geo_sirina, geo_duzina
            ) VALUES (
                :organizator_id, :sifra_vrste, :sifra_podrucja, :naziv, :markdown_opis,
                :prijave_do, :pocetak_dogadanja, :zavrsetak_dogadanja,
                :mjesto, :adresa, :geo_sirina, :geo_duzina
            )
            RETURNING id
        """),
        {"organizator_id": trenutni.korisnik.id, **vrijednosti},
    ).scalar_one()

    spremi_i_commitaj(db, trenutni.korisnik.id, prilika_id, privitci)
    return cijela_prilika(db, prilika_id)


# spremanje izmjena, isto kao /create uz removedFileIds (id-evi privitaka koje treba maknuti)
# prilika_id iz putanje cita vlastita_prilika, pa ovdje dolazi vec provjerena prilika
# uredivati se smije samo dok su prijave otvorene, inace 409
@router.put("/update/{prilika_id}", response_model=Prilika)
def uredi_priliku(
    data: str = Form(),
    removedFileIds: list[uuid.UUID] = Form([]),
    files: list[UploadFile] | None = None,
    prilika: Row = Depends(vlastita_prilika),
    postavke: PostavkeMedia = Depends(dohvati_postavke_media),
    db: Session = Depends(get_db),
):
    if prilika.status not in STATUSI_ZA_UREDIVANJE:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Prilika se više ne može uređivati jer su prijave zatvorene.")

    vrijednosti = provjeri_unos(db, procitaj_unos(data), postojeca=prilika)
    privitci = files or []

    # brisu se samo privitci koji stvarno pripadaju ovoj prilici, tudi id u removedFileIds se ignorira
    postojece = dohvati_datoteke(db, prilika.id)
    uklonjene = set(removedFileIds)
    za_brisanje = [d for d in postojece if d.id in uklonjene]
    # u limit se broje privitci koji ostaju + novi
    provjeri_privitke(privitci, postavke, postojece=len(postojece) - len(za_brisanje))

    db.execute(
        text("""
            UPDATE prilike
            SET sifra_vrste = :sifra_vrste, sifra_podrucja = :sifra_podrucja,
                naziv = :naziv, markdown_opis = :markdown_opis,
                prijave_do = :prijave_do, pocetak_dogadanja = :pocetak_dogadanja,
                zavrsetak_dogadanja = :zavrsetak_dogadanja,
                mjesto = :mjesto, adresa = :adresa,
                geo_sirina = :geo_sirina, geo_duzina = :geo_duzina
            WHERE id = :id
        """),
        {"id": prilika.id, **vrijednosti},
    )
    for d in za_brisanje:
        db.execute(text("DELETE FROM datoteke_prilike WHERE id = :id"), {"id": d.id})

    # UPDATE i DELETE se commitaju zajedno s novim datotekama u spremi_i_commitaj,
    # a stare datoteke se brisu sa S3 tek kad je commit prosao
    spremi_i_commitaj(db, prilika.organizator_id, prilika.id, privitci)
    obrisi_s3_objekte(prilika, za_brisanje)
    return cijela_prilika(db, prilika.id)


# brisanje prilike, namjerno ista putanja kao PUT
# 204 ako je obrisano, 409 s PrilikaImaPrijave ako prilika ima prijave
@router.delete(
    "/update/{prilika_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={409: {"model": PrilikaImaPrijave}},
)
def obrisi_priliku(
    prilika: Row = Depends(vlastita_prilika),
    db: Session = Depends(get_db),
):
    # JSONResponse umjesto HTTPException jer frontend ocekuje tocno ovaj oblik odgovora (applicationCount)
    prijave = broj_prijava(db, prilika.id)
    if prijave > 0:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content=PrilikaImaPrijave(applicationCount=prijave).model_dump(),
        )

    # datoteke se dohvate prije brisanja jer trebaju za brisanje sa S3, a poslije ih u bazi vise nema
    # redove u datoteke_prilike baza brise sama (ON DELETE CASCADE)
    datoteke = dohvati_datoteke(db, prilika.id)
    db.execute(text("DELETE FROM prilike WHERE id = :id"), {"id": prilika.id})
    db.commit()
    obrisi_s3_objekte(prilika, datoteke)
    # 204 nema tijela pa se vraca prazan Response
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# objava prilike: priprema -> otvoreno_za_prijave, postavlja se trenutak_objave
# 409 ako prilika nije u pripremi, 400 ako je rok prijave vec prosao
@router.post("/objavi/{prilika_id}", response_model=Prilika)
def objavi_priliku(
    prilika: Row = Depends(vlastita_prilika),
    db: Session = Depends(get_db),
):
    if prilika.status != "priprema":
        raise HTTPException(status.HTTP_409_CONFLICT, "Objaviti se može samo prilika u pripremi.")
    if prilika.prijave_do <= datetime.datetime.now(datetime.timezone.utc):
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Rok prijave mora biti u budućnosti da bi se prilika objavila.")

    db.execute(
        text("""
            UPDATE prilike SET status = 'otvoreno_za_prijave', trenutak_objave = now()
            WHERE id = :id
        """),
        {"id": prilika.id},
    )
    db.commit()
    return cijela_prilika(db, prilika.id)


# pocetak odabira: prijave_zatvorene -> u_procesu_odabira
# 409 ako prijave nisu zatvorene ili ako nema nijedne prijave (takva prilika se moze samo obrisati)
@router.post("/zapocni-odabir/{prilika_id}", response_model=Prilika)
def zapocni_odabir(
    prilika: Row = Depends(vlastita_prilika),
    db: Session = Depends(get_db),
):
    if prilika.status != "prijave_zatvorene":
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Odabir se može započeti samo kad su prijave zatvorene.")
    if broj_prijava(db, prilika.id) == 0:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Prilika nema nijednu prijavu, pa se odabir ne može započeti.")

    db.execute(
        text("UPDATE prilike SET status = 'u_procesu_odabira' WHERE id = :id"),
        {"id": prilika.id},
    )
    db.commit()
    return cijela_prilika(db, prilika.id)


# zavrsetak odabira: u_procesu_odabira -> zavrseno
# oznacene prijave postaju "prihvacena", a ostale "odbijena"; svaka neoznacena mora imati razlog odbijanja
@router.post("/zavrsi-odabir/{prilika_id}", response_model=Prilika)
def zavrsi_odabir(
    prilika: Row = Depends(vlastita_prilika),
    db: Session = Depends(get_db),
):
    if prilika.status != "u_procesu_odabira":
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Odabir se može završiti samo dok je prilika u procesu odabira.")

    # da organizator dobije broj takvih prijava umjesto greske baze
    bez_razloga = db.execute(
        text("""
            SELECT count(*) FROM prijave
            WHERE prilika_id = :id
              AND oznacena_kao_pobjednik = false
              AND (razlog_odbijanja IS NULL OR btrim(razlog_odbijanja) = '')
        """),
        {"id": prilika.id},
    ).scalar_one()
    if bez_razloga > 0:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Broj prijava bez razloga odbijanja: {bez_razloga}. "
                            "Upiši im razlog ili ih označi kao pobjednike.")

    # sve promjene idu u jednom commitu, pa se promijeni ili sve ili nista
    db.execute(
        text("UPDATE prijave SET status = 'prihvacena' WHERE prilika_id = :id AND oznacena_kao_pobjednik = true"),
        {"id": prilika.id},
    )
    db.execute(
        text("UPDATE prijave SET status = 'odbijena' WHERE prilika_id = :id AND oznacena_kao_pobjednik = false"),
        {"id": prilika.id},
    )
    db.execute(text("UPDATE prilike SET status = 'zavrseno' WHERE id = :id"), {"id": prilika.id})
    db.commit()
    return cijela_prilika(db, prilika.id)


# detalji prilike (stranica prilike i "Uredi"), javno uz iznimke:
# priliku koju je moderator uklonio ne vidi nitko, a priliku u pripremi vidi samo njezin organizator
# ostala pravila vidljivosti po statusu rjesavaju se u zasebnom issueu
@router.get("/{prilika_id}", response_model=Prilika)
def dohvati_priliku(
    prilika_id: uuid.UUID,
    trenutni: TrenutniKorisnik | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    prilika = db.execute(
        text("SELECT * FROM prilike WHERE id = :id AND uklonjeno_zbog IS NULL"),
        {"id": prilika_id},
    ).first()

    # get_optional_user vraca None za neprijavljene pa se prvo provjerava trenutni is not None
    vlasnik = (
        prilika is not None
        and trenutni is not None
        and trenutni.uloga == Uloga.organizator
        and trenutni.korisnik.id == prilika.organizator_id
    )
    # tuda prilika u pripremi vraca 404 kao da ne postoji
    if prilika is None or (prilika.status == "priprema" and not vlasnik):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prilika nije pronađena.")

    return u_priliku(db, prilika, dohvati_datoteke(db, prilika.id))


# pobjednici zavrsene prilike (javno), za prilike koje nisu zavrsene vraca se prazna lista
@router.get("/{prilika_id}/pobjednici", response_model=list[Pobjednik])
def pobjednici_prilike(prilika_id: uuid.UUID, db: Session = Depends(get_db)):
    return db.execute(
        text("""
            SELECT u.id AS umjetnik_id, u.ime_prezime
            FROM prijave pr
            JOIN umjetnici u ON u.id = pr.umjetnik_id
            JOIN prilike p ON p.id = pr.prilika_id
            WHERE pr.prilika_id = :prilika_id
              AND pr.status = 'prihvacena'
              AND p.status = 'zavrseno'
              AND p.uklonjeno_zbog IS NULL
            ORDER BY u.ime_prezime
        """),
        {"prilika_id": prilika_id},
    ).mappings().all()
