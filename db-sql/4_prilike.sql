CREATE TABLE vrste_prilika (
  sifra_vrste uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv_vrste text NOT NULL UNIQUE,
  aktivno     boolean NOT NULL DEFAULT true
);

INSERT INTO vrste_prilika (naziv_vrste) VALUES
  ('Natječaj'),
  ('Izložba'),
  ('Radionica'),
  ('Umjetnička rezidencija'),
  ('Festival'),
  ('Stipendija');

CREATE TABLE prilike (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organizator_id      uuid NOT NULL REFERENCES organizatori (id) ON DELETE CASCADE,
  sifra_vrste         uuid NOT NULL REFERENCES vrste_prilika (sifra_vrste),
  sifra_podrucja      uuid NOT NULL REFERENCES podrucja_djelovanja (sifra_podrucja),
  naziv               text NOT NULL,
  markdown_opis       text NOT NULL,
  prijave_do          timestamptz NOT NULL,
  pocetak_dogadanja   timestamptz NOT NULL,
  zavrsetak_dogadanja timestamptz,
  mjesto              text,
  adresa              text,
  geo_sirina          double precision CHECK (geo_sirina BETWEEN -90 AND 90),
  geo_duzina          double precision CHECK (geo_duzina BETWEEN -180 AND 180),
  status              status_prilike NOT NULL DEFAULT 'priprema',
  trenutak_izrade     timestamptz NOT NULL DEFAULT now(),
  trenutak_objave     timestamptz,
  uklonjeno_zbog      text,
  CONSTRAINT chk_prilike_pocetak
    CHECK (pocetak_dogadanja >= prijave_do),
  CONSTRAINT chk_prilike_zavrsetak
    CHECK (zavrsetak_dogadanja IS NULL OR zavrsetak_dogadanja >= pocetak_dogadanja),
  CONSTRAINT chk_prilike_koordinate
    CHECK ((geo_sirina IS NULL) = (geo_duzina IS NULL)
       AND (geo_sirina IS NULL OR adresa IS NOT NULL))
);

COMMENT ON COLUMN prilike.adresa IS
  'formatirana adresa koju je vratio geokoder (OpenStreetMap Nominatim)';
COMMENT ON COLUMN prilike.geo_sirina IS
  'zemljopisna širina (lat) adrese iz geokodera; sprema se da se adresa ne geokodira pri svakom prikazu karte';
COMMENT ON COLUMN prilike.geo_duzina IS
  'zemljopisna dužina (lng) adrese iz geokodera; NULL zajedno s geo_sirina';

CREATE INDEX prilike_status_prijave_do_idx ON prilike (status, prijave_do);
CREATE INDEX prilike_organizator_id_idx    ON prilike (organizator_id);

CREATE TABLE datoteke_prilike (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prilika_id     uuid NOT NULL REFERENCES prilike (id) ON DELETE CASCADE,
  naziv_datoteke text NOT NULL,
  mime_tip       text NOT NULL
);

CREATE INDEX datoteke_prilike_prilika_id_idx ON datoteke_prilike (prilika_id);
COMMENT ON TABLE datoteke_prilike IS
'Privitci prilike. Datoteke su u privatnom bucketu "prilike". Putanja objekta se ne sprema, nego se izvodi iz retka:
  {organizator_id}/{prilika_id}/{id}.{ext}
  - organizator_id: iz prilike (preko prilika_id)
  - ext: iz mime_tip ili naziv_datoteke

Prijenos:
  1. INSERT INTO datoteke_prilike (...) RETURNING id
  2. upload objekta na putanju sastavljenu s tim id-om
  3. ako upload ne uspije, obrisati redak (DELETE ... WHERE id = <id>)

Brisanje datoteke: prvo obrisati objekt iz bucketa, zatim redak.
Brisanje prilike: redci se brišu kaskadno, a objekte pod prefiksom {organizator_id}/{prilika_id}/ briše aplikacija.';