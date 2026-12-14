<!--
PREDLOŽAK — README završnog projekta na kolegiju Programsko inženjerstvo FER-a.
Kopirajte ovu datoteku u README.md u repozitoriju svojeg projekta. Zamijenite
svaku uputu u uglatim zagradama činjenicama o svojem projektu, uklonite sve
komentare s uputama i ogledne <details> blokove te prije predaje izbrišite ovu
napomenu. Nemojte kopirati nastavni primjer kao rezultat svojeg projekta.
-->

# ArtConnect

ArtConnect je web platforma namijenjena mladim umjetnicima koja im omogućuje predstavljanje vlastitog rada, pronalaženje umjetničkih natječaja i prilika za izlaganje te
povezivanje s galerijama, kulturnim institucijama i organizatorima događanja.

**Projekt na kolegiju:** Ovu je aplikaciju razvio studentski tim u sklopu kolegija [Programsko inženjerstvo](https://www.fer.unizg.hr/predmet/proinz) na Fakultetu elektrotehnike i računarstva Sveučilišta u Zagrebu (FER).

## Opis aplikacije

Cilj platforme je mladim umjetnicima olakšati ulazak u profesionalni svijet umjetnosti i omogućiti im da na jednom mjestu upravljaju svojim portfolijom i prijavama na različite umjetničke prilike. Za korištenje platforme potrebno je registrirati se kao umjetnik ili organizator. Umjetnici na platformi mogu izraditi vlastiti digitalni portfolio, a organizatori mogu objavljivati natječaje, izložbe, radionice i druge umjetničke prilike na koje se umjetnici mogu prijavljivati.

**Ključne funkcionalnosti**

- Registracija i prijava u aplikaciju
- Funkcionalnost izrade portfolija kao umjetnik
- Funkcionalnost kreiranja prilika (natječaja, izložba, radionica...) kao organizator
- Funkcionalnost prijave umjetnika na objavljene prilike kao i organizatorova mogućnost pregleda istih
- Integracije s vanjskim servisima (OAuth2, Google Calendar)
- Mogućnost uvida u statistiku objavljenih prilika (organizatori)
- Sposobnost prijave u sustav kao administrator

Za potpuni opseg, zahtjeve, oblikovanje i dokaze ispitivanja pogledajte [docs](/docs/Home.md).

<a id="deployment"></a>
## Postavljanje (engl. deployment)

<!-- UPUTA: Ovaj odjeljak opisuje već postavljenu aplikaciju koju se  može otvoriti i isprobati bez lokalnog pokretanja izvornog koda.
Za Iteraciju 1 i Završni pregled navedite konkretne podatke. Provjerite vodi li URL na javno dostupnu pokrenutu aplikaciju i radi li navedeni tijek uporabe. Nikada ne objavljujte lozinke ni pristupne tokene. -->

**Javno dostupna aplikacija:** 16-171-251-208.nip.io

**Isprobajte:** Registrirajte se kao umjetnik te nakon automatske prijave probajte objaviti nešto u svoj portfolio. Ukoliko nešto krivo upišete prilikom registracije, uvijek možete promijeniti to u postavkama.

**Demonstracija:** [Objasnite kako dobiti potreban ograničeni pristup ako je prijava obavezna; u suprotnom napišite „Korisnički račun nije potreban.” Ovdje ne objavljujte lozinke ni pristupne tokene.] (TODO)

**Ograničenja:** Nema.

(**Trenutno nema vodiča zbog sigurnosnih razloga, pogledajte sekciju Brzi početak / instalacija**)
[Vodič za postavljanje i pokretanje](docs/6-Postavljanje-instalacija-i-konfiguracija.md) opisuje smještaj aplikacije (engl. hosting) koji tim stvarno koristi. Tim može koristiti Render ili drugu platformu koju ste dogovorili s asistentom/demonstratorom. 

<a id="quick-start"></a>
## Brzi početak / instalacija

<!-- Obavezno od Demo 1 nadalje. Zamijenite mjesta za unos naredbama koje je drugi član tima uspješno provjerio nakon čistog kloniranja repozitorija. Detaljne upute za administraciju držite u projektnoj dokumentaciji u direktoriju docs/. -->

**Preduvjeti:**
- Računalo na kojem se **lokalno** pokreće frontend & backend mora biti spojeno SSH tunelom do krajnjeg poslužitelja (_ssh artconnect_); Kontaktirati voditelja kako biste dobili račun za SSH pristup
- Najnovija verzija repozitorija je povučena
```bash
git clone https://github.com/matkocrnoja/ArtConnect.git
# ili ako već postoji
cd <direktorij-repozitorija>
git checkout master
git pull
```

### Pokretanje SSH tunela (Terminal #1)
```bash
ssh artconnect
# Sustav će prikazati nešto ovakvo
# (to znači da smo povezani tunelom)
...
Last login: <DATE> from <IP>
imeprezime@ip-adresa:~$ 
...
# Na završetku napisati
imeprezime@ip-adresa:~$ logout
```

### Pokretanje frontenda (Terminal #2)

```bash
cd vite-frontend
npm install
npm run dev
```

**Adresa:** localhost:5173

### Pokretanje backenda (Terminal #3)
Pretpostavlja se da je prvo ikad pokretanje odrađeno i da postoji popunjen .env

Powershell:
```bash
> cd .\artconnect-api\
> # Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
# Naredbu iznad izvršiti samo ako se sljedeća (Activate.ps1) ne aktivira
> .\.venv\Scripts\Activate.ps1
> pip install -r requirements.txt
> uvicorn app.main:app --reload    
```

**Adresa:** localhost:8000

**Konfiguracija:** 
Za frontend: nije potrebna. 
Za backend, prvi put:
```bash
cd .\vite-frontend\
copy .env.example .env 
# Zatim popuniti .env
```

## Tehnologije

| Tehnologija ili alat | Uloga u ovom projektu | Razlog uporabe ili važno ograničenje |
| --- | --- | --- |
| React | JS biblioteka za izradu frontend sučelja | Jednostavnost i široka primjena u industriji |
| Vite | Alat koji pretvara JSX i TypeScript u JavaScript te omogućuje brzo pokretanje i izgradnju web aplikacije | Brz odaziv na promjene zbog HMR (Hot Module Reload) |
| Python | Progamski jezik za izradu backenda | Jednostavnost i široka primjena u industriji |
| PostgreSQL | Baza podataka | Povezanost s kolegijem "Baze podataka" koji se predaje na fakultetu |


<a id="team-members"></a>
## Članovi tima

| Član | Glavna uloga ili doprinos |
| --- | --- |
| Ana Dumbović | Frontend |
| Borna Janežić | Backend |
| Matko Crnoja | Voditelj, devops |
| Mia Barada | Frontend |
| Luka Kauzlarić | Dokumentacija |
| Sabljak Leon | Devops & backend |
| Vilim Crčić | Backend |

## Doprinos projektu
[Zadatci (GitHub)](https://github.com/matkocrnoja/ArtConnect/issues)
[Roadmap (GitHub)](https://github.com/users/matkocrnoja/projects/2)

<a id="license"></a>

**Status licence:** Nije dodijeljena licenca koja dopušta javnu ponovnu uporabu.

<a id="ai-usage"></a>
## Uporaba umjetne inteligencije [![AI Usage: Disclosed](https://img.shields.io/badge/AI%20Usage-Disclosed-blue.svg)](https://www.fer.unizg.hr/_download/repository/Policy%20on%20the%20appropriate%20use%20of%20artificial%20intelligence%20at%20the%20faculty%20of%20electrical%20engineering%20and%20computing%5B1%5D.pdf)

Ovaj projekt slijedi FER-ova [pravila o primjerenoj uporabi umjetne inteligencije](https://www.fer.unizg.hr/_download/repository/Policy%20on%20the%20appropriate%20use%20of%20artificial%20intelligence%20at%20the%20faculty%20of%20electrical%20engineering%20and%20computing%5B1%5D.pdf).

**Izjava:**
- Korišten je Claude Opus 5.5 za enumeraciju funkcionalnih zahtjeva, provjeru protiv proturječja i utvrđivanje konzistentnosti zahtjeva u dokumentu [2-Analiza zahtjeva.md](docs/2-Analiza%20zahtjeva.md)
- Claude Opus 5.5 za strukturnu reorganizaciju foldera u backendu s ciljem ostvarivanja veće jasnoće što se gdje nalazi na prvi pogled

<a id="code-of-conduct-and-support"></a>
## Kodeks ponašanja i podrška [![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](CODE_OF_CONDUCT.md)

Od članova tima očekuje se pridržavanje **Kodeksa ponašanja studenata** Fakulteta elektrotehnike i računarstva Sveučilišta u Zagrebu, pravila timskog rada na kolegiju i [Etičkog kodeksa IEEE-a](https://www.ieee.org/about/corporate/governance/p7-8.html).

---

Struktura dokumentacije prilagođena je predlošku kolegija Programsko inženjerstvo FER-a autora [Vlade Sruka](https://www.fer.unizg.hr/vlado.sruk), licenciranom pod [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Aplikaciju i njezin sadržaj izradio je gore navedeni studentski tim.
