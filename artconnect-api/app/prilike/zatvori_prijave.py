# posao za cron: zatvara prijave na prilikama kojima je istekao rok (otvoreno_za_prijave -> prijave_zatvorene)
# to je "Vremenski okidac"
# pokrece se iz mape artconnect-api:  python -m app.prilike.zatvori_prijave
# koristi isti .env kao API (treba DATABASE_URL i ostale obavezne postavke iz jezgra/postavke.py)

import logging
import sys

from sqlalchemy import text

from app.jezgra.baza import engine

log = logging.getLogger("zatvori_prijave")

# jedan UPDATE i odabire i zakljucava prilike, pa nema razmaka izmedu SELECT-a i UPDATE-a
# u kojem bi organizator mogao promijeniti priliku; RETURNING vraca sto je zatvoreno za zapis u log
# now() je u UTC-u kao i prijave_do (timestamptz), a upit koristi indeks prilike_status_prijave_do_idx
ZATVORI_ISTEKLE = text("""
    UPDATE prilike
    SET status = 'prijave_zatvorene'
    WHERE status = 'otvoreno_za_prijave'
      AND prijave_do <= now()
    RETURNING id, naziv, prijave_do
""")


def zatvori_istekle_prijave() -> int:
    # engine.begin() otvara transakciju i na kraju je commita (ili rollbacka ako dode do greske)
    with engine.begin() as veza:
        zatvorene = veza.execute(ZATVORI_ISTEKLE).all()

    for prilika in zatvorene:
        log.info("Zatvorene prijave: %s (%s), rok %s", prilika.naziv, prilika.id, prilika.prijave_do.isoformat())
    log.info("Ukupno zatvoreno prilika: %d", len(zatvorene))
    return len(zatvorene)


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    try:
        zatvori_istekle_prijave()
    except Exception:
        # cron vidi izlazni kod 1, a cijela greska ide u log
        log.exception("Zatvaranje prijava nije uspjelo")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
