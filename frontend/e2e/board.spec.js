import { test, expect } from '@playwright/test';
 
// Funktionstests für Board, Aufgaben, Spalten, Labels. Testdaten: eigener Benutzer + Projekt, am Ende archiviert.
const API = 'http://localhost:3000/api';
const URL = 'http://localhost:5173';
const stamp = Date.now().toString(36);
const user = { name: 'QA Tester', email: `qa-${stamp}@test.de`, password: 'Test1234!' };
let token;
let project;
let h;
const extraProjects = []; // eigene Projekte einzelner Tests, werden am Ende aufgeräumt
let projectCounter = 0;
 
async function api(request, method, path, data) {
  const res = await request.fetch(`${API}${path}`, { method, headers: h, data });
  return { status: res.status(), body: await res.json().catch(() => null) };
}
 
async function openApp(page, target = URL, proj = project) {
  await page.addInitScript(([t, p]) => {
    if (!localStorage.getItem('token')) localStorage.setItem('token', t);
    localStorage.setItem('pt-project', String(p));
    if (!localStorage.getItem('pt-view')) localStorage.setItem('pt-view', 'board');
  }, [token, proj.id]);
  await page.goto(target);
  await expect(page.getByRole('list', { name: 'Kanban-Board' })).toBeVisible();
}
 
async function reloadBoard(page) {
  await page.reload();
  await expect(page.getByRole('list', { name: 'Kanban-Board' })).toBeVisible();
  await expect(page.locator('article.task-card').first()).toBeVisible();
}
 
const col = (page, name) => page.locator(`section.column[aria-label="Spalte ${name}"]`);
const card = (page, title) => page.locator('article.task-card:not(.is-overlay)', { hasText: title });
 
async function drag(page, source, target, offset = {}) {
  const a = await source.boundingBox();
  const b = await target.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + (offset.y ?? b.height / 2), { steps: 15 });
  await page.mouse.up();
  await page.waitForTimeout(500); // Drop-Animation (180 ms) und Speichern abwarten
}
 
// Eigenes Projekt je Test, damit Tests unabhängig voneinander laufen und das gemeinsame Projekt nicht verändern
async function newProject(request, tasks = []) {
  projectCounter += 1;
  const key = `P${projectCounter}${stamp.slice(-5).toUpperCase()}`;
  const p = (await api(request, 'POST', '/projects', { name: `QA ${key}`, key })).body;
  extraProjects.push(p);
  const created = [];
  for (const t of tasks) created.push((await api(request, 'POST', `/projects/${p.id}/tasks`, t)).body);
  return { ...p, tasks: created };
}
 
const me = async (request) => (await request.fetch(`${API}/auth/me`, { headers: h })).json();
 
const serverState = async (request) => {
  const { body } = await api(request, 'GET', `/projects/${project.id}/tasks`);
  return body.map((t) => ({ title: t.title, column: t.column_id, position: t.position }));
};
 
test.describe.configure({ mode: 'serial' });
 
test.beforeAll(async ({ request }) => {
  h = { 'Content-Type': 'application/json' };
  await request.post(`${API}/auth/register`, { data: user });
  const login = await (await request.post(`${API}/auth/login`, { data: { email: user.email, password: user.password } })).json();
  token = login.token;
  h = { ...h, Authorization: `Bearer ${token}` };
  const key = `T${stamp.slice(-6).toUpperCase()}`;
  project = (await api(request, 'POST', '/projects', { name: `QA ${stamp}`, key })).body;
  for (const [title, priority] of [['Alpha', 'hoch'], ['Beta', 'mittel'], ['Gamma', 'niedrig']]) {
    await api(request, 'POST', `/projects/${project.id}/tasks`, { title, priority });
  }
});
 
test.afterAll(async ({ request }) => {
  for (const p of extraProjects) {
    const { body: ts } = await api(request, 'GET', `/projects/${p.id}/tasks`);
    for (const t of ts || []) await api(request, 'DELETE', `/projects/${p.id}/tasks/${t.id}`);
    await api(request, 'POST', `/projects/${p.id}/archive`);
  }
  // Es gibt keinen Lösch-Endpunkt für Projekte: Aufgaben löschen, Projekt archivieren
  const { body } = await api(request, 'GET', `/projects/${project.id}/tasks`);
  for (const t of body || []) await api(request, 'DELETE', `/projects/${project.id}/tasks/${t.id}`);
  await api(request, 'POST', `/projects/${project.id}/archive`);
});
 
test('Aufgabe bearbeiten (Titel, Priorität, Beschreibung) und nach Reload noch vorhanden', async ({ page }) => {
  await openApp(page);
  await card(page, 'Alpha').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByPlaceholder('Was ist zu tun?').fill('Alpha neu');
  await page.locator('#task-form select').nth(1).selectOption('kritisch');
  await page.getByPlaceholder('Details, Akzeptanzkriterien, Links …').fill('Beschreibung X');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Alpha neu')).toContainText('Kritisch');
  await page.reload();
  await expect(card(page, 'Alpha neu')).toBeVisible();
  await card(page, 'Alpha neu').click();
  await expect(page.getByText('Beschreibung X')).toBeVisible();
});
 
test('E02-US02-FR01: Unteraufgaben erstellen, abhaken, löschen', async ({ page }) => {
  await openApp(page);
  await card(page, 'Beta').click();
  await page.getByPlaceholder('Unteraufgabe hinzufügen …').fill('Schritt 1');
  await page.getByPlaceholder('Unteraufgabe hinzufügen …').press('Enter');
  await expect(page.getByText('Schritt 1')).toBeVisible();
  await page.getByRole('checkbox').click();
  await expect(page.getByRole('checkbox')).toBeChecked();
  await expect(page.getByText('1/1')).toBeVisible();
  await page.reload();
  await card(page, 'Beta').click();
  await expect(page.getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Unteraufgabe Schritt 1 löschen' }).click();
  await expect(page.getByText('Schritt 1')).toHaveCount(0);
});
 
test('E02-US02-FR02: Label erstellen, zuweisen und danach filtern', async ({ page }) => {
  await openApp(page);
  await card(page, 'Beta').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByPlaceholder('Neues Label …').fill('Bug');
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Beta').getByText('Bug')).toBeVisible();
  await page.reload();
  await expect(card(page, 'Beta').getByText('Bug')).toBeVisible();
  await page.getByRole('button', { name: /^Label/ }).click();
  await page.getByRole('checkbox', { name: 'Bug' }).check();
  await expect(card(page, 'Beta')).toBeVisible();
  await expect(card(page, 'Gamma')).toHaveCount(0);
  await expect(page.getByText('Label: Bug')).toBeVisible();
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(card(page, 'Gamma')).toBeVisible();
});
 
test('E03-US01-FR03: WIP-Limit wird angezeigt, Überschreitung markiert, bleibt nach Reload', async ({ page }) => {
  await openApp(page);
  await col(page, 'To Do').getByRole('button', { name: 'Spaltenmenü' }).click();
  await page.getByRole('menuitem', { name: /WIP-Limit/ }).click();
  await page.getByPlaceholder('Kein Limit').fill('2');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(col(page, 'To Do').getByText('WIP-Limit überschritten')).toBeVisible();
  await page.reload();
  await expect(col(page, 'To Do').getByText('WIP 3/2')).toBeVisible();
});
 
test('Mehrfaches Verschieben bleibt im Backend und nach Reload erhalten', async ({ page, request }) => {
  await openApp(page);
  await drag(page, card(page, 'Gamma'), col(page, 'In Arbeit'));
  await expect(col(page, 'In Arbeit').locator('article:not(.is-overlay)')).toHaveCount(1);
  await drag(page, card(page, 'Gamma'), col(page, 'Erledigt'));
  await expect(col(page, 'Erledigt').locator('article:not(.is-overlay)')).toHaveCount(1);
  await drag(page, card(page, 'Beta'), col(page, 'In Arbeit'));
  await drag(page, card(page, 'Gamma'), col(page, 'To Do'));
  await expect(col(page, 'To Do').locator('article:not(.is-overlay)')).toHaveCount(2);
  const before = await page.locator('section.column').evaluateAll((cs) => cs.map((c) => [c.getAttribute('aria-label'), [...c.querySelectorAll('.task-title')].map((x) => x.textContent)]));
  await reloadBoard(page);
  const after = await page.locator('section.column').evaluateAll((cs) => cs.map((c) => [c.getAttribute('aria-label'), [...c.querySelectorAll('.task-title')].map((x) => x.textContent)]));
  expect(after).toEqual(before);
  const s = await serverState(request);
  expect(new Set(s.map((t) => t.column)).size).toBe(2);
});
 
test('E03-US02-FR03: Sortieren innerhalb einer Spalte bleibt nach Reload erhalten', async ({ page }) => {
  await openApp(page);
  const titles = () => col(page, 'To Do').locator('.task-title').allTextContents();
  const first = await titles();
  expect(first.length).toBe(2);
  await drag(page, col(page, 'To Do').locator('article:not(.is-overlay)').nth(1), col(page, 'To Do').locator('article:not(.is-overlay)').nth(0), { y: 5 });
  const swapped = await titles();
  expect(swapped).toEqual([first[1], first[0]]);
  await reloadBoard(page);
  expect(await titles()).toEqual(swapped);
});
 
test('Fehlgeschlagener Request: Verschieben wird zurückgerollt', async ({ page }) => {
  await openApp(page);
  await page.route('**/api/projects/*/tasks/*', (route) => (route.request().method() === 'PATCH' ? route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Boom"}' }) : route.continue()));
  const before = await col(page, 'Erledigt').locator('article:not(.is-overlay)').count();
  await drag(page, col(page, 'To Do').locator('article:not(.is-overlay)').first(), col(page, 'Erledigt'));
  await expect(page.getByText(/Verschieben fehlgeschlagen/)).toBeVisible();
  await page.unroute('**/api/projects/*/tasks/*');
  await expect(col(page, 'Erledigt').locator('article:not(.is-overlay)')).toHaveCount(before);
});
 
test('E03-US01-FR02: Spalte hinzufügen und löschen (Aufgaben vorher verschieben), auch nach Reload', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Spalte hinzufügen' }).click();
  await page.getByPlaceholder('z. B. Review').fill('Review');
  await page.getByRole('button', { name: 'Spalte anlegen' }).click();
  await expect(col(page, 'Review')).toBeVisible();
  await col(page, 'Review').getByRole('button', { name: 'Spaltenmenü' }).click();
  await page.getByRole('menuitem', { name: 'Spalte löschen' }).click();
  await page.getByRole('button', { name: 'Spalte löschen' }).last().click();
  await expect(col(page, 'Review')).toHaveCount(0);
 
  const n = await col(page, 'In Arbeit').locator('article:not(.is-overlay)').count();
  const todo = await col(page, 'To Do').locator('article:not(.is-overlay)').count();
  expect(n).toBeGreaterThan(0);
  await col(page, 'In Arbeit').getByRole('button', { name: 'Spaltenmenü' }).click();
  await page.getByRole('menuitem', { name: 'Spalte löschen' }).click();
  await expect(page.getByText(`${n} Aufgabe`)).toBeVisible();
  await page.locator('.dialog select').selectOption({ label: 'To Do' });
  await page.getByRole('button', { name: 'Verschieben & löschen' }).click();
  await expect(col(page, 'In Arbeit')).toHaveCount(0);
  await expect(col(page, 'To Do').locator('article:not(.is-overlay)')).toHaveCount(todo + n);
  await page.reload();
  await expect(col(page, 'In Arbeit')).toHaveCount(0);
  await expect(col(page, 'To Do').locator('article:not(.is-overlay)')).toHaveCount(todo + n);
});
 
test('E02-US02-FR03: Aufgabe löschen über den Drawer entfernt sie vom Board und aus dem Backend', async ({ page, request }) => {
  await openApp(page);
  const before = (await serverState(request)).length;
  await card(page, 'Gamma').click();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await page.locator('.dialog-sm').getByRole('button', { name: 'Löschen' }).click();
  await expect(card(page, 'Gamma')).toHaveCount(0);
  expect((await serverState(request)).length).toBe(before - 1);
});
 
test('Benutzereingaben werden nicht als HTML ausgeführt', async ({ page, request }) => {
  const evil = '<img src=x onerror="window.__xss=1">';
  await api(request, 'POST', `/projects/${project.id}/tasks`, { title: evil });
  await openApp(page);
  await expect(page.locator('.task-title', { hasText: evil })).toBeVisible();
  expect(await page.evaluate(() => window.__xss)).toBeUndefined();
});
 
test('Tablet-Darstellung (768x1024): kein horizontales Seiten-Scrollen, Navigation als Drawer', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openApp(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Navigation öffnen' }).click();
  await expect(page.getByRole('navigation', { name: 'Bereiche' })).toBeVisible();
  await page.screenshot({ path: 'test-results/tablet.png' });
});
 
test('Abgelaufener Token (401) führt zurück zum Login', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => localStorage.setItem('token', 'kaputt'));
  await card(page, 'Alpha neu').click(); // Drawer lädt Details -> 401
  await expect(page.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
});
 
test('Archiviertes Projekt (403 bei Schreibzugriffen) ist schreibgeschützt', async ({ page, request }) => {
  const key = `A${stamp.slice(-6).toUpperCase()}`;
  const p = (await api(request, 'POST', '/projects', { name: `Archiv ${stamp}`, key })).body;
  await api(request, 'POST', `/projects/${p.id}/tasks`, { title: 'Nur lesen' });
  await api(request, 'POST', `/projects/${p.id}/archive`);
  expect((await api(request, 'POST', `/projects/${p.id}/tasks`, { title: 'x' })).status).toBe(403);
  await page.addInitScript(([t, id]) => { localStorage.setItem('token', t); localStorage.setItem('pt-project', String(id)); localStorage.setItem('pt-view', 'board'); }, [token, p.id]);
  await page.goto(URL);
  await expect(page.getByText('Archiviert · schreibgeschützt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Neue Aufgabe' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Aufgabe hinzufügen' })).toHaveCount(0);
});
 
test('Meine Aufgaben und Reload auf anderer Ansicht', async ({ page, request }) => {
  const me = (await (await request.get(`${API}/auth/me`, { headers: h })).json());
  await api(request, 'POST', `/projects/${project.id}/tasks`, { title: 'Mir zugewiesen', assignee_id: me.id });
  await openApp(page);
  await page.getByRole('button', { name: 'Meine Aufgaben' }).click();
  await expect(page.getByRole('button', { name: /Mir zugewiesen/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Meine Aufgaben' })).toBeVisible();
});
 
test('E07-US02-FR02: normales Mitglied sieht keine Spaltenverwaltung, Projektleitung schon', async ({ page, request }) => {
  const member = { name: 'QA Mitglied', email: `qa-m-${stamp}@test.de`, password: 'Test1234!' };
  await request.post(`${API}/auth/register`, { data: member });
  const login = await (await request.post(`${API}/auth/login`, { data: { email: member.email, password: member.password } })).json();
  await api(request, 'POST', `/projects/${project.id}/members`, { email: member.email });
 
  // Projektleitung: alles sichtbar
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Spalte hinzufügen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Spaltenmenü' }).first()).toBeVisible();
 
  // Mitglied: keine Spaltenverwaltung, Aufgaben bleiben bedienbar
  await page.evaluate((t) => localStorage.setItem('token', t), login.token);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Kanban-Board' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Spalte hinzufügen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Spaltenmenü' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Spalte .* verschieben/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Neue Aufgabe' })).toBeVisible();
});
 
test('E03-US01-FR01: Neues Projekt hat die Standardspalten To Do, In Arbeit, Erledigt in dieser Reihenfolge', async ({ page, request }) => {
  const p = await newProject(request);
  await openApp(page, URL, p);
  await expect(page.locator('section.column .column-title')).toHaveText(['To Do', 'In Arbeit', 'Erledigt']);
});
 
test('E03-US01-FR02: Spalte umbenennen, Name bleibt nach Reload', async ({ page, request }) => {
  const p = await newProject(request, [{ title: 'Eins' }]);
  await openApp(page, URL, p);
  await col(page, 'In Arbeit').getByRole('button', { name: 'Spaltenmenü' }).click();
  await page.getByRole('menuitem', { name: /WIP-Limit/ }).click();
  await page.getByPlaceholder('z. B. Review').fill('Review');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.locator('section.column .column-title')).toHaveText(['To Do', 'Review', 'Erledigt']);
  await reloadBoard(page);
  await expect(page.locator('section.column .column-title')).toHaveText(['To Do', 'Review', 'Erledigt']);
});
 
test('E03-US01-FR02: Spalten umordnen, Reihenfolge bleibt nach Reload', async ({ page, request }) => {
  const p = await newProject(request, [{ title: 'Eins' }]);
  await openApp(page, URL, p);
  await drag(page, col(page, 'To Do').getByRole('button', { name: /verschieben/ }), col(page, 'Erledigt'));
  await expect(page.locator('section.column .column-title')).toHaveText(['In Arbeit', 'Erledigt', 'To Do']);
  await reloadBoard(page);
  await expect(page.locator('section.column .column-title')).toHaveText(['In Arbeit', 'Erledigt', 'To Do']);
});
 
test('E03-US02-FR02: Board nach Zuweisung filtern (Mir zugewiesen / Nicht zugewiesen)', async ({ page, request }) => {
  const { id } = await me(request);
  const p = await newProject(request, [
    { title: 'Meine A', assignee_id: id },
    { title: 'Ohne Person' },
    { title: 'Meine B', assignee_id: id },
  ]);
  await openApp(page, URL, p);
  await expect(page.locator('article.task-card')).toHaveCount(3);
  await page.getByRole('button', { name: /^Person/ }).click();
  await page.getByRole('checkbox', { name: 'Mir zugewiesen' }).check();
  await expect(card(page, 'Meine A')).toBeVisible();
  await expect(card(page, 'Meine B')).toBeVisible();
  await expect(card(page, 'Ohne Person')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Mir zugewiesen' }).uncheck();
  await page.getByRole('checkbox', { name: 'Nicht zugewiesen' }).check();
  await expect(card(page, 'Ohne Person')).toBeVisible();
  await expect(card(page, 'Meine A')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(page.locator('article.task-card')).toHaveCount(3);
});
 
test('E03-US02-FR02: Board nach Priorität filtern', async ({ page, request }) => {
  const p = await newProject(request, [
    { title: 'Dringend', priority: 'kritisch' },
    { title: 'Normal', priority: 'mittel' },
    { title: 'Später', priority: 'niedrig' },
  ]);
  await openApp(page, URL, p);
  await page.getByRole('button', { name: /^Priorität/ }).click();
  await page.getByRole('checkbox', { name: 'Kritisch' }).check();
  await expect(card(page, 'Dringend')).toBeVisible();
  await expect(card(page, 'Normal')).toHaveCount(0);
  await expect(card(page, 'Später')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Niedrig' }).check();
  await expect(card(page, 'Später')).toBeVisible();
  await expect(card(page, 'Normal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zurücksetzen' }).click();
  await expect(page.locator('article.task-card')).toHaveCount(3);
});
 
test('E03-US02-FR01: Statuswechsel per Drag-and-drop erscheint im Aktivitätsverlauf', async ({ page, request }) => {
  const p = await newProject(request, [{ title: 'Bewegt' }]);
  await openApp(page, URL, p);
  await drag(page, card(page, 'Bewegt'), col(page, 'In Arbeit'));
  await expect(col(page, 'In Arbeit').locator('article:not(.is-overlay)')).toHaveCount(1);
  await card(page, 'Bewegt').click();
  await page.getByRole('tab', { name: /^Verlauf/ }).click();
  await expect(page.getByText('hat den Status von „To Do“ auf „In Arbeit“ geändert')).toBeVisible();
});
 
test('E02-US01-FR02: Zuweisung, Status und Fälligkeit über die Oberfläche setzen, nach Reload vorhanden', async ({ page, request }) => {
  const { id } = await me(request);
  const p = await newProject(request);
  await openApp(page, URL, p);
  await page.getByRole('button', { name: 'Neue Aufgabe' }).click();
  await page.getByPlaceholder('Was ist zu tun?').fill('Voll ausgefüllt');
  const form = page.locator('#task-form');
  await form.locator('select').nth(0).selectOption({ label: 'In Arbeit' }); // Status
  await form.locator('select').nth(2).selectOption({ label: user.name }); // Zuständig
  await form.locator('input[type="date"]').fill('2030-05-17');
  await page.getByRole('button', { name: 'Aufgabe erstellen' }).click();
  await expect(col(page, 'In Arbeit').locator('article:not(.is-overlay)', { hasText: 'Voll ausgefüllt' })).toBeVisible();
 
  await reloadBoard(page);
  await expect(col(page, 'In Arbeit').locator('article:not(.is-overlay)', { hasText: 'Voll ausgefüllt' })).toBeVisible();
  await card(page, 'Voll ausgefüllt').click();
  const grid = page.locator('.detail-grid');
  await expect(grid.locator('select').nth(0).locator('option:checked')).toHaveText('In Arbeit'); // Status (F-05: Spalten-Keys kommen jetzt aus der DB)
  await expect(grid.locator('select').nth(2)).toHaveValue(String(id)); // Zuständig
  await expect(grid.locator('input[type="date"]')).toHaveValue('2030-05-17');
  const { body } = await api(request, 'GET', `/projects/${p.id}/tasks`);
  expect(body[0].assignee_id).toBe(id);
});
 
test('E02-US01-FR03: Jede Aufgabe hat eine eindeutige Kennung (Projektkürzel-Nummer)', async ({ page, request }) => {
  const p = await newProject(request, [{ title: 'Erste' }, { title: 'Zweite' }]);
  await openApp(page, URL, p);
  const keys = await page.locator('article.task-card .task-key').allTextContents();
  expect(new Set(keys).size).toBe(2);
  expect([...keys].sort()).toEqual([`${p.key}-1`, `${p.key}-2`]);
  await card(page, 'Zweite').click();
  await expect(page.locator('.dialog-drawer .dialog-header h2')).toHaveText(`${p.key}-2`);
});
 
test('E02-US01-FR04: Nach einer Feldänderung erscheint ein Aktivitätseintrag', async ({ page, request }) => {
  const p = await newProject(request, [{ title: 'Alt' }]);
  await openApp(page, URL, p);
  await card(page, 'Alt').click();
  await page.getByRole('button', { name: 'Bearbeiten' }).click();
  await page.getByPlaceholder('Was ist zu tun?').fill('Neu');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(card(page, 'Neu')).toBeVisible();
  // Drawer neu öffnen, damit der Verlauf frisch geladen wird
  await page.keyboard.press('Escape');
  await expect(page.locator('.dialog-drawer')).toHaveCount(0);
  await card(page, 'Neu').click();
  await page.getByRole('tab', { name: /^Verlauf/ }).click();
  await expect(page.getByText('hat Titel geändert')).toBeVisible();
});
 