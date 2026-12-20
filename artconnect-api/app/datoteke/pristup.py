import uuid
from dataclasses import dataclass

from fastapi import Depends, Form, HTTPException, status
from sqlalchemy import Row, text
from sqlalchemy.orm import Session

from app.auth.ovisnosti import (
    TrenutniKorisnik,
    get_current_user,
    get_optional_user,
    require_role,
)
from app.auth.sesija import Uloga
from app.jezgra.baza import get_db
from app.jezgra.s3 import kljuc_datoteke_djela, kljuc_datoteke_prijave, kljuc_datoteke_prilike


# Middleware koji se poziva kod /upload - vidi datoteke/rute.py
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

# Middleware koji se poziva kod GET /djela/{umjetnik_id}/{djelo_id}/{datoteka_id} - vidi datoteke/rute.py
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
    if vlasnik or javno_dostupno:
        return kljuc_datoteke_djela(umjetnik_id, djelo_id, datoteka_id, datoteka.mime_tip)

    # organizator vidi i privatno djelo ako je dio prijave na njegovu priliku (NF-03)
    if trenutni.uloga == Uloga.organizator:
        if djelo_je_u_prijavi_organizatora(db, djelo_id, trenutni.korisnik.id):
            return kljuc_datoteke_djela(umjetnik_id, djelo_id, datoteka_id, datoteka.mime_tip)

    raise HTTPException(status.HTTP_403_FORBIDDEN, "zabranjen_pristup")


# True ako je djelo prilozeno uz bilo koju prijavu na priliku ovog organizatora
# status prijave i prilike se ne gleda, pa organizator djelo vidi i nakon odabira
def djelo_je_u_prijavi_organizatora(db: Session, djelo_id: uuid.UUID, organizator_id: uuid.UUID) -> bool:
    redak = db.execute(
        text("""
            SELECT 1 FROM prijave_djela pd
            JOIN prijave p ON p.id = pd.prijava_id
            JOIN prilike pr ON pr.id = p.prilika_id
            WHERE pd.djelo_id = :djelo_id AND pr.organizator_id = :organizator_id
        """),
        {"djelo_id": djelo_id, "organizator_id": organizator_id},
    ).first()
    return redak is not None


@dataclass
class DatotekaZaPreuzimanje:
    kljuc: str
    naziv: str


# middleware koji se poziva za GET /prilike/{organizator_id}/{prilika_id}/{datoteka_id} (vidi datoteke/rute.py)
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


# middleware za GET /prijave/{prilika_id}/{prijava_id}/{datoteka_id} (vidi datoteke/rute.py)
# privitak prijave vide samo umjetnik koji je predao prijavu i organizator prilike, ostali dobivaju 404
def provjeri_pristup_datoteci_prijave(
    prilika_id: uuid.UUID,
    prijava_id: uuid.UUID,
    datoteka_id: uuid.UUID,
    trenutni: TrenutniKorisnik = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DatotekaZaPreuzimanje:
    # sva tri id-a provjeravaju se zajedno da se ne moze podmetnuti tudi datoteka_id
    datoteka = db.execute(
        text("""
            SELECT dp.naziv_datoteke, dp.mime_tip, p.umjetnik_id, pr.organizator_id
            FROM datoteke_prijave dp
            JOIN prijave p ON p.id = dp.prijava_id
            JOIN prilike pr ON pr.id = p.prilika_id
            WHERE dp.id = :datoteka_id
              AND p.id = :prijava_id
              AND pr.id = :prilika_id
        """),
        {"datoteka_id": datoteka_id, "prijava_id": prijava_id, "prilika_id": prilika_id},
    ).first()
    if datoteka is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "datoteka_ne_postoji")

    vlasnik = trenutni.uloga == Uloga.umjetnik and trenutni.korisnik.id == datoteka.umjetnik_id
    organizator = trenutni.uloga == Uloga.organizator and trenutni.korisnik.id == datoteka.organizator_id
    if not vlasnik and not organizator:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "datoteka_ne_postoji")

    return DatotekaZaPreuzimanje(
        kljuc=kljuc_datoteke_prijave(prilika_id, prijava_id, datoteka_id, datoteka.mime_tip),
        naziv=datoteka.naziv_datoteke,
    )