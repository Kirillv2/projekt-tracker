import { test, expect } from '@playwright/test';
 
// F-02 (Evaluationsbericht): Aufgabe eines entfernten Mitglieds ist als "nicht mehr im Projekt" markiert
// Voraussetzung: Backend (localhost:3000) und Frontend (localhost:5173) laufen (npm run dev).
const API = 'http://localhost:3000/api';
const URL = 'http://localhost:5173';
const stamp = Date.now().toString(36);
const leitung = { name: 'Leitung E2E', email: `leitung-${stamp}@test.de`, password: 'Test1234!' };
const mitglied = { name: 'Mitglied E2E', email: `mitglied-${stamp}@test.de`, password: 'Test1234!' };
 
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
 
let token;
let project;
 
test.beforeAll(async ({ request }) => {
  token = await anmelden(request, leitung);
  const key = `F${stamp.slice(-6).toUpperCase()}`;
  project = await (await request.post(`${API}/projects`, { headers: headers(token), data: { name: `E2E ${key}`, key } })).json();
});
 
test('E01-US02-FR03: Aufgabe eines entfernten Mitglieds zeigt "nicht mehr im Projekt"', async ({ page, request }) => {
  const mitgliedToken = await anmelden(request, mitglied);
  const me = await (await request.get(`${API}/auth/me`, { headers: headers(mitgliedToken) })).json();
  await request.post(`${API}/projects/${project.id}/members`, { headers: headers(token), data: { email: mitglied.email } });
  await request.post(`${API}/projects/${project.id}/tasks`, { headers: headers(token), data: { title: 'Aufgabe von Ehemaligem', assignee_id: me.id } });
  await request.delete(`${API}/projects/${project.id}/members/${me.id}`, { headers: headers(token) });
 
  await boardOeffnen(page, token, project.id);
  const karte = page.locator('article.task-card', { hasText: 'Aufgabe von Ehemaligem' });
  await expect(karte.getByText('nicht mehr im Projekt')).toBeVisible();
 
  // Detailansicht: Name bleibt sichtbar, nicht "Nicht zugewiesen"
  await karte.click();
  const zustaendig = page.locator('.detail-assignee');
  await expect(zustaendig.locator('select option:checked')).toHaveText(`${mitglied.name} (nicht mehr im Projekt)`);
});
 