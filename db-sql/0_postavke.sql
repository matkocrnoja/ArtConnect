CREATE TABLE postavke_sustava (
  kljuc      text PRIMARY KEY,
  vrijednost text NOT NULL,
  CONSTRAINT chk_postavke_pozitivan_broj
    CHECK (kljuc !~ '^(max_|trajanje_)' OR vrijednost ~ '^[1-9][0-9]{0,8}$')
);

INSERT INTO postavke_sustava (kljuc, vrijednost) VALUES
  ('max_velicina_datoteke_mb',        '5'),
  ('max_br_privitaka',                '3'),
  ('trajanje_sesije_umjetnik_h',      '24'),
  ('trajanje_sesije_organizator_h',   '24'),
  ('trajanje_sesije_administrator_h', '1'),
  ('mime_types',                      'image/png,image/jpeg,image/gif,application/pdf');