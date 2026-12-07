CREATE TYPE status_racuna AS ENUM (
  'aktivan',
  'blokiran'
);

CREATE TYPE vrsta_obavijesti AS ENUM (
  'promjena_statusa_prijave',
  'zahtjev_za_dopunu',
  'poziv_na_priliku',
  'odabir_zavrsen',
  'sadrzaj_uklonjen',
  'nova_prijava',
  'poslana_dopuna',
  'povucena_prijava'
);

CREATE TYPE status_prijave AS ENUM (
  'predana',
  'u_pregledu',
  'potrebna_dopuna',
  'prihvacena',
  'odbijena'
);

CREATE TYPE status_prilike AS ENUM (
  'priprema',
  'otvoreno_za_prijave',
  'prijave_zatvorene',
  'u_procesu_odabira',
  'zavrseno'
);