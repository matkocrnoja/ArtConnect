import uuid

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth.google import oauth
from app.auth.sesija import (
    KOLACIC_REGISTRACIJE,
    KOLACIC_SESIJE,
    Uloga,
    procitaj_token_registracije,
    stvori_token_registracije,
    stvori_token_sesije,
)

FRONTEND = "http://frontend.test"
EMAIL = "novi@example.com"


def lazni_google(monkeypatch: pytest.MonkeyPatch, sub: str, email: str) -> None:
    async def lazni_token(request: Request) -> dict:
        return {"userinfo": {"sub": sub, "email": email}}

    monkeypatch.setattr(oauth.google, "authorize_access_token", lazni_token)


# Kolačić registracije inače postavlja ruta /auth/google/callback; u testovima ga postavljamo ručno.
def postavi_kolacic_registracije(client: TestClient, sub: str, uloga: Uloga) -> None:
    token = stvori_token_registracije(sub, EMAIL, uloga)
    client.cookies.set(KOLACIC_REGISTRACIJE, token)


def aktivno_podrucje(baza: Session) -> str:
    sifra = baza.execute(
        text("SELECT sifra_podrucja FROM podrucja_djelovanja WHERE aktivno LIMIT 1")
    ).scalar_one()
    return str(sifra)


def podaci_umjetnika(baza: Session) -> dict:
    return {
        "ime": "Ana",
        "prezime": "Anić",
        "sifre_podrucja": [aktivno_podrucje(baza)],
        "poveznice": ["https://ana.example.com"],
    }


def kolacic_obrisan(odgovor, naziv: str) -> bool:
    for kolacic in odgovor.headers.get_list("set-cookie"):
        if kolacic.startswith(naziv + "=") and "Max-Age=0" in kolacic:
            return True
    return False


# Scenarij: korisnik koji još nema račun započne registraciju kao umjetnik i prijavi se preko Googlea.
# Ocekivano: preusmjeravanje na /registracija?uloga=umjetnik i kolačić registracije u kojem su
#   njegov Google ID, e-adresa i uloga; kolačić sesije se ne postavlja.
def test_novi_korisnik_ide_na_registraciju(
    client: TestClient, baza: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    sub = f"test-{uuid.uuid4()}"
    lazni_google(monkeypatch, sub, EMAIL)

    odgovor = client.get("/auth/google/callback?state=umjetnik.abc", follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/registracija?uloga=umjetnik"
    assert KOLACIC_SESIJE not in odgovor.cookies

    identitet = procitaj_token_registracije(odgovor.cookies[KOLACIC_REGISTRACIJE])
    assert identitet is not None
    assert identitet["sub"] == sub
    assert identitet["email"] == EMAIL
    assert identitet["uloga"] == "umjetnik"


# Scenarij: korisnik koji nema račun pokuša se preko Googlea registrirati kao administrator.
# Ocekivano: preusmjeravanje na početnu stranicu s greškom "nije_administrator";
#   kolačić registracije se ne postavlja.
def test_nepoznati_administrator_se_ne_registrira(
    client: TestClient, baza: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    lazni_google(monkeypatch, f"test-{uuid.uuid4()}", EMAIL)

    odgovor = client.get("/auth/google/callback?state=administrator.abc", follow_redirects=False)

    assert odgovor.status_code == 302
    assert odgovor.headers["location"] == FRONTEND + "/?greska=nije_administrator"
    assert KOLACIC_REGISTRACIJE not in odgovor.cookies


# Scenarij: korisnik pošalje podatke za registraciju bez kolačića registracije
#   (nije se prijavio preko Googlea ili je kolačić istekao).
# Ocekivano: 401 "registracija_istekla".
def test_registracija_bez_kolacica(client: TestClient) -> None:
    odgovor = client.post("/auth/register", json={})

    assert odgovor.status_code == 401
    assert odgovor.json()["detail"] == "registracija_istekla"


# Scenarij: u kolačić registracije podmetne se ispravno potpisan token sesije.
# Ocekivano: 401 "registracija_istekla" jer token sesije nije namijenjen registraciji.
def test_token_sesije_ne_vrijedi_za_registraciju(client: TestClient) -> None:
    token_sesije = stvori_token_sesije(uuid.uuid4(), Uloga.umjetnik)
    client.cookies.set(KOLACIC_REGISTRACIJE, token_sesije)

    odgovor = client.post("/auth/register", json={})

    assert odgovor.status_code == 401
    assert odgovor.json()["detail"] == "registracija_istekla"


# Scenarij: korisnik se s valjanim kolačićem registracije pokuša registrirati kao administrator.
# Ocekivano: 403 "registracija_nije_dopustena".
def test_administrator_se_ne_moze_registrirati(client: TestClient) -> None:
    postavi_kolacic_registracije(client, f"test-{uuid.uuid4()}", Uloga.administrator)

    odgovor = client.post("/auth/register", json={})

    assert odgovor.status_code == 403
    assert odgovor.json()["detail"] == "registracija_nije_dopustena"


# Scenarij: umjetnik s valjanim kolačićem registracije pošalje ispravne podatke
#   (ime sa suvišnim razmacima, jedno područje i jednu poveznicu).
# Ocekivano: 201, postavljen kolačić sesije i obrisan kolačić registracije; u bazi je umjetnik
#   "Ana Anić" s e-adresom iz kolačića, tom poveznicom i jednim područjem.
def test_registracija_umjetnika(client: TestClient, baza: Session) -> None:
    sub = f"test-{uuid.uuid4()}"
    postavi_kolacic_registracije(client, sub, Uloga.umjetnik)
    podaci = podaci_umjetnika(baza)
    podaci["ime"] = "  Ana  "

    odgovor = client.post("/auth/register", json=podaci)

    assert odgovor.status_code == 201, odgovor.text
    assert odgovor.json()["uloga"] == "umjetnik"
    assert KOLACIC_SESIJE in odgovor.cookies
    assert kolacic_obrisan(odgovor, KOLACIC_REGISTRACIJE)

    umjetnik = baza.execute(
        text("SELECT * FROM umjetnici WHERE google_subject_id = :sub"),
        {"sub": sub},
    ).first()
    assert umjetnik is not None
    assert str(umjetnik.id) == odgovor.json()["id"]
    assert umjetnik.ime_prezime == "Ana Anić"
    assert umjetnik.email == EMAIL
    assert umjetnik.poveznice == ["https://ana.example.com"]

    broj_podrucja = baza.execute(
        text("SELECT count(*) FROM umjetnici_podrucja WHERE umjetnik_id = :id"),
        {"id": umjetnik.id},
    ).scalar_one()
    assert broj_podrucja == 1


# Scenarij: organizator s valjanim kolačićem registracije pošalje ime, prezime
#   i naziv organizacije sa suvišnim razmacima.
# Ocekivano: 201; u bazi je organizator "Ivo Ivić" s nazivom organizacije "Studio 54"
#   (suvišni razmaci su uklonjeni), a račun mu još nije ovjeren.
def test_registracija_organizatora(client: TestClient, baza: Session) -> None:
    sub = f"test-{uuid.uuid4()}"
    postavi_kolacic_registracije(client, sub, Uloga.organizator)
    podaci = {"ime": "Ivo", "prezime": "Ivić", "naziv_organizacije": "  Studio   54 "}

    odgovor = client.post("/auth/register", json=podaci)

    assert odgovor.status_code == 201, odgovor.text
    assert odgovor.json()["uloga"] == "organizator"

    organizator = baza.execute(
        text("SELECT * FROM organizatori WHERE google_subject_id = :sub"),
        {"sub": sub},
    ).first()
    assert organizator is not None
    assert organizator.ime_prezime == "Ivo Ivić"
    assert organizator.naziv_organizacije == "Studio 54"
    assert organizator.ovjeren is False


# Scenarij: organizator pošalje ime i prezime, ali ne i naziv organizacije.
# Ocekivano: 422 "naziv_organizacije_obavezan".
def test_registracija_organizatora_bez_naziva(client: TestClient, baza: Session) -> None:
    postavi_kolacic_registracije(client, f"test-{uuid.uuid4()}", Uloga.organizator)

    odgovor = client.post("/auth/register", json={"ime": "Ivo", "prezime": "Ivić"})

    assert odgovor.status_code == 422
    assert odgovor.json()["detail"] == "naziv_organizacije_obavezan"


# Scenarij: korisnik se istim Google računom dvaput registrira kao umjetnik.
# Ocekivano: prva registracija vraća 201, druga 409 "vec_registriran".
def test_dvostruka_registracija(client: TestClient, baza: Session) -> None:
    sub = f"test-{uuid.uuid4()}"
    podaci = podaci_umjetnika(baza)

    postavi_kolacic_registracije(client, sub, Uloga.umjetnik)
    prva = client.post("/auth/register", json=podaci)
    assert prva.status_code == 201, prva.text

    # Prva registracija briše kolačić registracije, pa ga za drugi pokušaj treba postaviti ponovno.
    postavi_kolacic_registracije(client, sub, Uloga.umjetnik)
    druga = client.post("/auth/register", json=podaci)

    assert druga.status_code == 409
    assert druga.json()["detail"] == "vec_registriran"


# Scenarij: umjetnik pošalje podatke za registraciju u kojima je jedan podatak neispravan:
#   prazno ili neispravno ime ili prezime, predugačko ime i prezime zajedno, nijedno odabrano
#   područje, nepostojeće područje, neispravna poveznica ili više od 5 poveznica.
# Ocekivano: 422 i kod greške koji odgovara tom podatku.
@pytest.mark.parametrize(
    ("promjene", "kod"),
    [
        ({"ime": "   "}, "ime_obavezno"),
        ({"ime": "Ana3"}, "ime_neispravno"),
        ({"prezime": ""}, "prezime_obavezno"),
        ({"prezime": "Anić!"}, "prezime_neispravno"),
        ({"ime": "A" * 60, "prezime": "B" * 60}, "ime_prezime_predugo"),
        ({"sifre_podrucja": []}, "podrucje_obavezno"),
        ({"sifre_podrucja": [str(uuid.uuid4())]}, "neispravno_podrucje"),
        ({"poveznice": ["nije poveznica"]}, "neispravna_poveznica"),
        ({"poveznice": ["https://ana.example.com"] * 6}, "previse_poveznica"),
    ],
)
def test_registracija_umjetnika_provjerava_podatke(
    client: TestClient, baza: Session, promjene: dict, kod: str
) -> None:
    postavi_kolacic_registracije(client, f"test-{uuid.uuid4()}", Uloga.umjetnik)
    podaci = podaci_umjetnika(baza)
    podaci.update(promjene)

    odgovor = client.post("/auth/register", json=podaci)

    assert odgovor.status_code == 422
    assert odgovor.json()["detail"] == kod
