CREATE TABLE administratori (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_subject_id text NOT NULL UNIQUE,
  email             text NOT NULL,
  ime_prezime       text NOT NULL
    CHECK (char_length(btrim(ime_prezime)) BETWEEN 1 AND 100),
  trenutak_izrade   timestamp NOT NULL DEFAULT now()
);

COMMENT ON TABLE administratori IS
  'Administratori se ne registriraju sami, nego se unose ručno (seed).';

CREATE TABLE organizatori (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_subject_id  text NOT NULL UNIQUE,
  email              text NOT NULL,
  ime_prezime        text NOT NULL
    CHECK (char_length(btrim(ime_prezime)) BETWEEN 1 AND 100),
  naziv_organizacije text NOT NULL
    CHECK (char_length(btrim(naziv_organizacije)) BETWEEN 1 AND 200),
  ovjeren            boolean NOT NULL DEFAULT false,
  status_racuna      status_racuna NOT NULL DEFAULT 'aktivan',
  trenutak_izrade    timestamp NOT NULL DEFAULT now()
);

CREATE TABLE umjetnici (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_subject_id    text NOT NULL UNIQUE,
  email                text NOT NULL,
  ime_prezime          text NOT NULL
    CHECK (char_length(btrim(ime_prezime)) BETWEEN 1 AND 100),
  poveznice            text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(poveznice) <= 5),
  status_racuna        status_racuna NOT NULL DEFAULT 'aktivan',
  trenutak_izrade      timestamp NOT NULL DEFAULT now(),
  portfolio_biografija text,
  portfolio_opis       text,
  CONSTRAINT chk_umjetnik_portfolio_text
    CHECK (char_length(portfolio_biografija) <= 2000
       AND char_length(portfolio_opis) <= 2000)
);

CREATE TABLE podrucja_djelovanja (
  sifra_podrucja uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  naziv_podrucja text NOT NULL UNIQUE,
  aktivno        boolean NOT NULL DEFAULT true
);

CREATE TABLE umjetnici_podrucja (
  umjetnik_id    uuid NOT NULL REFERENCES umjetnici (id) ON DELETE CASCADE,
  sifra_podrucja uuid NOT NULL REFERENCES podrucja_djelovanja (sifra_podrucja),
  PRIMARY KEY (umjetnik_id, sifra_podrucja)
);

CREATE INDEX umjetnici_podrucja_sifra_podrucja_idx ON umjetnici_podrucja (sifra_podrucja);

INSERT INTO podrucja_djelovanja (naziv_podrucja) VALUES
  ('Slikarstvo'),
  ('Fotografija'),
  ('Skulptura'),
  ('Ilustracija'),
  ('Digitalna umjetnost');