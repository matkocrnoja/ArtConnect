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

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.jezgra.baza import engine, get_db
from app.main import app


@pytest.fixture
def client():
    return TestClient(app)


# Koristi se baza iz .env, ali sve se radi unutar transakcije koja se na kraju testa poništava:
# commitovi u endpointima postaju savepointi (join_transaction_mode="create_savepoint"),
# pa u bazi ništa ne ostaje.
@pytest.fixture
def baza():
    try:
        veza = engine.connect()
    except OperationalError:
        pytest.skip("baza nije dostupna")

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