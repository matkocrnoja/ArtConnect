import os

# Mora biti prije uvoza aplikacije: testovi nikad ne koriste prave Google podatke iz .env.
os.environ.update(
    GOOGLE_CLIENT_ID="testni-klijent",
    GOOGLE_CLIENT_SECRET="testna-tajna",
    GOOGLE_REDIRECT_URI="http://testserver/auth/google/callback",
    FRONTEND_URL="http://frontend.test",
    SECRET_KEY="testni-kljuc-koji-ima-dovoljno-znakova",
    COOKIE_SECURE="false",
)

from functools import cache

import psycopg
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.jezgra.baza import engine, get_db
from app.main import app


@pytest.fixture
def client():
    return TestClient(app)


# engine nema ograničenje spajanja, pa bi engine.connect() s ugašenom bazom čekao zauvijek.
# Zato se dostupnost provjerava izravno preko psycopga s ograničenjem od 3 s, i to samo jednom
# po pokretanju (cache), da se kod ugašene baze svi testovi s bazom preskoče odmah.
@cache
def baza_dostupna() -> bool:
    url = engine.url.set(drivername="postgresql").render_as_string(hide_password=False)
    try:
        psycopg.connect(url, connect_timeout=3).close()
    except psycopg.OperationalError:
        return False
    return True


# Koristi se baza iz .env, ali sve se radi unutar transakcije koja se na kraju testa poništava:
# commitovi u endpointima postaju savepointi (join_transaction_mode="create_savepoint"),
# pa u bazi ništa ne ostaje.
@pytest.fixture
def baza():
    if not baza_dostupna():
        pytest.skip("baza nije dostupna")

    veza = engine.connect()
    transakcija = veza.begin()
    # Ako netko drži zaključanu tablicu, test pada umjesto da visi.
    veza.execute(text("SET LOCAL lock_timeout = '10s'"))
    veza.execute(text("SET LOCAL statement_timeout = '30s'"))

    sesija = Session(bind=veza, join_transaction_mode="create_savepoint", autoflush=False)

    def testna_baza():
        yield sesija

    app.dependency_overrides[get_db] = testna_baza
    yield sesija
    app.dependency_overrides.pop(get_db, None)
    sesija.close()
    transakcija.rollback()
    veza.close()