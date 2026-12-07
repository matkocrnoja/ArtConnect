"""Endpointi za prilike (stranica "Moje prilike" i stranica prilike).

Zasad sadrže samo potpise: ulazne podatke, provjeru uloge i oblik odgovora
(response_model, vidljiv u /docs). Svaki endpoint vraća 501 "NOT IMPLEMENTED YET".

Oblik podataka prati db-sql/4_prilike.sql (nazivi polja su nazivi stupaca), isto kao
frontend tipovi u vite-frontend/src/api/types.ts.
"""

import datetime
import uuid
from typing import Literal, NoReturn

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import TrenutniKorisnik, require_role
from app.sesija import Uloga

router = APIRouter(prefix="/prilike", tags=["prilike"])


# Strukture

# ENUM status_prilike
StatusPrilike = Literal[
    "priprema",
    "otvoreno_za_prijave",
    "prijave_zatvorene",
    "u_procesu_odabira",
    "zavrseno",
]


# Tablica vrste_prilika
class VrstaPrilike(BaseModel):
    sifra_vrste: uuid.UUID
    naziv_vrste: str
    aktivno: bool


# Tablica datoteke_prilike
class DatotekaPrilike(BaseModel):
    id: uuid.UUID
    prilika_id: uuid.UUID
    naziv_datoteke: str
    mime_tip: str
    url: str  # nije stupac: poveznica izvedena iz retka


# Tablica prilike, uz datoteke iz datoteke_prilike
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
    broj_prijava: int  # nije stupac: broj prijava bez povučenih


# JSON u multipart polju "data" kod POST /create i PUT /update/{id}.
# id, organizator_id, status i trenutke postavlja backend.
class PrilikaUnos(BaseModel):
    sifra_vrste: uuid.UUID
    sifra_podrucja: uuid.UUID
    naziv: str
    markdown_opis: str
    prijave_do: datetime.datetime
    pocetak_dogadanja: datetime.datetime
    zavrsetak_dogadanja: datetime.datetime | None = None
    mjesto: str | None = None
    adresa: str | None = None
    geo_sirina: float | None = None
    geo_duzina: float | None = None


# Tijelo odgovora 409 kod DELETE /update/{id} kad prilika ima prijave.
class PrilikaImaPrijave(BaseModel):
    status: Literal[409] = 409
    code: Literal["OPPORTUNITY_HAS_APPLICATIONS"] = "OPPORTUNITY_HAS_APPLICATIONS"
    applicationCount: int


def nije_implementirano() -> NoReturn:
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, "NOT IMPLEMENTED YET")


# Endpointi. Statične putanje (/vrste-prilika, /create, /update, /objavi, /zapocni-odabir)
# moraju biti prije GET /{prilika_id}, inače se tumače kao id prilike.

# Prilike trenutnog organizatora za "Moje prilike"
@router.get("", response_model=list[Prilika])
def moje_prilike(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> list[Prilika]:
    nije_implementirano()


# Vrste prilika (javno, za Select u formularu i nazive na karticama)
@router.get("/vrste-prilika", response_model=list[VrstaPrilike])
def vrste_prilika(db: Session = Depends(get_db)) -> list[VrstaPrilike]:
    nije_implementirano()


# Stvaranje prilike: multipart s poljem "data" (JSON oblika PrilikaUnos) i datotekama "files".
# Nova prilika dobiva status "priprema".
@router.post("/create", response_model=Prilika, status_code=status.HTTP_201_CREATED)
def stvori_priliku(
    data: str = Form(),
    files: list[UploadFile] | None = None,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Prilika:
    nije_implementirano()


# Spremanje izmjena: kao /create, uz "removedFileIds" (id-evi privitaka za uklanjanje).
# Dopušteno samo u statusima priprema i otvoreno_za_prijave; inače 409.
@router.put("/update/{prilika_id}", response_model=Prilika)
def uredi_priliku(
    prilika_id: uuid.UUID,
    data: str = Form(),
    removedFileIds: list[uuid.UUID] = Form([]),
    files: list[UploadFile] | None = None,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Prilika:
    nije_implementirano()


# Brisanje prilike (namjerno ista putanja kao PUT). 204 ako uspije,
# 409 s tijelom PrilikaImaPrijave ako prilika ima prijave.
@router.delete(
    "/update/{prilika_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={409: {"model": PrilikaImaPrijave}},
)
def obrisi_priliku(
    prilika_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> None:
    nije_implementirano()


# Objava: priprema -> otvoreno_za_prijave, postavlja trenutak_objave.
# 409 ako prilika nije u pripremi, 400 ako rok prijave nije u budućnosti.
@router.post("/objavi/{prilika_id}", response_model=Prilika)
def objavi_priliku(
    prilika_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Prilika:
    nije_implementirano()


# Početak odabira: prijave_zatvorene -> u_procesu_odabira.
# 409 iz drugih statusa i ako prilika nema nijednu prijavu (takva se može samo obrisati).
@router.post("/zapocni-odabir/{prilika_id}", response_model=Prilika)
def zapocni_odabir(
    prilika_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
) -> Prilika:
    nije_implementirano()


# Detalji prilike (stranica prilike i "Uredi"). Javno; pravila vidljivosti po statusu
# rješavaju se u zasebnom issueu.
@router.get("/{prilika_id}", response_model=Prilika)
def dohvati_priliku(
    prilika_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> Prilika:
    nije_implementirano()
