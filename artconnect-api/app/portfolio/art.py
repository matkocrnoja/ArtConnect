import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.ovisnosti import TrenutniKorisnik, require_role
from app.auth.sesija import Uloga
from app.jezgra.baza import get_db

router = APIRouter(prefix="/art", tags=["art"])

#model u kojem se formatu šalju podatci za nova djela
class NovoDjelo(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    naziv: str = Field(min_length=1)
    godina_nastanka: int | None = Field(default=None, ge=1, le=32767)
    tehnika: str | None = None
    dimenzije: str | None = None
    opis: str | None = None
    javno: bool = False

#ruta za slanje novog djela u bazu
@router.post("/djela", status_code=status.HTTP_201_CREATED)
def novo_djelo(
    podaci: NovoDjelo,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    db: Session = Depends(get_db),
):
    #provjera ispravnosti godine koja je unesena u podacima
    if podaci.godina_nastanka and podaci.godina_nastanka > datetime.date.today().year:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "godina_u_buducnosti")

    djelo_id = db.execute(
        text("""
            INSERT INTO djela (umjetnik_id, naziv, godina_nastanka, tehnika, dimenzije, opis, javno)
            VALUES (:umjetnik_id, :naziv, :godina_nastanka, :tehnika, :dimenzije, :opis, :javno)
            RETURNING id
        """),
        {"umjetnik_id": trenutni.korisnik.id, **podaci.model_dump()},
    ).scalar_one()
    db.commit()

    return {"id": djelo_id, "umjetnik_id": trenutni.korisnik.id}
