# 4. Arhitektura i oblikovanje


| Arhitekturni pogled | Ključno inženjersko pitanje | Primijenjeni model ili dijagram |
| :--- | :--- | :--- |
| **Strategija rješenja** | Koji stil i temeljne odluke određuju program? | Tablica odluka (odjeljak 4.1) |
| **Struktura podsustava** | Koji su glavni dijelovi i kako komuniciraju? | Dijagram komponenata |
| **Model podataka** | Kako su strukturirani trajni podaci programa? | Relacijski ER dijagram |
| **Struktura koda** | Kako su dodijeljene odgovornosti i ključne klase? | Reprezentativni dijagram razreda |
| **Dinamičko ponašanje** | Kako moduli surađuju pri obradi ključnih transakcija? | sekvencijski dijagram |
| **Stanja sustava** | Kako ključni domenski objekt mijenja svoja stanja? | Dijagram stanja |
| **Fizički razmještaj** | Na kojim se izvršnim čvorovima program izvodi? | Dijagram razmještaja (poglavlje 6) |

---


## 4.1 Ključne arhitekturne odluke

ArtConnect je web-aplikacija klijent-poslužitelj: React klijent poziva REST API (FastAPI), podaci su u PostgreSQL-u, a datoteke djela u S3 bucketu.

| Odluka | Razmatrana alternativa | Projektno specifično obrazloženje i kompromis |
| --- | --- | --- |
| Pohrana datoteka djela u S3 bucketu | Pohrana datoteka u SQL tablici ili u datotečnom sustavu poslužitelja | Fotografije i datoteke djela zauzimaju puno prostora, pa bi u SQL tablici usporavale bazu i sigurnosne kopije, a u datotečnom sustavu bile vezane uz jedan poslužitelj. S3 pohranu odvaja od poslužitelja, a baza čuva samo ključ datoteke i metapodatke djela. Kompromis je ovisnost o vanjskom servisu i potreba za usklađivanjem zapisa u bazi s datotekama u bucketu. |
| Web-klijent odvojen od jednog REST API-ja (FastAPI)| Poslužiteljski generirane stranice; više zasebnih usluga | Sučelje s tri uloge traži puno interakcije u pregledniku, a sva pravila i provjere ovlasti ostaju na jednom mjestu u API-ju. Kompromis je dodatna konfiguracija klijent-API (CORS, kolačići), a kvar jedne instance zaustavlja sve funkcionalnosti. |
| Slojevita organizacija poslužitelja (API, aplikacija, domena, infrastruktura)| Sva logika u funkcijama routera | Poslovna pravila ne ovise o HTTP-u ni SQL-u pa se mogu zasebno provjeriti i ne ponavljaju po rutama, a baza i S3 skriveni su iza sučelja domene. Kompromis je više razreda za jednostavne operacije; trenutačni kod još drži dio pravila i SQL u routerima. |
| PostgreSQL s parametriziranim SQL-om (SQLAlchemy text())|Dokumentna baza; ORM modeli| Podaci su gusto povezani, a pravila (jedna prijava po umjetniku i prilici, samo vlastita djela u prijavi) relacijska shema izražava izravno. Kompromis je što shema nije u kodu aplikacije pa se imena tablica i stupaca usklađuju ručno. |
Prijava isključivo putem Google OAuth 2.0|Vlastita prijava e-adresom i lozinkom|Zadatak traži vanjskog pružatelja identiteta pa sustav ne čuva lozinke; korisnik se identificira Google identifikatorom (sub), a uloge i blokiranje vodi aplikacija. Kompromis je da bez Google računa nema pristupa. |
Sesija kao potpisani JWT u httpOnly kolačiću|Sesije u bazi; token u localStorage| Kolačić nije dostupan JavaScriptu, a poslužitelj pri svakom zahtjevu provjerava postoji li korisnik i je li blokiran. Kompromis je da se pojedinačna sesija ne može opozvati prije isteka, osim blokiranjem računa. |
Zasebne tablice za umjetnike, organizatore i administratore|Jedna tablica korisnika s oznakom uloge| Isti Google račun može biti i umjetnik i organizator, a administratori se unose ručno. Kompromis je ponavljanje zajedničkih stupaca i izbor tablice prema ulozi u kodu. |


## 4.2 Gradivni blokovi i UML dijagram komponenata

Sustav ArtConnect čine web-klijent u Reactu, jedna poslužiteljska aplikacija u FastAPI-ju i PostgreSQL baza. Klijent s poslužiteljem komunicira samo putem REST API-ja, a pravokutnici unutar poslužiteljske aplikacije prikazuju module jedne aplikacije, a ne zasebno postavljene usluge. Isprekidano su prikazani dijelovi koji su planirani, ali još nisu implementirani. Strelice prema bazi i S3-u idu od modula koji izvršavaju upite ili pozive, a vezu s bazom i S3-om te postavke dobivaju iz zajedničkog koda u mapi `jezgra`. Zbog preglednosti nisu crtane sve veze: `profili`, `portfolio`, `prilike` i `datoteke` provjeru uloge obavljaju preko modula za prijavu i sesiju (`auth`).

![Dijagram komponenata sustava ArtConnect](./diagrams/4-1-artconnect-system-CMP.svg)

**Slika 4.1. Dijagram komponenata sustava ArtConnect**

**PlantUML izvor:** [izvor](./puml/4-1-artconnect-system-CMP.puml)  
**Kod:** [`vite-frontend/src`](../vite-frontend/src) (klijent), [`artconnect-api/app`](../artconnect-api/app) (poslužitelj), [`db-sql`](../db-sql) (shema baze)

| Komponenta | Odgovornost | Razlog za ovu granicu |
| --- | --- | --- |
| Web-klijent | Prikazuje sadržaj prema ulozi korisnika, prikuplja unos, poziva REST API i geokodira adresu prilike. | Prikaz je odvojen od pravila i pohrane, pa se sve provjere ovlasti izvode na poslužitelju. |
| Modul za prijavu i sesiju (`auth`) | Registracija i prijava preko Googlea, izdavanje i provjera JWT-a u httpOnly kolačiću, odjava, utvrđivanje uloge i blokiranosti. | Sva ostala područja ovise o istoj provjeri uloge, pa je ona na jednom mjestu. |
| Modul za profile | Dohvat i uređivanje profila umjetnika i organizatora te pravila nad podacima profila. | Profil se mijenja neovisno o portfoliju i prilikama. |
| Modul za portfolio | Dohvat portfolija te stvaranje, uređivanje i brisanje djela s datotekama. | Pravila o djelima i njihovoj vidljivosti jedno su područje odgovornosti. |
| Modul za prilike | Stvaranje, uređivanje, objava i brisanje prilika, početak odabira te popis otvorenih prilika i vrsta prilika. | Životni ciklus prilike zasebna je cjelina koju vodi organizator. |
| Modul za datoteke | Učitavanje datoteka, ograničenja iz postavki sustava i kontrolirani dohvat datoteka djela i materijala prilike. | Portfolio i prilike dijele isto pravilo pristupa datotekama. |
| Modul za šifrarnike | Popis područja umjetnosti. | Šifrarnik je zajednički podatak koji se koristi pri registraciji i uređivanju profila, a ne pripada nijednom od tih modula. |
| Zatvaranje prijava po isteku roka (`zatvori_prijave`) | Po rasporedu (cron) postavlja prilikama kojima je istekao rok status „Prijave zatvorene”. | Zatvaranje ovisi o vremenu, a ne o zahtjevu korisnika, pa je to Vremenski okidač izvan API-ja. |
| PostgreSQL | Trajna pohrana podataka (vidi 4.3.1). | Podaci su gusto povezani, a baza sama čuva ključeve i ograničenja. |
| Prijave, obavijesti i administracija (planirano) | Prijava umjetnika na priliku s praćenjem stanja, obavijesti unutar aplikacije, upravljanje korisnicima i šifrarnicima te izvještaji, uz upis događanja u Google Calendar. | Tablice za prijave već postoje u bazi (4.3.1), a kod se dodaje kao zasebni moduli. |

Vanjske usluge nalaze se izvan granice sustava. Google prijavu poziva poslužitelj, a S3 poslužitelj koristi za datoteke djela i materijale prilika. OpenStreetMap izravno poziva preglednik: Nominatim za pretvaranje adrese u koordinate, koje se spremaju uz priliku, a pločice za prikaz karte. Google Calendar još nije povezan. Gdje se komponente stvarno izvode prikazuje dijagram razmještaja (poglavlje 6).

## 4.3 Model podataka i oblikovanje razreda

### 4.3.1 ER dijagram i model podataka

Model podataka prikazuje sve trajne podatke platforme, od korisnika i portfolija do prilika, prijava i obavijesti.

![ER dijagram](./diagrams/4-2-artconnect-data-ERD.svg)
**PlantUML izvor:** [izvor](./puml/4-2-artconnect-data-ERD.puml)

**Implementacija:** Poslužitelj pristupa PostgreSQL-u SQL upitima preko SQLAlchemyja ([jezgra/baza.py](../artconnect-api/app/jezgra/baza.py), [portfolio/rute.py](../artconnect-api/app/portfolio/rute.py), [auth/rute.py](../artconnect-api/app/auth/rute.py)). Shemu ne stvara kod aplikacije (nema ORM modela ni migracija), nego se ona stvara SQL skriptama u mapi [db-sql](../db-sql) koje se izvode redom: [postavke](../db-sql/0_postavke.sql), [enumeracije](../db-sql/1_enumeracije.sql), [glavne tablice](../db-sql/2_glavne_tablice.sql), [djela](../db-sql/3_djela.sql), [prilike](../db-sql/4_prilike.sql) i [prijave](../db-sql/5_prijave.sql), a probni podaci su u [seed/prilike_primjeri.sql](../db-sql/seed/prilike_primjeri.sql). Izvor modela je ER dijagram.

| Skupina | Entiteti | Što pohranjuju |
| --- | --- | --- |
| Korisnici | `Umjetnik`, `Organizator`, `Administrator`, `Blokirani umjetnik` | Računi po ulozi s Google identifikatorom i statusom računa; organizator ima naziv organizacije i oznaku ovjere; blokiranje je veza organizator-umjetnik. |
| Portfolio | `Portfolio`, `Djelo`, `Datoteka djela`, `Područje umjetnika` | Biografija i opis, djela s vidljivošću te metapodaci datoteka. Sama datoteka je u S3 bucketu. |
| Prilike | `Prilika`, `Materijal prilike`, `Poziv`, `Lista želja` | Prilika s rokom, terminom, mjestom i statusom, njezini materijali te pozivi i spremljene prilike. |
| Prijave | `Prijava`, `Djelo u prijavi`, `Materijal prijave`, `Zahtjev za dopunu` | Prijava umjetnika na priliku s odabranim djelima, privicima i zahtjevima za dopunu. |
| Obavijesti | `Obavijest`, `Postavka obavijesti` | Obavijesti po primatelju i uključenost pojedinih vrsta. |
| Šifrarnici i postavke | `Područje djelovanja`, `Vrsta prilike`, `Postavka sustava` | Područja i vrste prilika te postavke koje mijenja administrator (ograničenja datoteka, trajanje sesije). |

**Važne odluke modela:** Identifikatori su UUID-ovi, a statusi enumeracije. Umjetnik, organizator i administrator zasebni su entiteti jer isti Google račun može imati više uloga. Šifrarnici se isključuju zastavicom `aktivno`, a djela i prilike „mekim brisanjem” (`uklonjeno_u` i razlog), jer ih stare prijave i obavijesti i dalje referenciraju. Umjetnik se na priliku može prijaviti najviše jednom, a djela u prijavi vezana su entitetom `Djelo u prijavi` koji pamti autora, kako se ne bi prijavila tuđa djela. Datoteke djela leže u S3 bucketu, a baza čuva samo metapodatke. Pravila tipa „barem jedan” (npr. djelo ima barem jednu datoteku) provjerava aplikacija, a ne baza.

**Razlike između modela i trenutačne implementacije:** Na grani `master` kod koristi tablice `umjetnici`, `organizatori`, `administratori`, `djela`, `datoteke_djela`, `podrucja_djelovanja`, `umjetnici_podrucja` i `postavke_sustava`, a tablice `vrste_prilika`, `prilike` i `datoteke_prilike` čita i mijenja modul za prilike. Tablice `prijave` i `prijave_djela` kod samo čita pri provjeri uklanjanja djela. Ostali entiteti (npr. obavijesti, pozivi, lista želja) planirani su modelom, ali ih kod još ne koristi.


### 4.3.2 Reprezentativni UML dijagram razreda


**Odabrano područje**: upravljanje djelima u portfoliju umjetnika (stvaranje, uređivanje i uklanjanje djela s datotekama). Ono povezuje bazu, S3 i poslovna pravila pa dobro pokazuje podjelu odgovornosti po slojevima.


![ER dijagram](./diagrams/4-3-artconnect-dijagram-razreda.svg)

**Slika 4.3. Dijagram razreda za upravljanje djelima portfolija**
  
**PlantUML izvor:** [izvor](./puml/4-3-artconnect-dijagram-razreda.puml)   
**Kod:** [portfolio](../artconnect-api/app/portfolio/rute.py), [media](../artconnect-api/app/datoteke/rute.py), [s3](../artconnect-api/app/jezgra/s3.py)

Poslužitelj je podijeljen u četiri sloja, a ovisnosti idu prema domeni.

| Sloj | Sadržaj | Pravilo |
| --- | --- | --- |
| Prezentacijski | `PortfolioRouter`, DTO-ovi `DjeloUnos`, `DjeloOdgovor` i `DatotekaOdgovor` | Prima zahtjev i vraća odgovor; provjerava ulogu (`require_role`); ne sadrži poslovna pravila. |
| Aplikacijski | `PortfolioServis` | Koordinira slučaj uporabe: dohvaća ograničenja, poziva domenu, vodi transakciju i usklađuje bazu sa S3. |
| Domenski | `Djelo`, `DatotekaDjela`, `OgranicenjaDatoteka`, `Umjetnik`, `Prilika` i enumeracija `StatusPrilike` te sučelja `DjeloRepozitorij`, `PostavkeRepozitorij`, `DatotecnaPohrana` | Pravila o djelu i datotekama te sučelja koja domena traži od pohrane; ne zna za HTTP, SQL ni S3. |
| Infrastruktura | `SqlDjeloRepozitorij`, `SqlPostavkeRepozitorij`, `S3DatotecnaPohrana` | Implementira sučelja domene upitima prema PostgreSQL-u i pozivima prema S3. |

`Djelo` samo čuva svoja pravila: naziv je obavezan, godina nije u budućnosti, novo djelo je zadano privatno, a uklanjanje mora imati razlog, ne može se samo obrist redak. `OgranicenjaDatoteka` nosi dopuštene vrste i najveću veličinu i broj datoteka iz postavki sustava te ih provjerava pri svakom prijenosu. `PortfolioServis` pri spremanju upisuje u bazu, prenosi datoteke na S3 i tek tada potvrđuje transakciju; pri grešci poništava bazu i briše već prenesene objekte, a objekte uklonjenih datoteka briše tek nakon uspješne potvrde. Brisanje djela odbija se dok je djelo u aktivnoj prijavi, a inače se djelo samo označi uklonjenim. Sučelja repozitorija i pohrane omogućuju zamjenu baze i S3 lažnim implementacijama u ispitivanjima. `Djelo.izradi` je statička tvornička metoda (na dijagramu podcrtana): poziva se na samom razredu jer objekt još ne postoji, a vraća novo djelo uz provjeru pravila. `Umjetnik` i `Prilika` prikazani su samo ključnim atributima, a vlasništvo nad djelom označeno je vezom „vlasnik”. Dijagram namjerno izostavlja stupce baze (njih objašnjava ER dijagram), vanjske sustave (PostgreSQL i S3), dohvat cijelog portfolija i ostale module.

**Stanje implementacije:** U trenutačnom kodu ta podjela još nije potpuno provedena: usmjernik u `portfolio/rute.py` izravno izvršava SQL i sadrži pravila, a pristup S3 je u `jezgra/s3.py`. Dijagram prikazuje ciljno oblikovanje prema kojem se pravila izdvajaju u domenske razrede, a SQL i S3 u infrastrukturu. Odgovor API-ja za djelo za sada je običan rječnik koji gradi funkcija `u_artwork`, a ne zaseban razred; `DjeloOdgovor` i `DatotekaOdgovor` na dijagramu zato opisuju oblik tog odgovora, dok je `DjeloUnos` stvarna Pydantic klasa. Pri završnom pregledu dijagram treba uskladiti s kodom.



## 4.4 Ponašanje tijekom izvođenja


Odabrani su stvaranje prilike s privitcima (UC-09) i životni ciklus prilike. Oba su implementirana u glavnoj grani, osim prijelaza koji su izričito označeni kao planirani.

### 4.4.1 Reprezentativni UML sekvencijski dijagram

**Scenarij:** Stvaranje prilike s privitcima (UC-09, tok A).

![Sekvencijski dijagram stvaranja prilike s privitcima](./diagrams/4-4-artconnect-stvaranje-prilike-SD.svg)

**Slika 4.4. Sekvencijski dijagram stvaranja prilike s privitcima**

**PlantUML izvor:** [izvor](./puml/4-4-artconnect-stvaranje-prilike-SD.puml)  
**Kod:** [PrilikaForma.tsx](../vite-frontend/src/Komponente/Prilike/PrilikaForma.tsx), [geocode.ts](../vite-frontend/src/maps/geocode.ts), [prilike/rute.py](../artconnect-api/app/prilike/rute.py), [prilike/pomocne.py](../artconnect-api/app/prilike/pomocne.py)

Organizator ispunjava obrazac, a preglednik adresu prije slanja geokodira preko Nominatima. Zahtjev `POST /prilike/create` nosi podatke i privitke, a poslužitelj provjerava sesiju i ulogu, ograničenja privitaka (preko modula za datoteke), šifre i sam unos. Zatim upisuje priliku sa statusom „Priprema”, a za svaki privitak redak u bazu i objekt na S3. Transakcija se potvrđuje tek na kraju. Provjere u klijentu služe samo za brzu povratnu informaciju, a mjerodavne su one na poslužitelju. Alternativni tokovi su sljedeći.

| Situacija | Gdje se otkriva | Ishod |
| --- | --- | --- |
| Adresa nije prepoznata ili Nominatim nije dostupan | Web-klijent | Poruka uz polje adrese, zahtjev se ne šalje. |
| Nema sesije, sesija je istekla ili je račun blokiran | Poslužitelj (modul `auth`) | 401. |
| Prijavljeni korisnik nije organizator | Poslužitelj (`require_role`) | 403. |
| Prazan naziv ili opis, rok u prošlosti, događanje prije roka, nevaljane koordinate ili šifra | Poslužitelj (`provjeri_unos`) | 422 s porukom za korisnika. |
| Previše privitaka, nedopuštena vrsta ili prevelika datoteka | Poslužitelj (`provjeri_privitke`) | 400, 415 odnosno 413 s porukom. |
| S3 nije podešen, a poslani su privitci | Poslužitelj (`get_s3`) | 503; transakcija nije potvrđena pa se prilika ne sprema. |
| Upis u bazu ili prijenos na S3 ne uspije | Poslužitelj (`spremi_i_commitaj`) | Baza se poništava, već preneseni objekti brišu se s S3, a klijent prima grešku i prikazuje poruku da spremanje nije uspjelo. |

Baza i S3 ne mogu se potvrditi zajedno, pa poslužitelj pri neuspjehu sam čisti S3. Ako i to brisanje ne uspije, na S3 ostaju objekti koje nijedan redak ne referencira. Objava prilike zasebna je radnja (`POST /prilike/objavi/{id}`) i nije dio dijagrama.

### 4.4.2 Reprezentativni UML dijagram stanja

**Vlasnik stanja i razlog odabira:** Prilika. Stanje se pamti u stupcu `prilike.status` (enumeracija `status_prilike`, vidi 4.3.1) i određuje vidi li je javnost, smije li se uređivati i primaju li se prijave.

![Dijagram stanja prilike](./diagrams/4-5-artconnect-prilika-SM.svg)

**Slika 4.5. Dijagram stanja prilike**

**PlantUML izvor:** [izvor](./puml/4-5-artconnect-prilika-SM.puml)  
**Kod:** [prilike/rute.py](../artconnect-api/app/prilike/rute.py), [zatvori_prijave.py](../artconnect-api/app/prilike/zatvori_prijave.py), [1_enumeracije.sql](../db-sql/1_enumeracije.sql)

Nova prilika je u stanju „Priprema” i vidi je samo organizator. Objavom, uz rok u budućnosti, prelazi u „Otvoreno za prijave” i prikazuje se na stranici Otvorene prilike; objavljenoj prilici rok se smije samo produžiti. Po isteku roka prelazi u „Prijave zatvorene”, a taj prijelaz jedini pokreće Vremenski okidač (cron), pa popis otvorenih prilika dodatno traži da rok bude u budućnosti. Odabir se može započeti samo uz barem jednu prijavu i nakon njega nema povratka, a uređivanje se odbija (409). Prilika se može obrisati u svakom stanju dok nema prijava.

Isprekidani prijelazi planirani su obrascima uporabe, ali još nisu implementirani: završetak odabira (UC-10) ovisi o prijavama (#32 i #33), a prisilno zatvaranje i ponovno otvaranje (UC-09, tok B) u kodu ne postoji. Uklanjanje prilike od strane moderatora nije stanje jer se bilježi stupcem `uklonjeno_zbog`.


## 4.5 Zapisi arhitekturnih odluka

Tablica u odjeljku 4.1 navodi odluke i kompromise ukratko. Ovdje su zapisane tri odluke čije obrazloženje treba sačuvati i nakon promjene implementacije: usklađivanje baze i S3 pri stvaranju prilike, zatvaranje prijava izvan API-ja i geokodiranje u pregledniku.

| ID | Odluka | Status |
| --- | --- | --- |
| ADR-01 | Upis u bazu i prijenos na S3 u jednoj transakciji s kompenzacijom | Prihvaćeno |
| ADR-02 | Zatvaranje prijava po isteku roka kao zasebna naredba koju pokreće cron | Prihvaćeno |
| ADR-03 | Geokodiranje adrese u pregledniku, a koordinate se spremaju uz priliku | Prihvaćeno |

### ADR-01: Upis u bazu i prijenos na S3 u jednoj transakciji s kompenzacijom

| Polje | Zapis odluke |
| --- | --- |
| Kontekst i cilj | Prilika s privitcima mora završiti u dvije pohrane, PostgreSQL-u i S3-u, koje se ne mogu potvrditi zajedno. Ključ objekta na S3 sadrži identifikator retka datoteke (`prilike/{organizator}/{prilika}/{datoteka}`), pa redak mora postojati prije prijenosa. |
| Kriteriji odluke | Korisnik ne smije vidjeti priliku bez privitaka ni privitak bez datoteke; na S3 treba ostajati što manje objekata bez retka u bazi; rješenje ne smije tražiti dodatnu infrastrukturu (red poruka, pozadinski proces). |
| Razmatrane alternative | **Prvo S3, pa baza:** ključ bi se morao odrediti prije retka, a pri neuspjehu upisa na S3 bi ostali objekti. **Privitci naknadno u pozadini:** prilika bi neko vrijeme postojala bez privitaka i trebao bi pozadinski proces. **Transakcija s kompenzacijom:** odabrano. |
| Odluka i obrazloženje | Prilika i retci privitaka upisuju se u otvorenu transakciju, zatim se objekti prenose na S3, a transakcija se potvrđuje tek na kraju. Pri neuspjehu baza se poništava, a već preneseni objekti brišu (funkcija `spremi_i_commitaj`, vidi 4.4.1). Tim se odriče jednostavnosti jednog zahtjeva bez čišćenja: transakcija je otvorena dok traje prijenos, a ako i brisanje s S3 ne uspije, ostaju objekti bez retka u bazi (vidi 4.7). |
| Status | Prihvaćeno. |

### ADR-02: Zatvaranje prijava po isteku roka kao zasebna naredba koju pokreće cron

| Polje | Zapis odluke |
| --- | --- |
| Kontekst i cilj | Prilika mora prestati primati prijave kad istekne rok, bez ičije radnje u aplikaciji (vidi 4.4.2). |
| Kriteriji odluke | Promjena se mora dogoditi i kad nitko ne koristi aplikaciju; ne smije ovisiti o broju instanci ni o ponovnom pokretanju API-ja; ne smije se preklapati s organizatorovim izmjenama iste prilike. |
| Razmatrane alternative | **Planer unutar API procesa:** vezan je uz život procesa i ponavlja se u svakoj instanci. **Samo usporedba roka pri čitanju:** status u bazi ostaje netočan, pa bi svaka provjera (uređivanje, početak odabira) morala ponavljati usporedbu. **Zasebna naredba koju pokreće cron:** odabrano. |
| Odluka i obrazloženje | Naredba `python -m app.prilike.zatvori_prijave` izvodi jedan `UPDATE … WHERE status = 'otvoreno_za_prijave' AND prijave_do <= now() RETURNING …` u jednoj transakciji, pa upit istodobno bira i zaključava retke i nema razmaka u kojem bi organizator mogao promijeniti priliku. Posljedica je da raspored (crontab) nije dio repozitorija, a između isteka roka i sljedećeg pokretanja status je zastario; zato popis otvorenih prilika dodatno traži da je rok u budućnosti. |
| Status | Prihvaćeno. |

### ADR-03: Geokodiranje adrese u pregledniku, a koordinate se spremaju uz priliku

| Polje | Zapis odluke |
| --- | --- |
| Kontekst i cilj | Karta prikazuje prilike, pa adresu treba pretvoriti u koordinate. Nominatim je besplatan i bez API ključa, ali traži najviše jedan upit u sekundi, prepoznatljivu aplikaciju i ponovnu uporabu rezultata. |
| Kriteriji odluke | Bez ključa i troška; poštivanje pravila Nominatima; prikaz karte ne smije geokodirati pri svakom otvaranju. |
| Razmatrane alternative | **Geokodiranje na poslužitelju pri spremanju:** svi upiti dolazili bi s jedne adrese i dijelili bi ograničenje od jednog upita u sekundi, pa bi poslužitelju trebali red i predmemorija. **Geokodiranje pri prikazu karte:** mnogo upita i sporiji prikaz. **Geokodiranje u pregledniku pri unosu adrese:** odabrano. |
| Odluka i obrazloženje | Preglednik pri unosu adrese upućuje upite Nominatimu s razmakom od 1,1 s i pamti rezultate, a formatirana adresa i koordinate spremaju se uz priliku (`geo_sirina`, `geo_duzina`). Prikaz karte zato ne treba geokoder. Cijena je što poslužitelj provjerava samo raspon koordinata (i u modelu i u bazi), ne i da odgovaraju adresi, a spremanje adrese ovisi o dostupnosti Nominatima. |
| Status | Prihvaćeno. |

## 4.6 Zajednička pravila oblikovanja (engl. Cross-cutting concerns)

Tablica navodi pravila koja se primjenjuju u više dijelova poslužitelja i mjesto u kodu gdje se provode.

| Aspekt | Mehanizam | Pravilo | Mjesto primjene |
| --- | --- | --- | --- |
| Sigurnost | Provjera sesije i uloge na poslužitelju | Svaki zaštićeni zahtjev provjerava kolačić sesije, istek, postojanje i blokiranost korisnika (401), a zatim ulogu (403). Skrivanje elemenata u sučelju nije zaštita. | `get_current_user` i `require_role` u [`auth/ovisnosti.py`](../artconnect-api/app/auth/ovisnosti.py), uključeni u rute kao FastAPI ovisnosti. |
| Sigurnost | Vlasništvo nad resursima | Umjetnik mijenja samo vlastita djela, a organizator samo vlastite prilike; datoteke djela dostupne su vlasniku ili javno ako djelo nije uklonjeno. | `vlastita_prilika` u [`prilike/pomocne.py`](../artconnect-api/app/prilike/pomocne.py), [`datoteke/pristup.py`](../artconnect-api/app/datoteke/pristup.py), upiti s `umjetnik_id` u [`portfolio/rute.py`](../artconnect-api/app/portfolio/rute.py). |
| Sigurnost | Potpisani tokeni sa svrhom | Token sesije i token registracije potpisani su tajnim ključem (najmanje 32 znaka) i nose polje „svrha”, pa se jedan ne može upotrijebiti umjesto drugog. Kolačić je httpOnly. | [`auth/sesija.py`](../artconnect-api/app/auth/sesija.py), [`jezgra/postavke.py`](../artconnect-api/app/jezgra/postavke.py). |
| Validacija podataka | Provjera na više razina | Unos se provjerava u pregledniku radi brze povratne informacije, na poslužitelju u modelima (npr. raspon koordinata) i u funkcijama `provjeri_unos` i `provjeri_privitke`, a baza zadnja brani ograničenjima `CHECK` i stranim ključevima. | [`prilike/modeli.py`](../artconnect-api/app/prilike/modeli.py), [`prilike/pomocne.py`](../artconnect-api/app/prilike/pomocne.py), [`db-sql`](../db-sql). |
| Obrada pogrešaka | Strojno čitljive oznake | Poslužitelj vraća `HTTPException` s odgovarajućim statusom i kratkom oznakom (`nije_prijavljen`, `sesija_istekla`, `racun_blokiran`, `zabranjen_pristup`), a klijent ih prevodi u poruke za korisnika. | [`auth/ovisnosti.py`](../artconnect-api/app/auth/ovisnosti.py), [`vite-frontend/src/api/poruke.ts`](../vite-frontend/src/api/poruke.ts). |
| Konfiguracija | Postavke iz okoline i iz baze | Tajne i adrese čitaju se iz `.env`, a S3 je neobavezan (rute za datoteke tada vraćaju 503). Trajanje sesije i ograničenja datoteka čitaju se iz tablice `postavke_sustava`, pa ih administrator može mijenjati bez izmjene koda. | [`jezgra/postavke.py`](../artconnect-api/app/jezgra/postavke.py), `trajanje_sesije_s`, `dohvati_postavke_media`. |
| Upravljanje ovisnostima | Injektiranje ovisnosti (FastAPI `Depends`) | Rute ne otvaraju same vezu s bazom ni ne čitaju sesiju, nego ih primaju izvana (`get_db`, `get_current_user`, `vlastita_prilika`, `dohvati_postavke_media`). | Parametri funkcija u svim `rute.py`. |
| Konzistentnost podataka | Transakcija s kompenzacijom | Upis u bazu i prijenos na S3 potvrđuju se zajedno, a pri neuspjehu se poništavaju i brišu preneseni objekti (ADR-01). | `spremi_i_commitaj` u [`prilike/pomocne.py`](../artconnect-api/app/prilike/pomocne.py). |

## 4.7 Arhitekturni rizici i tehnički dug

**Tehnički rizici i dug**

| Rizik ili kompromis | Posljedica | Odgovor na rizik |
| --- | --- | --- |
| Aplikacija se izvodi na jednom poslužitelju. | Kvar poslužitelja zaustavlja sve funkcionalnosti odjednom. | Rizik je prihvaćen za opseg projekta kolegija; pričuvni sustav ni automatsko prebacivanje nisu uvedeni. |
| Ovisnost o vanjskim uslugama (Google, S3, Nominatim). | Bez Googlea nema prijave. Bez S3 rute za datoteke vraćaju 503, a ostatak aplikacije radi. Bez Nominatima ne može se spremiti prilika s adresom. | Google prijava je zahtjev sustava. S3 je u konfiguraciji neobavezan, a adresa prilike nije obavezna. |
| Ako pri poništenju (ADR-01) ne uspije ni brisanje prenesenih objekata s S3, objekti ostaju bez retka u bazi. | Neiskorišteni objekti zauzimaju prostor i ne vide se u aplikaciji. | Čišćenje objekata koje baza ne referencira nije napravljeno. |
| Vremenski okidač ovisi o rasporedu izvan repozitorija (ADR-02). | Ako cron ne radi, prilike ostaju u stanju „Otvoreno za prijave” i nakon isteka roka. | Popis otvorenih prilika dodatno traži da je rok u budućnosti, a pri implementaciji prijava i one moraju provjeravati rok. |
| Sesija se ne može opozvati prije isteka, osim blokiranjem računa. | Ukradeni kolačić vrijedi do isteka sesije. | Poslužitelj pri svakom zahtjevu provjerava postoji li korisnik i je li blokiran, a trajanje sesije administrator određuje u postavkama sustava. |
| Shema baze nije u kodu aplikacije, nema alata za migracije, a SQL se piše ručno. | Pri promjeni sheme imena tablica i stupaca usklađuju se ručno, pa kod i baza mogu odstupati. | Shema se postavlja redom skripti u `db-sql`. |
| Popisi prilika nemaju straničenje. | Uz veliki broj prilika dohvat može usporiti klijent. | Straničenje nije implementirano. |
| Automatskim testovima pokriveni su samo prijava i registracija (unit i E2E) te početna stranica. | Promjene u prilikama i portfoliju mogu pokvariti ponašanje bez upozorenja. | Testovi za prilike i portfolio nisu još napisani. |
| Poslužitelj ne provjerava odgovaraju li koordinate adresi (ADR-03). | Klijent koji zaobiđe sučelje može spremiti proizvoljne koordinate unutar dopuštenog raspona. | Raspon se provjerava u modelu i u bazi; koordinate služe samo za prikaz na karti. |

**Poslovni ili domenski rizici**

| Rizik | Posljedica | Odgovor na rizik |
| --- | --- | --- |
| Korisnici objavljuju vlastiti sadržaj (djela, prilike), pa može biti neprikladan ili lažan. | Neprikladan ili lažan sadržaj ostaje javno vidljiv. | Djela i prilike mogu se ukloniti uz razlog (`uklonjeno_zbog`) i tada se više ne prikazuju. Sučelje administratora za uklanjanje još ne postoji (planirano). |
