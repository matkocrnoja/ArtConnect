import { test, expect, type Page, type Locator } from '@playwright/test';

const APLIKACIJA = 'http://localhost:5173';
const API = 'http://localhost:8000';

// Frontend u razvojnom načinu zadano pokreće MSW (service worker) koji bi presreo zahtjeve
// prije Playwrighta. Zato se service workeri blokiraju, mock se isključuje, a backend
// se oponaša preko page.route.
test.use({ serviceWorkers: 'block' });

const PODRUCJA = [
  { sifra_podrucja: 'SLIK', naziv_podrucja: 'Slikarstvo' },
  { sifra_podrucja: 'KIP', naziv_podrucja: 'Kiparstvo' },
];

interface Backend {
  registracije: Record<string, unknown>[];
}

interface OpcijeBackenda {
  odgovorRegistracije?: { status: number; body?: unknown };
  kasnjenjeRegistracijeMs?: number;
}

const CORS = {
  'Access-Control-Allow-Origin': APLIKACIJA,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

async function postaviBackend(page: Page, opcije: OpcijeBackenda = {}): Promise<Backend> {
  const backend: Backend = { registracije: [] };

  await page.addInitScript(() => localStorage.setItem('artconnect.koristiMock', 'false'));

  await page.route(`${API}/**`, async (route) => {
    const zahtjev = route.request();
    const putanja = new URL(zahtjev.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

    if (zahtjev.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });

    if (putanja === '/podrucja') return json(200, PODRUCJA);

    if (putanja === '/auth/google/login') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Google prijava</h1>' });
    }

    if (putanja === '/auth/register' && zahtjev.method() === 'POST') {
      backend.registracije.push(zahtjev.postDataJSON());
      if (opcije.kasnjenjeRegistracijeMs) {
        await new Promise((r) => setTimeout(r, opcije.kasnjenjeRegistracijeMs));
      }
      const { status, body } = opcije.odgovorRegistracije ?? { status: 200, body: {} };
      return json(status, body ?? {});
    }

    // Nakon uspješne registracije /dashboard provjerava prijavljenog korisnika.
    if (putanja === '/auth/me') {
      return json(200, { id: '1', ime_prezime: 'Ana Horvat', email: 'ana@primjer.hr', uloga: 'umjetnik' });
    }
    if (putanja === '/media/settings') {
      return json(200, { mime_types: [], max_velicina_datoteke_mb: 10, max_br_privitaka: 5 });
    }

    return json(404, { detail: 'nije_pronadeno' });
  });

  return backend;
}

// ---------- pomoćne funkcije ----------

async function otvoriModal(page: Page, uloga: 'umjetnik' | 'organizator'): Promise<Locator> {
  await page.goto(`${APLIKACIJA}/registracija?uloga=${uloga}`);
  const modal = page.getByRole('dialog', {
    name: uloga === 'umjetnik' ? 'Registracija umjetnika' : 'Registracija organizatora',
  });
  await expect(modal).toBeVisible();
  return modal;
}

const ime = (modal: Locator) => modal.getByRole('textbox', { name: /^Ime/ });
const prezime = (modal: Locator) => modal.getByRole('textbox', { name: /^Prezime/ });
const podnesi = (modal: Locator) => modal.getByRole('button', { name: 'Podnesi registraciju' });

async function popuniOrganizatora(modal: Locator) {
  await ime(modal).fill('Ana');
  await prezime(modal).fill('Horvat');
  await modal.getByRole('textbox', { name: /^Naziv organizacije/ }).fill('Studio 54');
}

// ---------- stranica ----------

test.describe('Registracija - stranica', () => {
  test.beforeEach(async ({ page }) => {
    await postaviBackend(page);
    await page.goto(`${APLIKACIJA}/registracija`);
  });

  test('prikazuje naslov i gumbe za obje uloge', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Registracija' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registriraj se kao umjetnik' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registriraj se kao organizator' })).toBeVisible();
  });

  for (const uloga of ['umjetnik', 'organizator']) {
    test(`gumb za ulogu "${uloga}" vodi na Google prijavu`, async ({ page }) => {
      await page.getByRole('button', { name: `Registriraj se kao ${uloga}` }).click();
      await expect(page).toHaveURL(`${API}/auth/google/login?uloga=${uloga}`);
    });
  }

  test('poveznice vode na prijavu i početnu stranicu', async ({ page }) => {
    await page.getByRole('link', { name: 'Prijavi se' }).click();
    await expect(page).toHaveURL(`${APLIKACIJA}/prijava`);
    await page.goto(`${APLIKACIJA}/registracija`);
    await page.getByRole('link', { name: 'početnu stranicu' }).click();
    await expect(page).toHaveURL(`${APLIKACIJA}/`);
  });

  test('uloga u adresi otvara odgovarajući modal', async ({ page }) => {
    await otvoriModal(page, 'umjetnik');
    await otvoriModal(page, 'organizator');
  });
});

// ---------- obrazac ----------

test.describe('Registracija - obrazac', () => {
  test('neispravan unos prikazuje grešku i ne šalje zahtjev', async ({ page }) => {
    const backend = await postaviBackend(page);
    const modal = await otvoriModal(page, 'organizator');
    await popuniOrganizatora(modal);
    await ime(modal).fill('Ana2');
    await podnesi(modal).click();
    await expect(ime(modal)).toHaveAccessibleDescription(/Dozvoljena su samo slova i razmaci/);
    expect(backend.registracije).toHaveLength(0);
  });

  test('uspješna registracija umjetnika šalje podatke i vodi na dashboard', async ({ page }) => {
    const backend = await postaviBackend(page);
    const modal = await otvoriModal(page, 'umjetnik');
    await ime(modal).fill('Ana');
    await prezime(modal).fill('Horvat');
    await modal.getByRole('combobox', { name: 'Područja umjetničkog djelovanja' }).click();
    await page.getByRole('option', { name: 'Slikarstvo' }).click();
    await page.keyboard.press('Escape');
    await modal.getByRole('button', { name: '+ Dodaj poveznicu' }).click();
    await modal.getByRole('textbox', { name: 'Poveznica 1' }).fill('https://ana.hr');
    await podnesi(modal).click();

    await expect(page).toHaveURL(`${APLIKACIJA}/dashboard`);
    expect(backend.registracije).toEqual([
      { ime: 'Ana', prezime: 'Horvat', sifre_podrucja: ['SLIK'], poveznice: ['https://ana.hr'] },
    ]);
  });

  test('uspješna registracija organizatora šalje podatke i vodi na dashboard', async ({ page }) => {
    const backend = await postaviBackend(page);
    const modal = await otvoriModal(page, 'organizator');
    await popuniOrganizatora(modal);
    await podnesi(modal).click();

    await expect(page).toHaveURL(`${APLIKACIJA}/dashboard`);
    expect(backend.registracije).toEqual([
      { ime: 'Ana', prezime: 'Horvat', naziv_organizacije: 'Studio 54' },
    ]);
  });

  test('greška backenda prikazuje se u modalu', async ({ page }) => {
    await postaviBackend(page, { odgovorRegistracije: { status: 409, body: { detail: 'vec_registriran' } } });
    const modal = await otvoriModal(page, 'organizator');
    await popuniOrganizatora(modal);
    await podnesi(modal).click();
    await expect(modal.getByRole('alert')).toHaveText('Ovaj Google račun je već registriran.');
    await expect(page).toHaveURL(/\/registracija/);
  });

  test('dvostruki klik šalje samo jedan zahtjev', async ({ page }) => {
    const backend = await postaviBackend(page, { kasnjenjeRegistracijeMs: 1000 });
    const modal = await otvoriModal(page, 'organizator');
    await popuniOrganizatora(modal);
    await podnesi(modal).dblclick();
    await expect(page).toHaveURL(`${APLIKACIJA}/dashboard`);
    expect(backend.registracije).toHaveLength(1);
  });

  test('modal se ne zatvara tipkom Escape ni klikom izvan njega', async ({ page }) => {
    await postaviBackend(page);
    const modal = await otvoriModal(page, 'umjetnik');
    await page.keyboard.press('Escape');
    await expect(modal).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(modal).toBeVisible();
  });
});
