import datetime
import uuid

from fastapi import Depends, HTTPException, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.auth.ovisnosti import TrenutniKorisnik, require_role
from app.auth.sesija import Uloga
from app.datoteke.rute import PostavkeMedia
from app.jezgra.baza import get_db
from app.jezgra.s3 import get_bucket, get_s3, kljuc_datoteke_prijave
from app.prijave.modeli import DopunaUnos, PrijavaUnos

# isto ogranicenje kao chk_prijave_tekst u bazi
MAX_DULJINA_PORUKE = 2000


# putanje preko kojih frontend dohvaca datoteke, pristup se provjerava u datoteke/pristup.py
def url_datoteke_prijave(prilika_id: uuid.UUID, prijava_id: uuid.UUID, datoteka_id: uuid.UUID) -> str:
    return f"/media/prijave/{prilika_id}/{prijava_id}/{datoteka_id}"


def url_datoteke_djela(umjetnik_id: uuid.UUID, djelo_id: uuid.UUID, datoteka_id: uuid.UUID) -> str:
    return f"/media/djela/{umjetnik_id}/{djelo_id}/{datoteka_id}"


# prijava zajedno s podacima prilike koji trebaju za provjere, ili None ako je nema
def dohvati_prijavu(db: Session, prijava_id: uuid.UUID) -> Row | None:
    return db.execute(
        text("""
            SELECT p.*, pr.naziv AS naziv_prilike, pr.status AS status_prilike,
                   pr.prijave_do, pr.organizator_id
            FROM prijave p
            JOIN prilike pr ON pr.id = p.prilika_id
            WHERE p.id = :id AND pr.uklonjeno_zbog IS NULL
        """),
        {"id": prijava_id},
    ).first()


# dependency za rute umjetnika, tuda prijava vraca 404 kao da ne postoji
def vlastita_prijava(
    prijava_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    db: Session = Depends(get_db),
) -> Row:
    prijava = dohvati_prijavu(db, prijava_id)
    if prijava is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")
    if prijava.umjetnik_id != trenutni.korisnik.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")
    return prijava


# dependency za rute organizatora, prijava mora biti na njegovoj prilici
def prijava_organizatora(
    prijava_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Row:
    prijava = dohvati_prijavu(db, prijava_id)
    if prijava is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")
    if prijava.organizator_id != trenutni.korisnik.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prijava nije pronađena.")
    return prijava


# rok se provjerava i ovdje jer status u "prijave_zatvorene" prebacuje cron (prilike/zatvori_prijave.py),
# pa izmedu isteka roka i sljedeceg pokretanja status moze jos biti "otvoreno_za_prijave"
def prijave_otvorene(status_prilike: str, prijave_do: datetime.datetime) -> bool:
    if status_prilike != "otvoreno_za_prijave":
        return False
    sada = datetime.datetime.now(datetime.timezone.utc)
    return prijave_do > sada


# data dolazi kao tekst jer je zahtjev multipart, pa se JSON ovdje pretvara u model
def procitaj_prijavu(data: str) -> PrijavaUnos:
    try:
        return PrijavaUnos.model_validate_json(data)
    except ValidationError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Neispravni podaci prijave.")


def procitaj_dopunu(data: str) -> DopunaUnos:
    try:
        return DopunaUnos.model_validate_json(data)
    except ValidationError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Neispravni podaci dopune.")


# prazna poruka se sprema kao NULL
def ocisti_poruku(poruka: str | None) -> str | None:
    if poruka is None or poruka == "":
        return None
    if len(poruka) > MAX_DULJINA_PORUKE:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                            f"Poruka može imati najviše {MAX_DULJINA_PORUKE} znakova.")
    return poruka


# vraca djela bez ponavljanja, a baca 422 ako nijedno nije odabrano ili neko nije umjetnikovo
def provjeri_djela(db: Session, umjetnik_id: uuid.UUID, djela: list[uuid.UUID]) -> list[uuid.UUID]:
    odabrana = []
    for djelo_id in djela:
        if djelo_id not in odabrana:
            odabrana.append(djelo_id)

    if len(odabrana) == 0:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Odaberi barem jedno djelo iz portfolija.")

    for djelo_id in odabrana:
        djelo = db.execute(
            text("""
                SELECT id FROM djela
                WHERE id = :id AND umjetnik_id = :umjetnik_id AND uklonjeno_zbog IS NULL
            """),
            {"id": djelo_id, "umjetnik_id": umjetnik_id},
        ).first()
        if djelo is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT,
                                "Odabrano djelo ne postoji u tvom portfoliju.")
    return odabrana


# umjetnik_id se upisuje zbog slozenih FK-ova u prijave_djela, pa i baza provjerava da su prijava i djelo istog umjetnika
def upisi_djela(db: Session, prijava_id: uuid.UUID, umjetnik_id: uuid.UUID, djela: list[uuid.UUID]) -> None:
    for djelo_id in djela:
        db.execute(
            text("""
                INSERT INTO prijave_djela (prijava_id, djelo_id, umjetnik_id)
                VALUES (:prijava_id, :djelo_id, :umjetnik_id)
            """),
            {"prijava_id": prijava_id, "djelo_id": djelo_id, "umjetnik_id": umjetnik_id},
        )


# postojece je broj privitaka koji ostaju na prijavi, da se zbroji s novima
def provjeri_privitke(privitci: list[UploadFile], postavke: PostavkeMedia, postojece: int) -> None:
    if postojece + len(privitci) > postavke.max_br_privitaka:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            f"Prijava može imati najviše {postavke.max_br_privitaka} privitaka.")

    max_velicina_bytes = postavke.max_velicina_datoteke_mb * 1024 * 1024
    for privitak in privitci:
        if privitak.content_type not in postavke.mime_types:
            raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                                f"{privitak.filename}: tip datoteke nije dopušten.")
        # size moze biti None ako velicina nije poznata
        velicina = privitak.size
        if velicina is None:
            velicina = 0
        if velicina > max_velicina_bytes:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE,
                                f"{privitak.filename}: datoteka je prevelika.")


def dohvati_datoteke_prijave(db: Session, prijava_id: uuid.UUID) -> list[Row]:
    return db.execute(
        text("""
            SELECT id, naziv_datoteke, mime_tip FROM datoteke_prijave
            WHERE prijava_id = :prijava_id
            ORDER BY naziv_datoteke, id
        """),
        {"prijava_id": prijava_id},
    ).all()


# upisuje privitke u bazu, salje ih na S3 i radi commit svega sto je u sesiji
# ako nesto pukne, baza se vraca, a vec poslane datoteke se brisu sa S3
def spremi_privitke_i_commitaj(
    db: Session, prilika_id: uuid.UUID, prijava_id: uuid.UUID, privitci: list[UploadFile]
) -> None:
    # bez privitaka S3 ne treba, pa prijava radi i kad S3 nije podesen
    if len(privitci) == 0:
        db.commit()
        return

    s3 = get_s3()
    bucket = get_bucket()
    kljucevi = []
    try:
        for privitak in privitci:
            naziv = privitak.filename
            if naziv is None or naziv == "":
                naziv = "datoteka"

            datoteka_id = db.execute(
                text("""
                    INSERT INTO datoteke_prijave (prijava_id, naziv_datoteke, mime_tip)
                    VALUES (:prijava_id, :naziv_datoteke, :mime_tip)
                    RETURNING id
                """),
                {"prijava_id": prijava_id, "naziv_datoteke": naziv, "mime_tip": privitak.content_type},
            ).scalar_one()

            kljuc = kljuc_datoteke_prijave(prilika_id, prijava_id, datoteka_id, privitak.content_type)
            s3.upload_fileobj(privitak.file, bucket, kljuc, ExtraArgs={"ContentType": privitak.content_type})
            kljucevi.append(kljuc)
        db.commit()
    except Exception:
        db.rollback()
        for kljuc in kljucevi:
            s3.delete_object(Bucket=bucket, Key=kljuc)
        raise


# brise se tek nakon commita; ako S3 ne uspije, zahtjev svejedno prolazi jer je baza vec promijenjena
def obrisi_s3_objekte(prilika_id: uuid.UUID, prijava_id: uuid.UUID, datoteke: list[Row]) -> None:
    if len(datoteke) == 0:
        return
    try:
        s3 = get_s3()
        bucket = get_bucket()
        for datoteka in datoteke:
            kljuc = kljuc_datoteke_prijave(prilika_id, prijava_id, datoteka.id, datoteka.mime_tip)
            s3.delete_object(Bucket=bucket, Key=kljuc)
    except Exception:
        pass


# za svako djelo vraca i njegove datoteke s url-om, za prikaz u detaljima prijave
def dohvati_djela_prijave(db: Session, prijava_id: uuid.UUID) -> list[dict]:
    redovi_djela = db.execute(
        text("""
            SELECT d.id, d.umjetnik_id, d.naziv, d.javno
            FROM prijave_djela pd
            JOIN djela d ON d.id = pd.djelo_id
            WHERE pd.prijava_id = :prijava_id
            ORDER BY d.naziv
        """),
        {"prijava_id": prijava_id},
    ).all()

    djela = []
    for djelo in redovi_djela:
        redovi_datoteka = db.execute(
            text("""
                SELECT id, mime_tip FROM datoteke_djela
                WHERE djelo_id = :djelo_id
                ORDER BY trenutak_prijenosa, id
            """),
            {"djelo_id": djelo.id},
        ).all()

        datoteke = []
        for datoteka in redovi_datoteka:
            datoteke.append({
                "id": datoteka.id,
                "mime_tip": datoteka.mime_tip,
                "url": url_datoteke_djela(djelo.umjetnik_id, djelo.id, datoteka.id),
            })

        djela.append({
            "id": djelo.id,
            "naziv": djelo.naziv,
            "javno": djelo.javno,
            "datoteke": datoteke,
        })
    return djela


# slaze prijavu u oblik PrijavaDetalji
# umjetnik ne smije vidjeti oznaku pobjednika dok odabir traje, a razlog vidi tek kad je prijava odbijena
def slozi_detalje(db: Session, prijava: Row, za_umjetnika: bool) -> dict:
    ime_prezime = db.execute(
        text("SELECT ime_prezime FROM umjetnici WHERE id = :id"), {"id": prijava.umjetnik_id}
    ).scalar_one()

    datoteke = []
    for datoteka in dohvati_datoteke_prijave(db, prijava.id):
        datoteke.append({
            "id": datoteka.id,
            "naziv_datoteke": datoteka.naziv_datoteke,
            "mime_tip": datoteka.mime_tip,
            "url": url_datoteke_prijave(prijava.prilika_id, prijava.id, datoteka.id),
        })

    zahtjevi = db.execute(
        text("""
            SELECT poruka, trenutak_zahtjeva, trenutak_dopune FROM zahtjevi_za_dopunu
            WHERE prijava_id = :prijava_id
            ORDER BY trenutak_zahtjeva
        """),
        {"prijava_id": prijava.id},
    ).mappings().all()

    oznacena_kao_pobjednik = prijava.oznacena_kao_pobjednik
    razlog_odbijanja = prijava.razlog_odbijanja
    if za_umjetnika:
        oznacena_kao_pobjednik = False
        if prijava.status != "odbijena":
            razlog_odbijanja = None

    return {
        "id": prijava.id,
        "prilika_id": prijava.prilika_id,
        "naziv_prilike": prijava.naziv_prilike,
        "status_prilike": prijava.status_prilike,
        "umjetnik_id": prijava.umjetnik_id,
        "ime_prezime": ime_prezime,
        "status": prijava.status,
        "poruka": prijava.poruka,
        "trenutak_prijave": prijava.trenutak_prijave,
        "oznacena_kao_pobjednik": oznacena_kao_pobjednik,
        "razlog_odbijanja": razlog_odbijanja,
        "djela": dohvati_djela_prijave(db, prijava.id),
        "datoteke": datoteke,
        "zahtjevi_za_dopunu": zahtjevi,
    }


# sudjelovanja su prihvacene prijave na zavrsenim prilikama, istaknuta su prva
# samo_vidljiva je True za javni prikaz, kad se skrivena ne vracaju
def dohvati_sudjelovanja(db: Session, umjetnik_id: uuid.UUID, samo_vidljiva: bool) -> list[dict]:
    upit = """
        SELECT p.id, p.prilika_id, pr.naziv AS naziv_prilike, o.naziv_organizacije,
               pr.pocetak_dogadanja, p.sudjelovanje_skriveno AS skriveno,
               p.sudjelovanje_istaknuto AS istaknuto
        FROM prijave p
        JOIN prilike pr ON pr.id = p.prilika_id
        JOIN organizatori o ON o.id = pr.organizator_id
        WHERE p.umjetnik_id = :umjetnik_id
          AND p.status = 'prihvacena'
          AND pr.status = 'zavrseno'
          AND pr.uklonjeno_zbog IS NULL
    """
    if samo_vidljiva:
        upit += " AND p.sudjelovanje_skriveno = false"
    upit += " ORDER BY p.sudjelovanje_istaknuto DESC, pr.pocetak_dogadanja DESC"

    return db.execute(text(upit), {"umjetnik_id": umjetnik_id}).mappings().all()
