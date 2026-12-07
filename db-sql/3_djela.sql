CREATE TABLE djela (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  umjetnik_id         uuid NOT NULL REFERENCES umjetnici (id) ON DELETE CASCADE,
  naziv               text NOT NULL,
  godina_nastanka     smallint,
  tehnika             text,
  dimenzije           text,
  opis                text,
  javno               boolean NOT NULL DEFAULT false,
  trenutak_izrade     timestamp NOT NULL DEFAULT now(),
  uklonjeno_zbog      text,
  CONSTRAINT uq_djela_id_umjetnik UNIQUE (id, umjetnik_id)
);
CREATE INDEX djela_javno_trenutak_izrade_idx ON djela (javno, trenutak_izrade);
COMMENT ON COLUMN djela.dimenzije IS
  'slobodan tekst, npr. ''50 x 70 cm'', ''1920 x 1080 px'', ''promjenjive dimenzije''';

CREATE TABLE datoteke_djela (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  djelo_id           uuid NOT NULL REFERENCES djela (id) ON DELETE CASCADE,
  mime_tip           text NOT NULL,
  trenutak_prijenosa timestamp NOT NULL DEFAULT now()
);

CREATE INDEX datoteke_djela_djelo_id_idx ON datoteke_djela (djelo_id);

COMMENT ON COLUMN datoteke_djela.mime_tip IS
  'mime_tip se provjerava na backendu prilikom uploada, tako da ga nije potrebno tu provjeravati da se izbjegne neusklađenost';

COMMENT ON TABLE datoteke_djela IS
'Datoteke djela. Datoteke su u privatnom bucketu "djela". Putanja objekta se ne sprema, nego se izvodi iz retka:
  {umjetnik_id}/{djelo_id}/{id}.{ext}
  - umjetnik_id: iz djela (preko djelo_id)
  - ext: iz mime_tip

Prijenos:
  1. INSERT INTO datoteke_djela (...) RETURNING id
  2. upload objekta na putanju sastavljenu s tim id-om
  3. ako upload ne uspije, obrisati redak (DELETE ... WHERE id = <id>)

Brisanje datoteke: prvo obrisati objekt iz bucketa, zatim redak.
Brisanje djela: redci se brišu kaskadno, a objekte pod prefiksom {umjetnik_id}/{djelo_id}/ briše aplikacija.';