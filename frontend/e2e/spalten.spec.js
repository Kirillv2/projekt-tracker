import { test, expect } from '@playwright/test';
 
// F-05 (Evaluationsbericht): Spalten + WIP-Limit liegen im Backend und sind in einem zweiten Browser sichtbar
// Voraussetzung: Backend (localhost:3000) und Frontend (localhost:5173) laufen (npm run dev).
const API = 'http://localhost:3000/api';
const URL = 'http://localhost:5173';
const stamp = Date.now().toString(36);
const leitung = { name: 'Leitung E2E', email: `leitung-${stamp}@test.de`, password: 'Test1234!' };
 
async function anmelden(request, nutzer) {
  await request.post(`${API}/auth/register`, { data: nutzer });
  const res = await request.post(`${API}/auth/login`, { data: { email: nutzer.email, password: nutzer.password } });
  return (await res.json()).token;
}
 
const headers = (token) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });
 
// Öffnet das Board in einer Seite mit leerem localStorage (wie ein frischer Browser)
async function boardOeffnen(page, token, projectId) {
  await page.addInitScript(([t, p]) => {
    localStorage.setItem('token', t);
    localStorage.setItem('pt-project', String(p));
    localStorage.setItem('pt-view', 'board');
  }, [token, projectId]);
  await page.goto(URL);
  await expect(page.getByRole('list', { name: 'Kanban-Board' })).toBeVisible();
}
 
const spalte = (page, name) => page.locator(`section.column[aria-label="Spalte ${name}"]`);
 
let token;
let project;
 
test.beforeAll(async ({ request }) => {
  token = await anmelden(request, leitung);
  const key = `S${stamp.slice(-6).toUpperCase()}`;
  project = await (await request.post(`${API}/projects`, { headers: headers(token), data: { name: `E2E ${key}`, key } })).json();
});
 
test('E03-US01-FR02: Neue Spalte mit WIP-Limit ist in einem zweiten Browser sichtbar', async ({ page, browser }) => {
  await boardOeffnen(page, token, project.id);
  await page.getByRole('button', { name: 'Spalte hinzufügen' }).click();
  await page.getByPlaceholder('z. B. Review').fill('Review');
  await page.getByPlaceholder('Kein Limit').fill('3');
  await page.getByRole('button', { name: 'Spalte anlegen' }).click();
  await expect(spalte(page, 'Review')).toBeVisible();
 
  // Zweiter Browser = neuer Kontext ohne gemeinsamen localStorage
  const zweiterBrowser = await browser.newContext();
  const page2 = await zweiterBrowser.newPage();
  await boardOeffnen(page2, token, project.id);
  await expect(spalte(page2, 'Review')).toBeVisible();
  await expect(spalte(page2, 'Review').getByText('WIP 0/3')).toBeVisible();
  await zweiterBrowser.close();
});
 