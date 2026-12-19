import uuid

import pytest
from authlib.common.errors import AuthlibBaseError
from fastapi import Request
from fastapi.responses import RedirectResponse
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.google import oauth
from app.auth.sesija import KOLACIC_REGISTRACIJE, KOLACIC_SESIJE

GOOGLE_ADRESA = "https://accounts.google.test/o/oauth2/auth?client_id=testni-klijent"
FRONTEND = "http://frontend.test"
CALLBACK_PRIJAVE = "/auth/google/callback?state=umjetnik.prijava.abc"


def lazni_google(monkeypatch: pytest.MonkeyPatch, sub: str, email: str) -> None:
    async def lazni_token(request: Request) -> dict:
        return {"userinfo": {"sub": sub, "email": email}}

    monkeypatch.setattr(oauth.google, "authorize_access_token", lazni_token)


def novi_umjetnik(baza: Session, sub: str, status_racuna: str) -> uuid.UUID:
    umjetnik_id = baza.execute(
        text("""
            INSERT INTO umjetnici (google_subject_id, email, ime_prezime, status_racuna)
            VALUES (:sub, 'umjetnik@example.com', 'Test Umjetnik', CAST(:status AS status_racuna))
            RETURNING id
        """),
        {"sub": sub, "status": status_racuna},
    ).scalar_one()
    return umjetnik_id


# Scenarij: korisnik na stranici za prijavu odabere ulogu umjetnika (POST /auth/prijava).
# Ocekivano: 200 i adresa Googleove stranice za prijavu; parametar state počinje s "umjetnik.prijava.".
def test_prijava_vraca_google_adresu(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    poslani_state = {}

    async def lazni_odlazak(request: Request, redirect_uri: str, state: str) -> RedirectResponse:
        poslani_state["state"] = state
        return RedirectResponse(GOOGLE_ADRESA, status_code=302)

    monkeypatch.setattr(oauth.google, "authorize_redirect", lazni_odlazak)

    odgovor = client.post("/auth/prijava", json={"uloga": "umjetnik"})

    assert odgovor.status_code == 200
    assert odgovor.json() == {"url": GOOGLE_ADRESA}
    assert poslani_state["state"].startswith("umjetnik.prijava.")


# Scenarij: korisnik se pokuša prijaviti s ulogom koja ne postoji ("gost").
# Ocekivano: 422 jer uloga mora biti umjetnik, organizator ili administrator.
def test_prijava_odbija_nepoznatu_ulogu(client: TestClient) -> None:
    odgovor = client.post("/auth/prijava", json={"uloga": "gost"})

    assert odgovor.status_code == 422


# Scenarij: korisnik odustane od prijave na Googleovoj stranici, pa Google vrati error=access_denied.
# Ocekivano: preusmjeravanje na početnu stranicu frontenda s greškom "odustanak".
def test_odustanak_na_googleu(client: TestClient) -> None:
    odgovor = client.get("/auth/google/callback?error=access_denied", follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/?greska=odustanak"


# Scenarij: Google odbije zamijeniti autorizacijski kod za token (npr. kod je istekao ili je već iskorišten).
# Ocekivano: preusmjeravanje na početnu stranicu s greškom "neuspjela_prijava".
def test_greska_kod_googlea(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    async def neuspjeli_token(request: Request) -> dict:
        raise AuthlibBaseError(error="invalid_grant")

    monkeypatch.setattr(oauth.google, "authorize_access_token", neuspjeli_token)

    odgovor = client.get(CALLBACK_PRIJAVE, follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/?greska=neuspjela_prijava"


# Scenarij: Google vrati podatke o korisniku, ali bez e-adrese.
# Ocekivano: preusmjeravanje na početnu stranicu s greškom "neuspjela_prijava".
def test_google_bez_emaila(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    lazni_google(monkeypatch, "neki-sub", "")

    odgovor = client.get(CALLBACK_PRIJAVE, follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/?greska=neuspjela_prijava"


# Scenarij: korisnik se pokuša prijaviti Google računom koji nije registriran u aplikaciji.
# Ocekivano: preusmjeravanje na /prijava s greškom "nije_registriran";
#   ne postavlja se ni kolačić sesije ni kolačić registracije.
def test_prijava_neregistriranog_korisnika(
    client: TestClient, baza: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    lazni_google(monkeypatch, f"test-{uuid.uuid4()}", "novi@example.com")

    odgovor = client.get(CALLBACK_PRIJAVE, follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/prijava?greska=nije_registriran"
    assert KOLACIC_SESIJE not in odgovor.cookies
    assert KOLACIC_REGISTRACIJE not in odgovor.cookies


# Scenarij: registrirani umjetnik se prijavi preko Googlea, a zatim dohvati /auth/me.
# Ocekivano: preusmjeravanje na /dashboard i postavljen kolačić sesije;
#   /auth/me vraća podatke tog umjetnika.
def test_prijava_postojeceg_umjetnika(
    client: TestClient, baza: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    sub = f"test-{uuid.uuid4()}"
    umjetnik_id = novi_umjetnik(baza, sub, "aktivan")
    lazni_google(monkeypatch, sub, "umjetnik@example.com")

    odgovor = client.get(CALLBACK_PRIJAVE, follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/dashboard"
    assert KOLACIC_SESIJE in odgovor.cookies

    ja = client.get("/auth/me")

    assert ja.status_code == 200
    assert ja.json() == {
        "id": str(umjetnik_id),
        "ime_prezime": "Test Umjetnik",
        "email": "umjetnik@example.com",
        "uloga": "umjetnik",
    }


# Scenarij: umjetnik s blokiranim računom pokuša se prijaviti preko Googlea.
# Ocekivano: preusmjeravanje na početnu stranicu s greškom "racun_blokiran";
#   kolačić sesije se ne postavlja.
def test_prijava_blokiranog_umjetnika(
    client: TestClient, baza: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    sub = f"test-{uuid.uuid4()}"
    novi_umjetnik(baza, sub, "blokiran")
    lazni_google(monkeypatch, sub, "umjetnik@example.com")

    odgovor = client.get(CALLBACK_PRIJAVE, follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/?greska=racun_blokiran"
    assert KOLACIC_SESIJE not in odgovor.cookies


# Scenarij: neprijavljeni korisnik zatraži svoje podatke (GET /auth/me).
# Ocekivano: 401 "nije_prijavljen".
def test_me_bez_prijave(client: TestClient) -> None:
    odgovor = client.get("/auth/me")

    assert odgovor.status_code == 401
    assert odgovor.json()["detail"] == "nije_prijavljen"


# Scenarij: korisnik se odjavi (POST /auth/logout).
# Ocekivano: 204 i zaglavlje Set-Cookie koje briše kolačić sesije (Max-Age=0).
def test_odjava_brise_kolacic(client: TestClient) -> None:
    odgovor = client.post("/auth/logout")

    assert odgovor.status_code == 204
    kolacic = odgovor.headers["set-cookie"]
    assert kolacic.startswith(KOLACIC_SESIJE + "=")
    assert "Max-Age=0" in kolacic
