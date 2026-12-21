import datetime
import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.prilike.modeli import StatusPrilike

# isto kao ENUM status_prijave u bazi
StatusPrijave = Literal[
    "predana",
    "u_pregledu",
    "potrebna_dopuna",
    "prihvacena",
    "odbijena",
]


# polje "data" kod predaje prijave
class PrijavaUnos(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    prilika_id: uuid.UUID
    djela: list[uuid.UUID]
    poruka: str | None = None


# polje "data" kod dopune, prilika se ne mijenja
class DopunaUnos(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    djela: list[uuid.UUID]
    poruka: str | None = None


class ZahtjevZaDopunuUnos(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    poruka: str


# JSON tijelo za PUT /prijave/{id}/odabir; kad je pobjednik True, razlog_odbijanja se ignorira
class OdabirUnos(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    pobjednik: bool
    razlog_odbijanja: str | None = None


class SudjelovanjeUnos(BaseModel):
    skriveno: bool
    istaknuto: bool


class DatotekaDjela(BaseModel):
    id: uuid.UUID
    mime_tip: str
    url: str


# djelo prilozeno uz prijavu; privatno (javno=False) vide samo umjetnik i organizator prilike (NF-03)
class DjeloUPrijavi(BaseModel):
    id: uuid.UUID
    naziv: str
    javno: bool
    datoteke: list[DatotekaDjela]


class DatotekaPrijave(BaseModel):
    id: uuid.UUID
    naziv_datoteke: str
    mime_tip: str
    url: str


# trenutak_dopune je None dok umjetnik ne posalje dopunu (otvoreni zahtjev)
class ZahtjevZaDopunu(BaseModel):
    poruka: str
    trenutak_zahtjeva: datetime.datetime
    trenutak_dopune: datetime.datetime | None


# cijela prijava, vide je umjetnik koji ju je predao i organizator prilike
# umjetniku se oznacena_kao_pobjednik uvijek vraca kao False, a razlog_odbijanja tek kad je prijava odbijena (vidi slozi_detalje)
class PrijavaDetalji(BaseModel):
    id: uuid.UUID
    prilika_id: uuid.UUID
    naziv_prilike: str
    status_prilike: StatusPrilike
    umjetnik_id: uuid.UUID
    ime_prezime: str
    status: StatusPrijave
    poruka: str | None
    trenutak_prijave: datetime.datetime
    oznacena_kao_pobjednik: bool
    razlog_odbijanja: str | None
    djela: list[DjeloUPrijavi]
    datoteke: list[DatotekaPrijave]
    zahtjevi_za_dopunu: list[ZahtjevZaDopunu]


# redak na stranici "Moje prijave"
# razlog_odbijanja samo kod odbijene prijave, poruka_dopune je poruka otvorenog zahtjeva za dopunu (inace None)
class MojaPrijava(BaseModel):
    id: uuid.UUID
    prilika_id: uuid.UUID
    naziv_prilike: str
    status_prilike: StatusPrilike
    prijave_do: datetime.datetime
    status: StatusPrijave
    trenutak_prijave: datetime.datetime
    razlog_odbijanja: str | None
    poruka_dopune: str | None


# redak u popisu prijava koji vidi organizator
class PrijavaUPopisu(BaseModel):
    id: uuid.UUID
    umjetnik_id: uuid.UUID
    ime_prezime: str
    trenutak_prijave: datetime.datetime
    status: StatusPrijave
    oznacena_kao_pobjednik: bool
    razlog_odbijanja: str | None


# sudjelovanje na profilu umjetnika = prihvacena prijava na zavrsenoj prilici, id je id prijave
class Sudjelovanje(BaseModel):
    id: uuid.UUID
    prilika_id: uuid.UUID
    naziv_prilike: str
    naziv_organizacije: str
    pocetak_dogadanja: datetime.datetime
    skriveno: bool
    istaknuto: bool
