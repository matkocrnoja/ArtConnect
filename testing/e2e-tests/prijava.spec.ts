import { test, expect, type Page } from '@playwright/test';

const APLIKACIJA = 'http://localhost:5173';
const API = 'http://localhost:8000';

// Frontend u razvojnom načinu zadano pokreće MSW (service worker) koji bi presreo zahtjeve
// prije Playwrighta. Zato se service workeri blokiraju, mock se isključuje, a backend
// se oponaša preko page.route.
test.use({ serviceWorkers: 'block' });

const ULOGE = ['umjetnik', 'organizator'] as const;

interface Backend {
  prijave: Record<string, unknown>[];
}

interface OpcijeBackenda {
  odgovorPrijave?: { status: number; body?: unknown };
}

const CORS = {
  'Access-Control-Allow-Origin': APLIKACIJA,
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

async function postaviBackend(page: Page, opcije: OpcijeBackenda = {}): Promise<Backend> {
  const backend: Backend = { prijave: [] };

  await page.addInitScript(() => localStorage.setItem('artconnect.koristiMock', 'false'));

  await page.route(`${API}/**`, async (route) => {
    const zahtjev = route.request();
    const putanja = new URL(zahtjev.url()).pathname;
    const json = (status: number, body: unknown) =>
      route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });

    if (zahtjev.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });

    if (putanja === '/auth/prijava' && zahtjev.method() === 'POST') {
      const podaci = zahtjev.postDataJSON();
      backend.prijave.push(podaci);
      const { status, body } = opcije.odgovorPrijave ?? {
        status: 200,
        body: { url: `${API}/lazni-google?uloga=${podaci.uloga}` },
      };
      return json(status, body ?? {});
    }

    // Zamjena za Googleovu stranicu na koju backend preusmjerava.
    if (putanja === '/lazni-google') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Google prijava</h1>' });
    }

    return json(404, { detail: 'nije_pronadeno' });
  });

  return backend;
}

// ---------- stranica ----------

test.describe('Prijava - stranica', () => {
  test.beforeEach(async ({ page }) => {
    await postaviBackend(page);
    await page.goto(`${APLIKACIJA}/prijava`);
  });

  test('prikazuje naslov i gumbe za obje uloge', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Prijava' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prijavi se kao umjetnik' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Prijavi se kao organizator' })).toBeVisible();
  });

  test('poveznice vode na registraciju i početnu stranicu', async ({ page }) => {
    await page.getByRole('link', { name: 'Registriraj se' }).click();
    await expect(page).toHaveURL(`${APLIKACIJA}/registracija`);
    await page.goto(`${APLIKACIJA}/prijava`);
    await page.getByRole('link', { name: 'početnu stranicu' }).click();
    await expect(page).toHaveURL(`${APLIKACIJA}/`);
  });
});

// ---------- prijava ----------

test.describe('Prijava - prijava', () => {
  for (const uloga of ULOGE) {
    test(`gumb za ulogu "${uloga}" šalje zahtjev i preusmjerava na adresu iz backenda`, async ({ page }) => {
      const backend = await postaviBackend(page);
      await page.goto(`${APLIKACIJA}/prijava`);
      await page.getByRole('button', { name: `Prijavi se kao ${uloga}` }).click();

      await expect(page).toHaveURL(`${API}/lazni-google?uloga=${uloga}`);
      expect(backend.prijave).toEqual([{ uloga }]);
    });
  }

  test('greška backenda prikazuje upozorenje', async ({ page }) => {
    await postaviBackend(page, { odgovorPrijave: { status: 500, body: { detail: 'greska' } } });
    await page.goto(`${APLIKACIJA}/prijava`);
    await page.getByRole('button', { name: 'Prijavi se kao umjetnik' }).click();

    await expect(page.getByRole('alert')).toHaveText('Prijava nije uspjela. Pokušaj ponovno.');
    await expect(page).toHaveURL(`${APLIKACIJA}/prijava`);
  });

  test('neregistrirani Google račun prikazuje poruku', async ({ page }) => {
    await postaviBackend(page);
    await page.goto(`${APLIKACIJA}/prijava?greska=nije_registriran`);

    await expect(page.getByRole('alert')).toHaveText(
      'Ovaj Google račun nije registriran u odabranoj ulozi.',
    );
  });
});
