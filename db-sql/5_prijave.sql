CREATE TABLE prijave (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prilika_id             uuid NOT NULL REFERENCES prilike (id) ON DELETE CASCADE,
  umjetnik_id            uuid NOT NULL REFERENCES umjetnici (id) ON DELETE CASCADE,
  status                 status_prijave NOT NULL DEFAULT 'predana',
  poruka                 text,
  oznacena_kao_pobjednik boolean NOT NULL DEFAULT false,
  razlog_odbijanja       text,
  sudjelovanje_skriveno  boolean NOT NULL DEFAULT false,
  sudjelovanje_istaknuto boolean NOT NULL DEFAULT false,
  trenutak_prijave       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_prijave_tekst
    CHECK (char_length(poruka) <= 2000 AND char_length(razlog_odbijanja) <= 500),
  CONSTRAINT chk_odbijena_ima_razlog
    CHECK (status <> 'odbijena' OR NULLIF(btrim(razlog_odbijanja), '') IS NOT NULL),
  CONSTRAINT chk_pobjednik_bez_razloga
    CHECK (NOT oznacena_kao_pobjednik OR razlog_odbijanja IS NULL),
  CONSTRAINT uq_prijave_id_umjetnik UNIQUE (id, umjetnik_id),
  CONSTRAINT uq_prijave_prilika_umjetnik UNIQUE (prilika_id, umjetnik_id)
);

CREATE INDEX prijave_umjetnik_id_idx ON prijave (umjetnik_id);

COMMENT ON COLUMN prijave.umjetnik_id IS
  'portfolio se šalje referencom, ne kopijom';
COMMENT ON COLUMN prijave.razlog_odbijanja IS
  'upisuje se tijekom odabira (do 500 znakova), umjetniku vidljiv tek kad je status ''odbijena''';

CREATE TABLE prijave_djela (
  prijava_id  uuid NOT NULL,
  djelo_id    uuid NOT NULL,
  umjetnik_id uuid NOT NULL,
  PRIMARY KEY (prijava_id, djelo_id),
  CONSTRAINT fk_prijave_djela_prijava
    FOREIGN KEY (prijava_id, umjetnik_id) REFERENCES prijave (id, umjetnik_id) ON DELETE CASCADE,
  CONSTRAINT fk_prijave_djela_djelo
    FOREIGN KEY (djelo_id, umjetnik_id) REFERENCES djela (id, umjetnik_id) ON DELETE CASCADE
);

CREATE INDEX prijave_djela_djelo_idx ON prijave_djela (djelo_id, umjetnik_id);

COMMENT ON TABLE prijave_djela IS
'Djela odabrana u prijavi (F-PP-1). Služi za:
- blokadu brisanja djela dok je prijava u statusu predana / u_pregledu / potrebna_dopuna
- vidljivost privatnih djela organizatoru prilike';

CREATE TABLE datoteke_prijave (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prijava_id     uuid NOT NULL REFERENCES prijave (id) ON DELETE CASCADE,
  naziv_datoteke text NOT NULL,
  mime_tip       text NOT NULL
);

CREATE INDEX datoteke_prijave_prijava_id_idx ON datoteke_prijave (prijava_id);

COMMENT ON COLUMN datoteke_prijave.naziv_datoteke IS
  'izvorni naziv (npr. ''motivacijsko_pismo.pdf'') za preuzimanje';
COMMENT ON COLUMN datoteke_prijave.mime_tip IS
  'mime_tip se provjerava na backendu prilikom uploada, tako da ga nije potrebno tu provjeravati da se izbjegne neusklađenost';

COMMENT ON TABLE datoteke_prijave IS
'Privitci prijave. Datoteke su u privatnom bucketu "prijave". Putanja objekta se ne sprema, nego se izvodi iz retka:
  {prilika_id}/{prijava_id}/{id}.{ext}
  - prilika_id: iz prijave (preko prijava_id)
  - ext: iz mime_tip ili naziv_datoteke

Prijenos:
  1. INSERT INTO datoteke_prijave (...) RETURNING id
  2. upload objekta na putanju sastavljenu s tim id-om
  3. ako upload ne uspije, obrisati redak (DELETE ... WHERE id = <id>)

Brisanje datoteke: prvo obrisati objekt iz bucketa, zatim redak.
Brisanje prijave: redci se brišu kaskadno, a objekte pod prefiksom {prilika_id}/{prijava_id}/ briše aplikacija.';

CREATE TABLE zahtjevi_za_dopunu (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prijava_id        uuid NOT NULL REFERENCES prijave (id) ON DELETE CASCADE,
  poruka            text NOT NULL,
  trenutak_zahtjeva timestamptz NOT NULL DEFAULT now(),
  trenutak_dopune   timestamptz
);

CREATE INDEX zahtjevi_za_dopunu_prijava_id_idx ON zahtjevi_za_dopunu (prijava_id);

CREATE UNIQUE INDEX ux_otvorena_dopuna ON zahtjevi_za_dopunu (prijava_id)
  WHERE trenutak_dopune IS NULL;

COMMENT ON TABLE zahtjevi_za_dopunu IS
  'Jedna prijava može imati više zahtjeva za dopunu, ali samo jedan otvoreni (trenutak_dopune IS NULL) istodobno (ux_otvorena_dopuna).';
COMMENT ON COLUMN zahtjevi_za_dopunu.poruka IS
  'poruka organizatora, obavezna (F-OP-2)';
COMMENT ON COLUMN zahtjevi_za_dopunu.trenutak_dopune IS
  'NULL dok umjetnik ne pošalje dopunu';