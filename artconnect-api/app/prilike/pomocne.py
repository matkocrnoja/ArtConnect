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
from app.jezgra.s3 import get_bucket, get_s3, kljuc_datoteke_prilike
from app.prilike.modeli import PrilikaUnos

# tablica prijava jos ne postoji pa se zasad uvijek vraca ovaj broj, namjerno velik da se prilika ne moze slucajno obrisati
# zbog toga brisanje uvijek vraca 409, a odabir se uvijek moze zapoceti (i na frontendu pise da prilika ima 99999999 prijava)
# kad tablica bude postojala mijenja se samo funkcija broj_prijava, a ovo se brise
PRIVREMENI_BROJ_PRIJAVA = 99_999_999

# statusi u kojima organizator jos smije mijenjati priliku
# isto pravilo je i na frontendu (razlogZabraneUredivanja u api/pravilaPrilika.ts) pa ako se mijenja ovdje treba i tamo
STATUSI_ZA_UREDIVANJE = ("priprema", "otvoreno_za_prijave")


# privremeno dok ne postoji tablica prijava (vidi PRIVREMENI_BROJ_PRIJAVA gore)
def broj_prijava(db: Session, prilika_id: uuid.UUID) -> int:
    return PRIVREMENI_BROJ_PRIJAVA


# putanja preko koje frontend dohvaca privitak, prije slanja datoteke provjerava se pristup u datoteke/pristup.py
def url_datoteke(organizator_id, prilika_id, datoteka_id) -> str:
    return f"/media/prilike/{organizator_id}/{prilika_id}/{datoteka_id}"


# dohvaca sve datoteke jedne prilike
def dohvati_datoteke(db: Session, prilika_id: uuid.UUID) -> list[Row]:
    return db.execute(
        text("""
            SELECT id, prilika_id, naziv_datoteke, mime_tip FROM datoteke_prilike
            WHERE prilika_id = :prilika_id
            ORDER BY naziv_datoteke, id
        """),
        {"prilika_id": prilika_id},
    ).all()


# slaze redak iz baze u oblik Prilika (ono sto dobije frontend), zajedno s datotekama i brojem prijava
def u_priliku(db: Session, prilika: Row, datoteke: list[Row]) -> dict:
    return {
        "id": prilika.id,
        "organizator_id": prilika.organizator_id,
        "sifra_vrste": prilika.sifra_vrste,
        "sifra_podrucja": prilika.sifra_podrucja,
        "naziv": prilika.naziv,
        "markdown_opis": prilika.markdown_opis,
        "prijave_do": prilika.prijave_do,
        "pocetak_dogadanja": prilika.pocetak_dogadanja,
        "zavrsetak_dogadanja": prilika.zavrsetak_dogadanja,
        "mjesto": prilika.mjesto,
        "adresa": prilika.adresa,
        "geo_sirina": prilika.geo_sirina,
        "geo_duzina": prilika.geo_duzina,
        "status": prilika.status,
        "trenutak_izrade": prilika.trenutak_izrade,
        "trenutak_objave": prilika.trenutak_objave,
        "uklonjeno_zbog": prilika.uklonjeno_zbog,
        "datoteke": [
            {
                "id": d.id,
                "prilika_id": d.prilika_id,
                "naziv_datoteke": d.naziv_datoteke,
                "mime_tip": d.mime_tip,
                "url": url_datoteke(prilika.organizator_id, prilika.id, d.id),
            }
            for d in datoteke
        ],
        "broj_prijava": broj_prijava(db, prilika.id),
    }


# nakon promjene se prilika ponovno cita iz baze da frontend dobije ono sto je stvarno spremljeno
# (npr. status i trenutak_izrade postavlja baza), .one() baca gresku ako redak ne postoji
def cijela_prilika(db: Session, prilika_id: uuid.UUID) -> dict:
    prilika = db.execute(
        text("SELECT * FROM prilike WHERE id = :id"), {"id": prilika_id}
    ).one()
    return u_priliku(db, prilika, dohvati_datoteke(db, prilika.id))


# dependency za rute koje mijenjaju priliku, prilika_id cita iz putanje
# vraca priliku samo ako pripada prijavljenom organizatoru i moderator je nije uklonio,
# inace 404 (a ne 403) da se ne otkrije da tuda prilika postoji
def vlastita_prilika(
    prilika_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Row:
    prilika = db.execute(
        text("""
            SELECT * FROM prilike
            WHERE id = :id AND organizator_id = :organizator_id AND uklonjeno_zbog IS NULL
        """),
        {"id": prilika_id, "organizator_id": trenutni.korisnik.id},
    ).first()
    if prilika is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Prilika nije pronađena.")
    return prilika


# data dolazi kao tekst jer je zahtjev multipart (zbog datoteka), pa se JSON tu rucno pretvara u PrilikaUnos
# ako nesto ne valja (krivi tip, datum bez zone, koordinate izvan granica) vraca se 422
def procitaj_unos(data: str) -> PrilikaUnos:
    try:
        return PrilikaUnos.model_validate_json(data)
    except ValidationError:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Neispravni podaci prilike.")


# provjera postoji li sifra u tablici i je li aktivna, scalar() vraca None ako retka nema pa i to padne na if
# tablica i stupac smiju ici ravno u SQL jer ih zadaje kod, a ne korisnik
def provjeri_sifru(db: Session, tablica: str, stupac: str, sifra: uuid.UUID, poruka: str):
    aktivno = db.execute(
        text(f"SELECT aktivno FROM {tablica} WHERE {stupac} = :sifra"), {"sifra": sifra}
    ).scalar()
    if not aktivno:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, poruka)


# iste provjere kao u formi na frontendu, jer se zahtjev moze poslati i mimo forme
# vraca vrijednosti stupaca spremne za INSERT/UPDATE
# kod uredivanja (postojeca nije None) rok, vrsta i podrucje se provjeravaju samo ako su promijenjeni,
# da prilika moze zadrzati vrstu ili podrucje koje je admin u medjuvremenu deaktivirao
def provjeri_unos(db: Session, unos: PrilikaUnos, postojeca: Row | None) -> dict:
    # sve greske unosa su 422 pa se kod ne pise svaki put
    def nevaljano(poruka: str) -> HTTPException:
        return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, poruka)

    if not unos.naziv:
        raise nevaljano("Unesi naslov prilike.")
    if not unos.markdown_opis:
        raise nevaljano("Unesi opis prilike.")

    # kad je prilika vec objavljena rok se smije samo produziti, da se prijavljenima ne skrati vrijeme
    if postojeca is None or unos.prijave_do != postojeca.prijave_do:
        if unos.prijave_do <= datetime.datetime.now(datetime.timezone.utc):
            raise nevaljano("Rok prijave mora biti u budućnosti.")
        if (
            postojeca is not None
            and postojeca.status == "otvoreno_za_prijave"
            and unos.prijave_do <= postojeca.prijave_do
        ):
            raise nevaljano("Rok prijave može se samo produžiti.")

    if unos.pocetak_dogadanja < unos.prijave_do:
        raise nevaljano("Događanje ne može početi prije roka prijave.")
    if unos.zavrsetak_dogadanja is not None and unos.zavrsetak_dogadanja < unos.pocetak_dogadanja:
        raise nevaljano("Završetak ne može biti prije početka događanja.")

    # prazan tekst se sprema kao NULL
    mjesto = unos.mjesto or None
    adresa = unos.adresa or None
    # koordinate idu u paru (obje ili nijedna) i samo uz adresu
    if (unos.geo_sirina is None) != (unos.geo_duzina is None):
        raise nevaljano("Koordinate adrese moraju biti zadane zajedno.")
    if unos.geo_sirina is not None and adresa is None:
        raise nevaljano("Koordinate se mogu zadati samo uz adresu.")

    if postojeca is None or unos.sifra_vrste != postojeca.sifra_vrste:
        provjeri_sifru(db, "vrste_prilika", "sifra_vrste", unos.sifra_vrste,
                       "Odabrana vrsta prilike ne postoji ili nije aktivna.")
    if postojeca is None or unos.sifra_podrucja != postojeca.sifra_podrucja:
        provjeri_sifru(db, "podrucja_djelovanja", "sifra_podrucja", unos.sifra_podrucja,
                       "Odabrano područje ne postoji ili nije aktivno.")

    return {
        "sifra_vrste": unos.sifra_vrste,
        "sifra_podrucja": unos.sifra_podrucja,
        "naziv": unos.naziv,
        "markdown_opis": unos.markdown_opis,
        "prijave_do": unos.prijave_do,
        "pocetak_dogadanja": unos.pocetak_dogadanja,
        "zavrsetak_dogadanja": unos.zavrsetak_dogadanja,
        "mjesto": mjesto,
        "adresa": adresa,
        "geo_sirina": unos.geo_sirina,
        "geo_duzina": unos.geo_duzina,
    }


# provjera broja, tipa i velicine privitaka prema postavkama koje odreduje admin (postavke_sustava)
# postojece je broj privitaka koji ostaju na prilici, da se zbroji s novima
def provjeri_privitke(privitci: list[UploadFile], postavke: PostavkeMedia, postojece: int):
    if postojece + len(privitci) > postavke.max_br_privitaka:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            f"Prilika može imati najviše {postavke.max_br_privitaka} privitaka.")

    max_velicina_bytes = postavke.max_velicina_datoteke_mb * 1024 * 1024
    for privitak in privitci:
        if privitak.content_type not in postavke.mime_types:
            raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                                f"{privitak.filename}: tip datoteke nije dopušten.")
        # size moze biti None ako velicina nije poznata
        if (privitak.size or 0) > max_velicina_bytes:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE,
                                f"{privitak.filename}: datoteka je prevelika.")


# upisuje privitke u bazu, salje ih na S3 i na kraju radi commit za sve sto je u sesiji (i INSERT/UPDATE prilike)
# ako bilo sto pukne, rollback ponistava bazu, a vec poslane datoteke se brisu sa S3 da ne ostane visak
def spremi_i_commitaj(
    db: Session, organizator_id: uuid.UUID, prilika_id: uuid.UUID, privitci: list[UploadFile]
) -> None:
    # bez privitaka S3 ne treba, pa se prilika moze spremiti i kad S3 nije podesen (get_s3 bi bacio 503)
    if not privitci:
        db.commit()
        return

    s3 = get_s3()
    bucket = get_bucket()
    kljucevi = []
    try:
        for privitak in privitci:
            # RETURNING id vraca id koji je baza generirala, a on treba za kljuc na S3
            datoteka_id = db.execute(
                text("""
                    INSERT INTO datoteke_prilike (prilika_id, naziv_datoteke, mime_tip)
                    VALUES (:prilika_id, :naziv_datoteke, :mime_tip)
                    RETURNING id
                """),
                {
                    "prilika_id": prilika_id,
                    "naziv_datoteke": privitak.filename or "datoteka",
                    "mime_tip": privitak.content_type,
                },
            ).scalar_one()

            kljuc = kljuc_datoteke_prilike(organizator_id, prilika_id, datoteka_id, privitak.content_type)
            s3.upload_fileobj(
                privitak.file, bucket, kljuc, ExtraArgs={"ContentType": privitak.content_type}
            )
            kljucevi.append(kljuc)
        db.commit()
    except Exception:
        db.rollback()
        for kljuc in kljucevi:
            s3.delete_object(Bucket=bucket, Key=kljuc)
        # greska se baca dalje da korisnik dobije odgovor da spremanje nije uspjelo
        raise


# brise datoteke sa S3 tek nakon commita, kad ih u bazi vise nema
# ako brisanje ne uspije zahtjev svejedno prolazi jer je baza vec promijenjena, a na S3 samo ostane visak
def obrisi_s3_objekte(prilika: Row, datoteke: list[Row]) -> None:
    if not datoteke:
        return
    try:
        s3 = get_s3()
        bucket = get_bucket()
        for d in datoteke:
            kljuc = kljuc_datoteke_prilike(prilika.organizator_id, prilika.id, d.id, d.mime_tip)
            s3.delete_object(Bucket=bucket, Key=kljuc)
    except Exception:
        pass
