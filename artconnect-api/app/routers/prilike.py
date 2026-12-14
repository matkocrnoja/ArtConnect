# endpointi za prilike (stranice "Moje prilike" i "Otvorene prilike" te stranica pojedine prilike)
# nazivi polja su isti kao stupci u db-sql/4_prilike.sql i kao tipovi na frontendu (vite-frontend/src/api/types.ts)
# privitci su u istom bucketu kao djela, u mapi "prilike" (vidi kljuc_datoteke_prilike u s3storage.py),
# a dohvacaju se preko GET /media/prilike/... (routers/media.py)
# poruke gresaka su odmah recenice za korisnika jer ih frontend samo ispise, za razliku od drugih ruta koje vracaju kodove

#library imports
import datetime
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile, status
from fastapi.responses import JSONResponse, Response
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

#importovi iz drugih fajlova
from app.database import get_db
from app.dependencies import TrenutniKorisnik, get_optional_user, require_role
from app.routers.media import PostavkeMedia, dohvati_postavke_media
from app.s3storage import get_bucket, get_s3, kljuc_datoteke_prilike
from app.sesija import Uloga

router = APIRouter(prefix="/prilike", tags=["prilike"])

# tablica prijava jos ne postoji pa se zasad uvijek vraca ovaj broj, namjerno velik da se prilika ne moze slucajno obrisati
# zbog toga brisanje uvijek vraca 409, a odabir se uvijek moze zapoceti (i na frontendu pise da prilika ima 99999999 prijava)
# kad tablica bude postojala mijenja se samo funkcija broj_prijava, a ovo se brise
PRIVREMENI_BROJ_PRIJAVA = 99_999_999

# statusi u kojima organizator jos smije mijenjati priliku
# isto pravilo je i na frontendu (razlogZabraneUredivanja u api/pravilaPrilika.ts) pa ako se mijenja ovdje treba i tamo
STATUSI_ZA_UREDIVANJE = ("priprema", "otvoreno_za_prijave")


# modeli

# Literal dopusta samo ove tocne vrijednosti, isto kao ENUM status_prilike u bazi
StatusPrilike = Literal[
    "priprema",
    "otvoreno_za_prijave",
    "prijave_zatvorene",
    "u_procesu_odabira",
    "zavrseno",
]


# tablica vrste_prilika
class VrstaPrilike(BaseModel):
    sifra_vrste: uuid.UUID
    naziv_vrste: str
    aktivno: bool


# tablica datoteke_prilike, url nije stupac nego se slaze iz id-eva (vidi url_datoteke)
class DatotekaPrilike(BaseModel):
    id: uuid.UUID
    prilika_id: uuid.UUID
    naziv_datoteke: str
    mime_tip: str
    url: str


# tablica prilike + njezine datoteke, u ovom obliku se vraca svaka prilika frontendu
class Prilika(BaseModel):
    id: uuid.UUID
    organizator_id: uuid.UUID
    sifra_vrste: uuid.UUID
    sifra_podrucja: uuid.UUID
    naziv: str
    markdown_opis: str
    prijave_do: datetime.datetime
    pocetak_dogadanja: datetime.datetime
    zavrsetak_dogadanja: datetime.datetime | None
    mjesto: str | None
    adresa: str | None
    geo_sirina: float | None
    geo_duzina: float | None
    status: StatusPrilike
    trenutak_izrade: datetime.datetime
    trenutak_objave: datetime.datetime | None
    uklonjeno_zbog: str | None
    datoteke: list[DatotekaPrilike]
    broj_prijava: int  # nije stupac, broj prijava bez povucenih


# prilika na stranici "Otvorene prilike", samo ono sto se prikazuje na kartici
class PrilikaKartica(BaseModel):
    id: uuid.UUID
    sifra_vrste: uuid.UUID
    sifra_podrucja: uuid.UUID
    naziv: str
    naziv_organizacije: str
    prijave_do: datetime.datetime
    pocetak_dogadanja: datetime.datetime
    zavrsetak_dogadanja: datetime.datetime | None
    mjesto: str | None
    adresa: str | None


# podaci koje frontend salje kod /create i /update kao JSON u polju "data"
# id, organizator_id, status i vremena izrade/objave ne salje frontend nego ih postavlja backend
class PrilikaUnos(BaseModel):
    # sa svih tekstova se mice razmak s pocetka i kraja, pa naslov od samih razmaka postane prazan i padne na provjeri
    model_config = ConfigDict(str_strip_whitespace=True)

    sifra_vrste: uuid.UUID
    sifra_podrucja: uuid.UUID
    naziv: str
    markdown_opis: str
    # AwareDatetime prima samo datum s vremenskom zonom (npr. "2027-01-15T22:59:00.000Z"),
    # bez zone bi baza mogla pomaknuti vrijeme, a usporedba s trenutnim vremenom bi srusila zahtjev
    prijave_do: AwareDatetime
    pocetak_dogadanja: AwareDatetime
    zavrsetak_dogadanja: AwareDatetime | None = None
    mjesto: str | None = None
    adresa: str | None = None
    # ge/le su granice (vece ili jednako / manje ili jednako), sirina ide od -90 do 90, a duzina od -180 do 180
    geo_sirina: float | None = Field(default=None, ge=-90, le=90)
    geo_duzina: float | None = Field(default=None, ge=-180, le=180)


# odgovor kod brisanja prilike koja ima prijave (409), frontend iz njega cita applicationCount
class PrilikaImaPrijave(BaseModel):
    status: Literal[409] = 409
    code: Literal["OPPORTUNITY_HAS_APPLICATIONS"] = "OPPORTUNITY_HAS_APPLICATIONS"
    applicationCount: int


# pomocne funkcije

# privremeno dok ne postoji tablica prijava (vidi PRIVREMENI_BROJ_PRIJAVA gore)
def broj_prijava(db: Session, prilika_id: uuid.UUID) -> int:
    return PRIVREMENI_BROJ_PRIJAVA


# putanja preko koje frontend dohvaca privitak, prije slanja datoteke provjerava se pristup u middleware.py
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


# endpointi
# rute s fiksnim putanjama (/vrste-prilika, /otvorene, /create, /update, /objavi, /zapocni-odabir) moraju biti iznad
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
