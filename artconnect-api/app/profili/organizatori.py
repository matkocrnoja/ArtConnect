import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.ovisnosti import TrenutniKorisnik, require_role
from app.auth.sesija import Uloga
from app.jezgra.baza import get_db
from app.profili.pravila import provjeri_naziv_organizacije, provjeri_puno_ime

router = APIRouter(prefix="/organizers", tags=["organizers"])


class ProfilOrganizatoraUlaz(BaseModel):
    # extra="forbid": e-adresa (i svako drugo nepoznato polje) ne smije se poslati.
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    ime_prezime: str = ""  # jedno polje, sprema se izravno u stupac ime_prezime
    naziv_organizacije: str = ""


def dohvati_profil_organizatora(db: Session, organizator_id: uuid.UUID) -> dict:
    organizator = db.execute(
        text("""
            SELECT id, email, ime_prezime, naziv_organizacije, ovjeren
            FROM organizatori WHERE id = :id
        """),
        {"id": organizator_id},
    ).one()
    return {
        "id": organizator.id,
        "ime_prezime": organizator.ime_prezime or "",
        "email": organizator.email,
        "naziv_organizacije": organizator.naziv_organizacije or "",
        "ovjeren": organizator.ovjeren,
    }

# Dohvati profil trenutnog organizatora
@router.get("/me")
def moj_profil(
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
):
    return dohvati_profil_organizatora(db, trenutni.korisnik.id)

# Spremi profil trenutnog organizatora. Polja koja nisu poslana ostaju nepromijenjena.
@router.put("/me")
def spremi_moj_profil(
    podaci: ProfilOrganizatoraUlaz,
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.organizator)),
    db: Session = Depends(get_db),
):
    ime_prezime = provjeri_puno_ime(podaci.ime_prezime)
    naziv = provjeri_naziv_organizacije(podaci.naziv_organizacije)

    organizator_id = trenutni.korisnik.id
    # UPDATE namjerno ne sadrži stupac email.
    db.execute(
        text("""
            UPDATE organizatori
            SET ime_prezime = :ime_prezime, naziv_organizacije = :naziv_organizacije
            WHERE id = :id
        """),
        {
            "id": organizator_id,
            "ime_prezime": ime_prezime,
            "naziv_organizacije": naziv,
        },
    )
    db.commit()

    return dohvati_profil_organizatora(db, organizator_id)
