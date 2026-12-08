import uuid
from dataclasses import dataclass

from fastapi import Depends, FastAPI, Form, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Row, text
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware

from app.config import get_settings
from app.database import get_db
from app.dependencies import (
    TrenutniKorisnik,
    get_current_user,
    get_optional_user,
    require_role,
)
from app.s3storage import kljuc_datoteke_djela, kljuc_datoteke_prilike
from app.sesija import Uloga

# dopušta frontendu da javasrciptom fetcha backend, na razlicitim adresama
def setup_cors(app: FastAPI):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[get_settings().frontend_url],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


def setup_session(app: FastAPI):
    # Služi samo za state i nonce tijekom odlaska na Google, a prava sesija je kolačić "sesija".
    settings = get_settings()
    app.add_middleware(
        SessionMiddleware,
        secret_key=settings.secret_key.get_secret_value(),
        session_cookie="oauth_state",
        max_age=10 * 60,
        same_site="lax",
        https_only=settings.cookie_secure,
    )
#setup_cors i setup_session se pozivaju jednom pri pokretanju servera - vidi main.py


# Middleware koji se poziva kod /upload - vidi routers/media.py
def provjeri_vlasnistvo_djela(
    djelo_id: uuid.UUID = Form(),
    trenutni: TrenutniKorisnik = Depends(require_role(Uloga.umjetnik)),
    db: Session = Depends(get_db),
) -> Row:
    djelo = db.execute(
        text("""
            SELECT id, umjetnik_id FROM djela
            WHERE id = :djelo_id AND umjetnik_id = :umjetnik_id
        """),
        {"djelo_id": djelo_id, "umjetnik_id": trenutni.korisnik.id},
    ).first()
    if djelo is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "djelo_ne_postoji")
    return djelo

# Middleware koji se poziva kod GET /djela/{umjetnik_id}/{djelo_id}/{datoteka_id} - vidi routers/media.py
def provjeri_pristup_datoteci(
    umjetnik_id: uuid.UUID,
    djelo_id: uuid.UUID,
    datoteka_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> str:
    datoteka = db.execute(
        text("""
            SELECT dd.mime_tip, d.javno, d.uklonjeno_zbog
            FROM datoteke_djela dd
            JOIN djela d ON d.id = dd.djelo_id
            WHERE dd.id = :datoteka_id
              AND d.id = :djelo_id
              AND d.umjetnik_id = :umjetnik_id
        """),
        {"datoteka_id": datoteka_id, "djelo_id": djelo_id, "umjetnik_id": umjetnik_id},
    ).first()
    if datoteka is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "datoteka_ne_postoji")

    # usporedba dohvacenih podataka sa korisnikom koji im pokušava pristupiti
    vlasnik = trenutni.uloga == Uloga.umjetnik and trenutni.korisnik.id == umjetnik_id
    javno_dostupno = datoteka.javno and datoteka.uklonjeno_zbog is None

    # Osoba koja pristupa datoteci mora biti vlasnik ili ona mora biti javno dostupna
    if not vlasnik and not javno_dostupno:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "zabranjen_pristup")

    return kljuc_datoteke_djela(umjetnik_id, djelo_id, datoteka_id, datoteka.mime_tip)


@dataclass
class DatotekaZaPreuzimanje:
    kljuc: str
    naziv: str


# middleware koji se poziva za GET /prilike/{organizator_id}/{prilika_id}/{datoteka_id} (vidi routers/media.py)
# datoteku vidi samo organizator prilike, a ostali samo ako je prilika objavljena (nije pripremi) ili 
# moderator nije uklonio
def provjeri_pristup_datoteci_prilike(
    organizator_id: uuid.UUID,
    prilika_id: uuid.UUID,
    datoteka_id: uuid.UUID,
    trenutni: TrenutniKorisnik | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> DatotekaZaPreuzimanje:
    #odmah se provjeravaju sva tri parametra zbog sigurnosti pristupa (da se ne umetne strani datoteka_id)
    datoteka = db.execute(
        text("""
            SELECT dp.naziv_datoteke, dp.mime_tip, p.status, p.uklonjeno_zbog
            FROM datoteke_prilike dp
            JOIN prilike p ON p.id = dp.prilika_id
            WHERE dp.id = :datoteka_id
              AND p.id = :prilika_id
              AND p.organizator_id = :organizator_id
        """),
        {"datoteka_id": datoteka_id, "prilika_id": prilika_id, "organizator_id": organizator_id},
    ).first()
    if datoteka is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "datoteka_ne_postoji")
    #ako je posjetitelj vlasnik ili je javno dostupno inace baca 404
    vlasnik = (
        trenutni is not None
        and trenutni.uloga == Uloga.organizator
        and trenutni.korisnik.id == organizator_id
    )
    javno_dostupno = datoteka.status != "priprema" and datoteka.uklonjeno_zbog is None

    if not vlasnik and not javno_dostupno:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "datoteka_ne_postoji")

    return DatotekaZaPreuzimanje(
        kljuc=kljuc_datoteke_prilike(organizator_id, prilika_id, datoteka_id, datoteka.mime_tip),
        naziv=datoteka.naziv_datoteke,
    )