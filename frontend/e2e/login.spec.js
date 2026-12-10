import { test, expect } from '@playwright/test';
 
const URL = 'http://localhost:5173';
 
test('Login mit richtigem Passwort zeigt den Namen', async ({ page }) => {
  await page.goto(URL);
  await page.getByPlaceholder('E-Mail').fill('leitung@test.de');
  await page.getByPlaceholder('Passwort').fill('Test1234!');
  await page.getByRole('button', { name: 'Einloggen' }).click();
  await expect(page.getByRole('button', { name: 'Ausloggen' })).toBeVisible();
});
 
test('Login mit falschem Passwort zeigt einen Fehler', async ({ page }) => {
  await page.goto(URL);
  await page.getByPlaceholder('E-Mail').fill('leitung@test.de');
  await page.getByPlaceholder('Passwort').fill('falsch123');
  await page.getByRole('button', { name: 'Einloggen' }).click();
  await expect(page.getByRole('button', { name: 'Ausloggen' })).not.toBeVisible();
  await expect(page.getByRole('alert')).toBeVisible();
});
 
test('Registrieren legt Konto an und loggt direkt ein', async ({ page }) => {
  const email = `e2e-${Date.now()}@test.de`; // jedes Mal neue E-Mail
  await page.goto(URL);
  await page.getByRole('button', { name: 'Registrieren' }).click();
  await page.getByPlaceholder('Name').fill('E2E Test');
  await page.getByPlaceholder('E-Mail').fill(email);
  await page.getByPlaceholder('Passwort').fill('Test1234!');
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('button', { name: 'Ausloggen' })).toBeVisible();
  await expect(page.getByText('E2E Test').first()).toBeVisible();
  await page.getByRole('button', { name: 'Ausloggen' }).click();
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
});
 
test('Ausloggen zeigt wieder das Login-Formular', async ({ page }) => {
  await page.goto(URL);
  await page.getByPlaceholder('E-Mail').fill('leitung@test.de');
  await page.getByPlaceholder('Passwort').fill('Test1234!');
  await page.getByRole('button', { name: 'Einloggen' }).click();
  await page.getByRole('button', { name: 'Ausloggen' }).click();
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
});
 