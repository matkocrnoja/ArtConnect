-- Primjeri prilika za razvoj stranice "Otvorene prilike".
-- Nije dio sheme, pokreće se ručno samo na razvojnoj bazi.
-- Može se pokrenuti više puta: prvo se brišu seed organizatori, a s njima i njihove prilike (ON DELETE CASCADE).
-- Datumi su zadani u odnosu na now(), pa je skriptu dobro ponovno pokrenuti nakon nekoliko dana.
-- 34 prilike se trebaju vidjeti, a 6 s nazivom "[SKRIVENO] ..." ne smije.

BEGIN;

DELETE FROM organizatori WHERE google_subject_id LIKE 'seed-%';

INSERT INTO organizatori (google_subject_id, email, ime_prezime, naziv_organizacije, ovjeren) VALUES
  ('seed-org-1', 'klovicevi@primjer.hr', 'Ana Kovač', 'Galerija Klovićevi dvori', true),
  ('seed-org-2', 'msu@primjer.hr', 'Marko Horvat', 'Muzej suvremene umjetnosti Zagreb', true),
  ('seed-org-3', 'ulus@primjer.hr', 'Ivo Ivić', 'ULUS', false),
  ('seed-org-4', 'udruga@primjer.hr', 'Petra Novak', 'Udruga za promicanje suvremene vizualne umjetnosti, nezavisne kulture i interdisciplinarnih umjetničkih praksi mladih autora iz Hrvatske i regije jugoistočne Europe', true),
  ('seed-org-5', 'kcsplit@primjer.hr', 'Luka Babić', 'Kulturni centar Split', true),
  ('seed-org-6', 'atelijer@primjer.hr', 'Đurđa Šćepanović-Žužić', 'Atelijer Đurđa Šćepanović-Žužić', false);

INSERT INTO prilike (
  organizator_id, sifra_vrste, sifra_podrucja, naziv, markdown_opis,
  prijave_do, pocetak_dogadanja, zavrsetak_dogadanja,
  mjesto, adresa, geo_sirina, geo_duzina,
  status, trenutak_objave, uklonjeno_zbog
) VALUES

-- rok ističe za 3 sata, dugi opis
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Natječaj za mlade slikare 2027.',
 '## O natječaju

Galerija Klovićevi dvori poziva **mlade slikare do 30 godina** da prijave radove za skupnu izložbu.

### Uvjeti

- autor je mlađi od 30 godina
- najviše **3 rada** po autoru
- radovi nisu ranije izlagani u Zagrebu

### Nagrade

| Mjesto | Nagrada |
|--------|---------|
| 1.     | 2000 €  |
| 2.     | 1000 €  |
| 3.     | 500 €   |

Pravilnik: https://www.primjer.hr/natjecaji/2027/mladi-slikari/pravilnik-i-uvjeti-sudjelovanja-konacna-verzija.pdf

> Prijave poslane nakon roka neće se razmatrati.',
 now() + interval '3 hours', now() + interval '14 days', now() + interval '30 days',
 'Galerija Klovićevi dvori', 'Jezuitski trg 4, 10000 Zagreb', 45.8150, 15.9737,
 'otvoreno_za_prijave', now() - interval '20 days', NULL),

-- vrlo kratak naslov, početak događanja točno na rok, bez lokacije
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Plakat', 'Izložba plakata.',
 now() + interval '1 day', now() + interval '1 day', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '1 hour', NULL),

-- vrlo dug naslov i naziv organizacije, adresa bez koordinata
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Umjetnička rezidencija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Međunarodna umjetnička rezidencija za istraživanje odnosa digitalne umjetnosti, umjetne inteligencije i tradicionalnih zanatskih tehnika u ruralnim zajednicama Gorskog kotara i Like',
 '# Rezidencija

Tri mjeseca rada u ruralnoj zajednici, uz mentorstvo i smještaj.

## Što nudimo

1. smještaj i atelijer
2. mjesečnu stipendiju
3. završnu izložbu

## Što tražimo

- portfolio (PDF, do 10 MB)
- motivacijsko pismo
- prijedlog projekta

Više na [stranici udruge](https://www.primjer.hr).',
 now() + interval '2 days', now() + interval '60 days', now() + interval '150 days',
 'Kuća umjetnosti Fužine', 'Fužine', NULL, NULL,
 'otvoreno_za_prijave', now() - interval '5 days', NULL),

-- završava istog dana, samo "Online"
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Festival svjetla', 'Online festival svjetlosnih instalacija.',
 now() + interval '7 days', now() + interval '20 days', now() + interval '20 days 4 hours',
 'Online', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '3 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Radionica stripa za početnike', 'Petodnevna radionica stripa.',
 now() + interval '8 days', now() + interval '10 days', now() + interval '12 days',
 'Kulturni centar Split', 'Ulica kralja Zvonimira 14, 21000 Split', 43.5081, 16.4402,
 'otvoreno_za_prijave', now() - interval '2 days', NULL),

-- dijakritici u nazivu organizacije
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Stipendija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Stipendija Đurđa za kiparice i kipare', 'Godišnja stipendija za kiparstvo.',
 now() + interval '11 days', now() + interval '30 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '10 days', NULL),

-- navodnici u naslovu
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Grupna izložba „Boje grada”', 'Skupna izložba o gradskim prizorima.',
 now() + interval '21 days', now() + interval '35 days', now() + interval '65 days',
 'Galerija Klovićevi dvori', 'Jezuitski trg 4, 10000 Zagreb', 45.8150, 15.9737,
 'otvoreno_za_prijave', now() - interval '15 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Natječaj za fotografiju: Zagreb noću', 'Fotografije Zagreba snimljene noću.',
 now() + interval '14 days', now() + interval '40 days', now() + interval '70 days',
 'Muzej suvremene umjetnosti', 'Avenija Dubrovnik 17, 10000 Zagreb', 45.7779, 15.9813,
 'otvoreno_za_prijave', now() - interval '7 days', NULL),

-- jedna duga riječ bez razmaka
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Ilustracijskinatječajzaslikovnicubezrazmakaunazivukojiprovjeravaprelamanjeteksta', 'Provjera prelamanja dugih riječi.',
 now() + interval '30 days', now() + interval '45 days', NULL,
 'Zagreb', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '6 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Split Photo Festival', 'Festival fotografije na otvorenom.',
 now() + interval '45 days', now() + interval '90 days', now() + interval '97 days',
 'Peristil', 'Peristil, 21000 Split', 43.5083, 16.4400,
 'otvoreno_za_prijave', now() - interval '25 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Uvod u generativnu umjetnost (Processing & p5.js)', 'Radionica kreativnog programiranja.',
 now() + interval '9 days', now() + interval '16 days', now() + interval '16 days 3 hours',
 'Online', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '30 days', NULL),

-- događanje traje skoro godinu dana
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Skulptura u javnom prostoru', 'Izložba skulptura na otvorenom.',
 now() + interval '60 days', now() + interval '120 days', now() + interval '300 days',
 'Park skulptura Jarun', 'Jarun, 10000 Zagreb', 45.7830, 15.9230,
 'otvoreno_za_prijave', now() - interval '40 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Umjetnička rezidencija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Ljetna slikarska rezidencija na Visu', 'Mjesec dana slikanja na otoku.',
 now() + interval '100 days', now() + interval '180 days', now() + interval '210 days',
 'Komiža, otok Vis', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '50 days', NULL),

-- mala slova i sličan naslov kao prva prilika (za pretragu), samo adresa
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'natječaj za mlade slikare', 'Mali natječaj atelijera.',
 now() + interval '5 days', now() + interval '6 days', NULL,
 NULL, 'Ilica 13, 10000 Zagreb', 45.8130, 15.9740,
 'otvoreno_za_prijave', now() - interval '1 day', NULL),

-- rok za više od godinu dana
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Stipendija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Stipendija za dokumentarnu fotografiju', 'Stipendija za dugoročni fotografski projekt.',
 now() + interval '400 days', now() + interval '500 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '60 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Izložba ilustracija za djecu', 'Ilustracije dječjih knjiga.',
 now() + interval '12 days', now() + interval '13 days', now() + interval '43 days',
 'Gradska knjižnica Rijeka', 'Dolac 6, 51000 Rijeka', 45.3271, 14.4422,
 'otvoreno_za_prijave', now() - interval '4 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Natječaj za digitalnu instalaciju u javnom prostoru', 'Digitalna instalacija na glavnom trgu.',
 now() + interval '25 days', now() + interval '50 days', now() + interval '80 days',
 'Trg bana Josipa Jelačića', 'Trg bana Josipa Jelačića, 10000 Zagreb', 45.8131, 15.9772,
 'otvoreno_za_prijave', now() - interval '6 hours', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Radionica modeliranja u glini', 'Jednodnevna radionica.',
 now() + interval '4 days', now() + interval '5 days', now() + interval '5 days 5 hours',
 'Atelijer Klovićevi dvori', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '12 days', NULL),

-- vrlo duga lokacija
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Festival ilustracije i stripa - 10. izdanje', 'Jubilarno izdanje festivala.',
 now() + interval '33 days', now() + interval '60 days', now() + interval '63 days',
 'Hrvatski dom kulture, velika dvorana i predvorje s pripadajućim izložbenim prostorom na prvom katu',
 'Ulica Ivana Gundulića 12, Gornji grad - Medveščak, Grad Zagreb, 10000 Zagreb, Hrvatska', 45.8120, 15.9700,
 'otvoreno_za_prijave', now() - interval '9 days', NULL),

-- inozemstvo
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Umjetnička rezidencija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Fotografska rezidencija u Ljubljani', 'Rezidencija u suradnji s ljubljanskom galerijom.',
 now() + interval '50 days', now() + interval '80 days', now() + interval '110 days',
 'Cukrarna', 'Poljanski nasip 40, 1000 Ljubljana, Slovenija', 46.0500, 14.5180,
 'otvoreno_za_prijave', now() - interval '14 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Wien Digital Art Show', 'Izložba digitalne umjetnosti u Beču.',
 now() + interval '18 days', now() + interval '30 days', now() + interval '37 days',
 'MuseumsQuartier', 'Museumsplatz 1, 1070 Wien, Österreich', 48.2035, 16.3584,
 'otvoreno_za_prijave', now() - interval '2 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Natječaj za spomenik - Split 2027.', 'Idejno rješenje spomenika.',
 now() + interval '70 days', now() + interval '71 days', NULL,
 'Split', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '33 days', NULL),

-- ova i sljedeća prilika imaju isti rok
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Stipendija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Stipendija MSU za mlade digitalne umjetnike', 'Stipendija za digitalnu umjetnost.',
 now() + interval '15 days', now() + interval '45 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '8 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Stipendija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Stipendija za studij slikarstva u inozemstvu', 'Jednogodišnja stipendija.',
 now() + interval '15 days', now() + interval '200 days', now() + interval '565 days',
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '8 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Natječaj: „Svjetlo i sjena” - crno-bijela fotografija (do 5 radova po autoru)', 'Samo crno-bijele fotografije.',
 now() + interval '19 days', now() + interval '40 days', now() + interval '41 days',
 'Studentski centar', 'Savska cesta 25, 10000 Zagreb', 45.8050, 15.9650,
 'otvoreno_za_prijave', now() - interval '11 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Akvarel', 'Radionica akvarela.',
 now() + interval '6 days', now() + interval '7 days', now() + interval '7 days 3 hours',
 'Atelijer Šćepanović', 'Vlaška ulica 70, 10000 Zagreb', NULL, NULL,
 'otvoreno_za_prijave', now() - interval '1 day', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Izložba mladih autora Dalmacije', 'Pregledna izložba mladih autora.',
 now() + interval '27 days', now() + interval '40 days', now() + interval '70 days',
 'Galerija umjetnina Split', 'Ulica kralja Zvonimira 15, 21000 Split', 43.5085, 16.4410,
 'otvoreno_za_prijave', now() - interval '19 days', NULL),

-- otvorena, ali bez trenutka objave
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Festival skulpture u pijesku', 'Skulpture od pijeska na plaži.',
 now() + interval '80 days', now() + interval '200 days', now() + interval '203 days',
 'Plaža Zlatni rat', 'Zlatni rat, 21420 Bol', 43.2560, 16.6340,
 'otvoreno_za_prijave', NULL, NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Natječaj za ilustraciju naslovnice godišnjeg kataloga', 'Naslovnica kataloga galerije.',
 now() + interval '3 days', now() + interval '3 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '2 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 'Fotografiranje mobitelom', 'Radionica mobilne fotografije.',
 now() + interval '10 days', now() + interval '11 days', now() + interval '11 days 2 hours',
 'Muzej suvremene umjetnosti', 'Avenija Dubrovnik 17, 10000 Zagreb', 45.7779, 15.9813,
 'otvoreno_za_prijave', now() - interval '1 day', NULL),

-- naslov od jedne riječi
((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 'Izložba', 'Izložba.',
 now() + interval '40 days', now() + interval '41 days', now() + interval '100 days',
 'Osijek', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '35 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 'Natječaj za video art', 'Kratki video radovi do 10 minuta.',
 now() + interval '13 days', now() + interval '14 days', NULL,
 'Online', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '3 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Umjetnička rezidencija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 'Rezidencija kamenoklesara na Braču', 'Rad u bračkom kamenu.',
 now() + interval '90 days', now() + interval '120 days', now() + interval '180 days',
 'Klesarska škola Pučišća', 'Pučišća, 21412 Pučišća', 43.3480, 16.7330,
 'otvoreno_za_prijave', now() - interval '22 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 'Festival ulične umjetnosti - murali', 'Oslikavanje gradskih zidova.',
 now() + interval '35 days', now() + interval '50 days', now() + interval '57 days',
 'Zagreb', NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '13 days', NULL),

-- skrivene prilike, ne smiju se vidjeti na stranici

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-1'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 '[SKRIVENO] U pripremi', 'Nije objavljena.',
 now() + interval '20 days', now() + interval '30 days', NULL,
 NULL, NULL, NULL, NULL,
 'priprema', NULL, NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-2'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Izložba'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Fotografija'),
 '[SKRIVENO] Prijave zatvorene', 'Rok je prošao.',
 now() - interval '3 days', now() + interval '10 days', NULL,
 NULL, NULL, NULL, NULL,
 'prijave_zatvorene', now() - interval '20 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-3'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Radionica'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Ilustracija'),
 '[SKRIVENO] U procesu odabira', 'Organizator bira.',
 now() - interval '10 days', now() + interval '5 days', NULL,
 NULL, NULL, NULL, NULL,
 'u_procesu_odabira', now() - interval '30 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-5'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Festival'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Skulptura'),
 '[SKRIVENO] Završeno', 'Događanje je prošlo.',
 now() - interval '60 days', now() - interval '40 days', now() - interval '30 days',
 NULL, NULL, NULL, NULL,
 'zavrseno', now() - interval '90 days', NULL),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-4'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Natječaj'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Digitalna umjetnost'),
 '[SKRIVENO] Uklonio moderator', 'Otvorena, ali uklonjena.',
 now() + interval '20 days', now() + interval '30 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '5 days', 'Neprimjeren sadržaj.'),

((SELECT id FROM organizatori WHERE google_subject_id = 'seed-org-6'),
 (SELECT sifra_vrste FROM vrste_prilika WHERE naziv_vrste = 'Stipendija'),
 (SELECT sifra_podrucja FROM podrucja_djelovanja WHERE naziv_podrucja = 'Slikarstvo'),
 '[SKRIVENO] Rok istekao, cron je još nije zatvorio', 'Otvorena, ali rok je prošao.',
 now() - interval '1 hour', now() + interval '10 days', NULL,
 NULL, NULL, NULL, NULL,
 'otvoreno_za_prijave', now() - interval '15 days', NULL);

COMMIT;
