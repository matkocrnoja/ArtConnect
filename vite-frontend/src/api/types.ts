export interface Korisnik {
  id: string;
  ime_prezime: string;
  email: string;
  uloga: "umjetnik" | "organizator" | "administrator";
  ovjeren?: boolean; // samo za organizatora
}

export interface Podrucje {
  sifra_podrucja: string;
  naziv_podrucja: string;
  aktivno?: boolean; // samo u profilu umjetnika (GET /artists/me)
}

// Odgovor GET/PUT /artists/me
export interface ProfilUmjetnika {
  id: string;
  ime_prezime: string;
  email: string;
  podrucja: Podrucje[];
  poveznice: string[];
}

// Odgovor GET/PUT /organizers/me
export interface ProfilOrganizatora {
  id: string;
  ime_prezime: string;
  email: string;
  naziv_organizacije: string;
  ovjeren: boolean;
}

export interface PostavkeMedia {
  mime_types: string[];
  max_velicina_datoteke_mb: number;
  max_br_privitaka: number;
}

// Tipovi prilika prate db-sql/4_prilike.sql: nazivi polja su nazivi stupaca,
// uuid i timestamptz dolaze kao string (timestamptz u ISO 8601 formatu).

// ENUM status_prilike
export type OpportunityStatus =
  | "priprema"
  | "otvoreno_za_prijave"
  | "prijave_zatvorene"
  | "u_procesu_odabira"
  | "zavrseno";

// Tablica vrste_prilika
export type OpportunityType = {
  sifra_vrste: string;
  naziv_vrste: string;
  aktivno: boolean;
};

// Tablica datoteke_prilike
export type OpportunityFile = {
  id: string;
  prilika_id: string;
  naziv_datoteke: string;
  mime_tip: string; // dopušteni tipovi dolaze iz usePostavkeMedia()
  url: string; // nije stupac: putanja objekta izvodi se iz retka, API vraća poveznicu
};

// Ime izvorne datoteke se ne pohranjuje; datoteku identificira id (S3 ključ),
// a veličinu backend čita iz S3 (0 ako S3 trenutno nije dostupan).
export type ArtworkFile = {
  id: string;
  mimeType: string; // npr. "image/png", "application/pdf" (ovisi o postavkama sustava)
  sizeBytes: number;
  url: string;
};

// Tablica prilike, uz datoteke iz datoteke_prilike
export type Opportunity = {
  id: string;
  organizator_id: string;
  sifra_vrste: string; // vrste_prilika.sifra_vrste
  sifra_podrucja: string; // podrucja_djelovanja.sifra_podrucja
  naziv: string;
  markdown_opis: string;
  prijave_do: string;
  pocetak_dogadanja: string; // >= prijave_do
  zavrsetak_dogadanja: string | null; // NULL ili >= pocetak_dogadanja
  mjesto: string | null;
  adresa: string | null; // formatirana adresa iz geokodera
  geo_sirina: number | null; // lat; NULL zajedno s geo_duzina, a postoji samo uz adresu
  geo_duzina: number | null; // lng
  status: OpportunityStatus;
  trenutak_izrade: string;
  trenutak_objave: string | null;
  uklonjeno_zbog: string | null; // NULL = nije uklonjeno
  datoteke: OpportunityFile[];
  broj_prijava: number; // nije stupac: izvedeni broj prijava (bez povučenih)
};

// Prilika na stranici "Otvorene prilike" (GET /prilike/otvorene)
export type OpenOpportunity = {
  id: string;
  sifra_vrste: string;
  sifra_podrucja: string;
  naziv: string;
  naziv_organizacije: string;
  prijave_do: string;
  pocetak_dogadanja: string;
  zavrsetak_dogadanja: string | null;
  mjesto: string | null;
  adresa: string | null;
};

// Prilika na stranici "Završene prilike" (GET /prilike/zavrsene)
export type Pobjednik = {
  umjetnik_id: string;
  ime_prezime: string;
};

export type ZavrsenaPrilika = {
  id: string;
  sifra_vrste: string;
  sifra_podrucja: string;
  naziv: string;
  naziv_organizacije: string;
  pocetak_dogadanja: string;
  zavrsetak_dogadanja: string | null;
  mjesto: string | null;
  adresa: string | null;
  pobjednici: Pobjednik[];
};

// GET /prilike/statistike
export type StatistikaPrilike = {
  prilika_id: string;
  naziv: string;
  broj_prijava: number;
  broj_pobjednika: number;
};

export type StatistikaPodrucja = {
  naziv_podrucja: string;
  broj_prijava: number;
};

export type Statistike = {
  po_prilikama: StatistikaPrilike[];
  po_podrucjima: StatistikaPodrucja[];
};

// Tipovi prijava prate db-sql/5_prijave.sql

// ENUM status_prijave
export type StatusPrijave =
  | "predana"
  | "u_pregledu"
  | "potrebna_dopuna"
  | "prihvacena"
  | "odbijena";

export type DatotekaDjelaUPrijavi = {
  id: string;
  mime_tip: string;
  url: string;
};

export type DjeloUPrijavi = {
  id: string;
  naziv: string;
  javno: boolean;
  datoteke: DatotekaDjelaUPrijavi[];
};

export type DatotekaPrijave = {
  id: string;
  naziv_datoteke: string;
  mime_tip: string;
  url: string;
};

export type ZahtjevZaDopunu = {
  poruka: string;
  trenutak_zahtjeva: string;
  trenutak_dopune: string | null; // null dok umjetnik ne pošalje dopunu
};

// GET /prijave/{id}
export type PrijavaDetalji = {
  id: string;
  prilika_id: string;
  naziv_prilike: string;
  status_prilike: OpportunityStatus;
  umjetnik_id: string;
  ime_prezime: string;
  status: StatusPrijave;
  poruka: string | null;
  trenutak_prijave: string;
  oznacena_kao_pobjednik: boolean; // umjetnik uvijek dobiva false
  razlog_odbijanja: string | null;
  djela: DjeloUPrijavi[];
  datoteke: DatotekaPrijave[];
  zahtjevi_za_dopunu: ZahtjevZaDopunu[];
};

// GET /prijave/moje
export type MojaPrijava = {
  id: string;
  prilika_id: string;
  naziv_prilike: string;
  status_prilike: OpportunityStatus;
  prijave_do: string;
  status: StatusPrijave;
  trenutak_prijave: string;
  razlog_odbijanja: string | null;
  poruka_dopune: string | null; // poruka organizatora dok dopuna nije poslana
};

// GET /prijave/prilika/{prilika_id}
export type PrijavaUPopisu = {
  id: string;
  umjetnik_id: string;
  ime_prezime: string;
  trenutak_prijave: string;
  status: StatusPrijave;
  oznacena_kao_pobjednik: boolean;
  razlog_odbijanja: string | null;
};

// GET /prijave/sudjelovanja
export type Sudjelovanje = {
  id: string;
  prilika_id: string;
  naziv_prilike: string;
  naziv_organizacije: string;
  pocetak_dogadanja: string;
  skriveno: boolean;
  istaknuto: boolean;
};

// Stupci prilike koje organizator unosi. id, organizator_id, status i trenutci
// postavlja backend.
export type OpportunityInput = Pick<
  Opportunity,
  | "sifra_vrste"
  | "sifra_podrucja"
  | "naziv"
  | "markdown_opis"
  | "prijave_do"
  | "pocetak_dogadanja"
  | "zavrsetak_dogadanja"
  | "mjesto"
  | "adresa"
  | "geo_sirina"
  | "geo_duzina"
>;

export type ArtArea = {
  sifra_podrucja: string;
  naziv_podrucja: string;
};
export type Artwork = {
  id: string;
  title: string;
  year: number | null;
  technique: string | null;
  dimensions: string | null;
  description: string | null;
  isPublic: boolean;
  files: ArtworkFile[];
  createdAt: string;
};

export type Portfolio = {
  biography: string;       // max 2000, može biti ""
  artDescription: string;  // max 2000, može biti ""
  artworks: Artwork[];
};

export type UploadLimits = {
  maxFilesPerArtwork: number;
  maxFileSizeMb: number;
};

// Podaci djela koje umjetnik unosi
export type ArtworkInput = {
  title: string;
  year: number | null;
  technique: string | null;
  dimensions: string | null;
  description: string | null;
  isPublic: boolean;
};