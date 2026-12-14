import { test, expect } from '@playwright/test';

const POCETNA = 'http://localhost:5173/';

test.beforeEach(async ({ page }) => {
  await page.goto(POCETNA);
});

test('sadrzajucitan', async ({ page }) => {
  // Expect a title "to contain" a substring.
  await expect(page).toHaveTitle(/ArtConnect/);
});

test('prikazuje logo i naslov dobrodošlice', async ({ page }) => {
  await expect(page.getByRole('img', { name: 'ArtConnect' })).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: /Dobrodošli na ArtConnect/ }),
  ).toBeVisible();
  await expect(page.getByText(/web platforma namijenjena mladim umjetnicima/)).toBeVisible();
});

test('prikazuje popis glavnih značajki', async ({ page }) => {
  const stavke = page.getByRole('listitem');
  await expect(stavke).toHaveCount(3);
  await expect(stavke.nth(0)).toContainText('Portfolio');
  await expect(stavke.nth(1)).toContainText('Natječaji i izložbe');
  await expect(stavke.nth(2)).toContainText('Povezivanje');
});

test('prikazuje odjeljak za posjetitelje bez računa', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 2, name: 'Samo gledaš?' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Pretražuj umjetnike, radove, organizatore/ }),
  ).toBeVisible();
});

test('gumb "Prijavi se" vodi na stranicu za prijavu', async ({ page }) => {
  await page.getByRole('link', { name: 'Prijavi se' }).click();
  await expect(page).toHaveURL(/\/prijava$/);
});

test('gumb "Registriraj se" vodi na stranicu za registraciju', async ({ page }) => {
  await page.getByRole('link', { name: 'Registriraj se' }).click();
  await expect(page).toHaveURL(/\/registracija$/);
});
