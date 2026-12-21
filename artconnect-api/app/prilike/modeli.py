import datetime
import uuid
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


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


# umjetnik cija je prijava "prihvacena" na zavrsenoj prilici (/zavrsene i /{id}/pobjednici)
class Pobjednik(BaseModel):
    umjetnik_id: uuid.UUID
    ime_prezime: str


# prilika na stranici "Zavrsene prilike", s pobjednicima
# ista polja kao PrilikaKartica bez prijave_do, jer rok vise nije bitan
class ZavrsenaPrilika(BaseModel):
    id: uuid.UUID
    sifra_vrste: uuid.UUID
    sifra_podrucja: uuid.UUID
    naziv: str
    naziv_organizacije: str
    pocetak_dogadanja: datetime.datetime
    zavrsetak_dogadanja: datetime.datetime | None
    mjesto: str | None
    adresa: str | None
    pobjednici: list[Pobjednik]


# statistike organizatora, samo brojevi bez podataka o umjetnicima (NF-06)
# broj_pobjednika broji prijave "prihvacena", pa je 0 dok odabir nije zavrsen
class StatistikaPrilike(BaseModel):
    prilika_id: uuid.UUID
    naziv: str
    broj_prijava: int
    broj_pobjednika: int


# broj prijava na prilike organizatora, zbrojeno po podrucju djelovanja prilike
class StatistikaPodrucja(BaseModel):
    naziv_podrucja: str
    broj_prijava: int


# odgovor GET /prilike/statistike
class Statistike(BaseModel):
    po_prilikama: list[StatistikaPrilike]
    po_podrucjima: list[StatistikaPodrucja]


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
