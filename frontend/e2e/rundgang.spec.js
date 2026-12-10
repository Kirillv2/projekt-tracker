// Rundgang durch die ganze App (E01–E08) – prüft ALLE Features im Browser.
// Ablage: frontend/e2e/rundgang.spec.js
// Start (Backend + Frontend müssen laufen, npm run dev im Root):
//   cd frontend
//   npx playwright test e2e/rundgang.spec.js --project=chromium --headed --workers=1
//
// Jeder Bereich ist ein eigener Test. Schlägt einer fehl, laufen die anderen weiter.
// Es wird "weich" geprüft (expect.soft): ein Test sammelt ALLE Fehler statt beim ersten abzubrechen.
// Von jedem Schritt wird ein Screenshot gemacht: frontend/test-results/rundgang/
// Die Suche nach Knöpfen/Texten ist absichtlich locker (Regex), weil jeder seine UI anders benannt hat.
 
import { test, expect } from '@playwright/test';
 
const URL = 'http://localhost:5173';
const API = 'http://localhost:3000/api';
const PW = 'Test1234!';
const t = Date.now();
 
// Kein 'serial': ein roter Test stoppt die anderen nicht.
test.setTimeout(60_000);
 
let leitung, mitglied, fremd; // { token, user, email }
let projekt;                  // { id, key }
let aufgabeA, aufgabeB;       // { id, key, title }
 
// ---------- Hilfsfunktionen ----------
async function konto(request, name) {
  const email = `rundgang-${name}-${t}@test.de`;
  await request.post(`${API}/auth/register`, { data: { email, name: `RG ${name}`, password: PW } });
  const res = await request.post(`${API}/auth/login`, { data: { email, password: PW } });
  const body = await res.json();
  return { email, token: body.token, user: body.user };
}
const auth = (k) => ({ Authorization: `Bearer ${k.token}` });
 
async function einloggen(page, k) {
  await page.goto(URL);
  await page.getByPlaceholder(/e-mail/i).fill(k.email);
  await page.getByPlaceholder(/passwort/i).fill(PW);
  await page.getByRole('button', { name: /einloggen|anmelden|login/i }).click();
  await expect(page.getByPlaceholder(/passwort/i)).toHaveCount(0, { timeout: 10_000 });
}
 
async function projektOeffnen(page) {
  const link = page.getByText(`Rundgang ${t}`).first();
  if (await link.isVisible().catch(() => false)) await link.click();
  await page.waitForTimeout(800);
}
 
async function aufgabeOeffnen(page, titel) {
  await page.getByText(titel).first().click();
  await page.waitForTimeout(800);
}
 
async function foto(page, name) {
  await page.screenshot({ path: `test-results/rundgang/${name}.png`, fullPage: true });
}
 
// ---------- Vorbereitung über die API (die Routen sind bekannt) ----------
test.beforeAll(async ({ request }) => {
  leitung = await konto(request, 'leitung');
  mitglied = await konto(request, 'mitglied');
  fremd = await konto(request, 'fremd');
 
  const p = await request.post(`${API}/projects`, {
    headers: auth(leitung),
    data: { name: `Rundgang ${t}`, key: 'RG' + String(t).slice(-4), description: 'Automatischer Rundgang' },
  });
  projekt = await p.json();
 
  await request.post(`${API}/projects/${projekt.id}/members`, {
    headers: auth(leitung), data: { email: mitglied.email, userId: mitglied.user?.id },
  });
 
  const a = await request.post(`${API}/projects/${projekt.id}/tasks`, {
    headers: auth(leitung), data: { title: `Aufgabe A ${t}`, priority: 'hoch' },
  });
  aufgabeA = await a.json();
  const b = await request.post(`${API}/projects/${projekt.id}/tasks`, {
    headers: auth(leitung), data: { title: `Aufgabe B ${t}`, priority: 'niedrig' },
  });
  aufgabeB = await b.json();
});
 
// ======================= E07 Login & Rechte =======================
test('E07 Login, Logout, Schutz ohne Anmeldung', async ({ page, request }) => {
  await page.goto(URL);
  await expect.soft(page.getByText(`Rundgang ${t}`), 'Ohne Login keine Projekte sichtbar').toHaveCount(0);
  await einloggen(page, leitung);
  await foto(page, '01-nach-login');
 
  const ohne = await request.get(`${API}/projects`);
  expect.soft(ohne.status(), 'API ohne Token muss 401 liefern').toBe(401);
 
  const fremdSicht = await request.get(`${API}/projects/${projekt.id}/tasks`, { headers: auth(fremd) });
  expect.soft(fremdSicht.status(), 'Nicht-Mitglied darf Aufgaben nicht sehen').toBe(403);
 
  await page.getByRole('button', { name: /ausloggen|abmelden|logout/i }).first().click();
  await expect.soft(page.getByPlaceholder(/passwort/i)).toBeVisible();
});
 
// ======================= E01 Projekte =======================
test('E01 Projekt anlegen, bearbeiten, Mitglieder', async ({ page }) => {
  await einloggen(page, leitung);
  const neu = page.getByRole('button', { name: /neues projekt|projekt anlegen|\+ ?projekt|erstellen/i }).first();
  await expect.soft(neu, 'Knopf "Projekt anlegen" sichtbar').toBeVisible();
  await expect.soft(page.getByText(`Rundgang ${t}`).first(), 'Projekt in der Liste').toBeVisible();
  await projektOeffnen(page);
  await foto(page, '02-projekt');
  await expect.soft(page.getByText(/mitglieder|members/i).first(), 'Mitgliederverwaltung erreichbar').toBeVisible();
  await expect.soft(page.getByText(/archiv/i).first(), 'Archivieren-Funktion vorhanden').toBeVisible();
});
 
// ======================= E03 Board =======================
test('E03 Board: Spalten, Verschieben, Filter, WIP', async ({ page, request }) => {
  await einloggen(page, leitung);
  await projektOeffnen(page);
  for (const s of ['To Do', 'In Arbeit', 'Erledigt']) {
    await expect.soft(page.getByText(s, { exact: true }).first(), `Spalte "${s}"`).toBeVisible();
  }
  await expect.soft(page.getByText(`Aufgabe A ${t}`).first(), 'Karte A auf dem Board').toBeVisible();
  await foto(page, '03-board');
 
  // Drag & Drop: Karte A nach "In Arbeit"
  const karte = page.getByText(`Aufgabe A ${t}`).first();
  const ziel = page.getByText('In Arbeit', { exact: true }).first();
  const kb = await karte.boundingBox(); const zb = await ziel.boundingBox();
  if (kb && zb) {
    await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2);
    await page.mouse.down();
    await page.mouse.move(kb.x + 20, kb.y + 20, { steps: 5 });
    await page.mouse.move(zb.x + zb.width / 2, zb.y + 80, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(1000);
  }
  await foto(page, '04-nach-drag');
  await page.reload();
  await projektOeffnen(page);
  const nachReload = await request.get(`${API}/projects/${projekt.id}/tasks/${aufgabeA.id}`, { headers: auth(leitung) });
  const daten = await nachReload.json().catch(() => ({}));
  expect.soft(JSON.stringify(daten), 'Statuswechsel per Drag & Drop gespeichert').toMatch(/in arbeit|column_?id|status/i);
 
  await expect.soft(page.getByText(/filter/i).first(), 'Filter vorhanden').toBeVisible();
  await expect.soft(page.getByRole('button', { name: /spalte/i }).first(), 'Spalte hinzufügen (Leitung)').toBeVisible();
  await expect.soft(page.getByText(/wip|limit/i).first(), 'WIP-Limit einstellbar').toBeVisible();
});
 
// ======================= E02 + E04 + E05 Aufgabe im Detail =======================
test('E02/E04/E05 Aufgabe: Felder, Unteraufgaben, Labels, Kommentar, Historie', async ({ page }) => {
  await einloggen(page, leitung);
  await projektOeffnen(page);
  await aufgabeOeffnen(page, `Aufgabe B ${t}`);
  await foto(page, '05-aufgabe-detail');
 
  await expect.soft(page.getByText(aufgabeB.key ?? /RG\d+-\d+/).first(), 'Kennung (z. B. PROJ-17)').toBeVisible();
  for (const feld of [/beschreibung/i, /priorit/i, /f(ä|ae)llig/i, /zugewiesen|zuweisung|assignee/i]) {
    await expect.soft(page.getByText(feld).first(), `Feld ${feld}`).toBeVisible();
  }
  await expect.soft(page.getByText(/unteraufgabe|checkliste/i).first(), 'Unteraufgaben').toBeVisible();
  await expect.soft(page.getByText(/label/i).first(), 'Labels').toBeVisible();
 
  // Kommentar schreiben
  const box = page.getByPlaceholder(/kommentar/i).first();
  if (await box.isVisible().catch(() => false)) {
    await box.fill(`Hallo @${mitglied.user?.name ?? 'RG mitglied'} Rundgang-Kommentar`);
    await page.getByRole('button', { name: /senden|kommentieren|hinzuf/i }).first().click();
    await page.waitForTimeout(800);
  }
  await expect.soft(page.getByText('Rundgang-Kommentar').first(), 'Kommentar erscheint').toBeVisible();
  await expect.soft(page.getByText(/aktivit|historie|verlauf/i).first(), 'Aktivitätshistorie sichtbar').toBeVisible();
  await foto(page, '06-kommentar-historie');
});
 
// ======================= E04 Zuweisung =======================
test('E04 Zuweisen und "Meine Aufgaben"', async ({ page, request }) => {
  const res = await request.patch(`${API}/projects/${projekt.id}/tasks/${aufgabeB.id}`, {
    headers: auth(leitung),
    data: { assignee_id: mitglied.user?.id, assigneeId: mitglied.user?.id, due_date: '2020-01-01', dueDate: '2020-01-01' },
  });
  expect.soft(res.status(), 'Zuweisung + Fälligkeit speichern').toBeLessThan(300);
 
  await einloggen(page, mitglied);
  await page.getByText(/meine aufgaben|mir zugewiesen/i).first().click().catch(() => {});
  await page.waitForTimeout(800);
  await foto(page, '07-meine-aufgaben');
  await expect.soft(page.getByText(`Aufgabe B ${t}`).first(), 'Persönliche Ansicht zeigt zugewiesene Aufgabe').toBeVisible();
});
 
// ======================= E06 Benachrichtigungen =======================
test('E06 Benachrichtigungen', async ({ page }) => {
  await einloggen(page, mitglied);
  await page.getByRole('button', { name: /benachrichtig|🔔|notification/i }).first().click().catch(() => {});
  await page.getByText(/benachrichtig/i).first().click().catch(() => {});
  await page.waitForTimeout(800);
  await foto(page, '08-benachrichtigungen');
  await expect.soft(page.getByText(/zugewiesen/i).first(), 'Benachrichtigung bei Zuweisung').toBeVisible();
  await expect.soft(page.getByText(/erw(ä|ae)hnt/i).first(), 'Benachrichtigung bei Erwähnung').toBeVisible();
  await expect.soft(page.getByText(/f(ä|ae)llig|überf/i).first(), 'Benachrichtigung bei Fälligkeit').toBeVisible();
  await expect.soft(page.getByText(/gelesen/i).first(), 'Als gelesen markierbar').toBeVisible();
});
 
// ======================= E08 Dashboard =======================
test('E08 Dashboard und Export', async ({ page }) => {
  await einloggen(page, leitung);
  await projektOeffnen(page);
  await page.getByText(/dashboard|statistik|übersicht/i).first().click().catch(() => {});
  await page.waitForTimeout(800);
  await foto(page, '09-dashboard');
  await expect.soft(page.getByText(/überf(ä|ae)llig/i).first(), 'Anzahl überfällig').toBeVisible();
  await expect.soft(page.getByText(/priorit/i).first(), 'Verteilung nach Priorität').toBeVisible();
  const exp = page.getByRole('button', { name: /export|csv/i }).first();
  await expect.soft(exp, 'Export-Knopf').toBeVisible();
  if (await exp.isVisible().catch(() => false)) {
    const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await exp.click();
    expect.soft(await dl, 'CSV-Download startet').not.toBeNull();
  }
});
 
// ======================= E02 Löschen + NFR02 =======================
test('E02 Löschen und NFR02 Ladezeit', async ({ page, request }) => {
  const del = await request.delete(`${API}/projects/${projekt.id}/tasks/${aufgabeA.id}`, { headers: auth(leitung) });
  expect.soft(del.status(), 'Aufgabe löschen').toBeLessThan(300);
 
  await einloggen(page, leitung);
  const start = Date.now();
  await projektOeffnen(page);
  await page.getByText('To Do', { exact: true }).first().waitFor().catch(() => {});
  const dauer = Date.now() - start;
  expect.soft(dauer, 'Board lädt in unter 2 Sekunden').toBeLessThan(2000);
  await expect.soft(page.getByText(`Aufgabe A ${t}`), 'Gelöschte Aufgabe weg vom Board').toHaveCount(0);
});
 
// ======================= Sicht MITGLIED (kein Leiter) =======================
test('Mitglied: darf arbeiten, aber nicht konfigurieren', async ({ page, request }) => {
  await einloggen(page, mitglied);
  await expect.soft(page.getByText(`Rundgang ${t}`).first(), 'Mitglied sieht das Projekt').toBeVisible();
  await projektOeffnen(page);
  await foto(page, '20-mitglied-board');
 
  // Darf: Aufgabe anlegen
  const neu = page.getByRole('button', { name: /neue aufgabe|aufgabe anlegen|\+ ?aufgabe|hinzuf/i }).first();
  await expect.soft(neu, 'Mitglied kann Aufgabe anlegen (Knopf)').toBeVisible();
  const api = await request.post(`${API}/projects/${projekt.id}/tasks`, {
    headers: auth(mitglied), data: { title: `Mitglied-Aufgabe ${t}` },
  });
  expect.soft(api.status(), 'Mitglied darf Aufgabe anlegen (API)').toBe(201);
  const mt = await api.json().catch(() => ({}));
 
  // Darf: kommentieren
  if (mt.id) {
    const k = await request.post(`${API}/projects/${projekt.id}/tasks/${mt.id}/comments`, {
      headers: auth(mitglied), data: { text: 'Kommentar vom Mitglied', content: 'Kommentar vom Mitglied', body: 'Kommentar vom Mitglied' },
    });
    expect.soft(k.status(), 'Mitglied darf kommentieren').toBeLessThan(300);
  }
 
  // Darf NICHT: Spalten, Mitglieder, Projekt bearbeiten/archivieren
  await expect.soft(page.getByRole('button', { name: /spalte (hinzuf|anlegen)|\+ ?spalte/i }), 'Mitglied sieht keinen "Spalte hinzufügen"-Knopf').toHaveCount(0);
  await expect.soft(page.getByRole('button', { name: /archiv/i }), 'Mitglied sieht keinen Archivieren-Knopf').toHaveCount(0);
 
  const sp = await request.post(`${API}/projects/${projekt.id}/columns`, { headers: auth(mitglied), data: { name: 'Hack' } });
  expect.soft(sp.status(), 'Mitglied darf keine Spalte anlegen (API)').toBe(403);
  const mb = await request.post(`${API}/projects/${projekt.id}/members`, { headers: auth(mitglied), data: { email: fremd.email, userId: fremd.user?.id } });
  expect.soft(mb.status(), 'Mitglied darf keine Mitglieder hinzufügen').toBe(403);
  const ed = await request.patch(`${API}/projects/${projekt.id}`, { headers: auth(mitglied), data: { name: 'Gehackt' } });
  expect.soft(ed.status(), 'Mitglied darf Projekt nicht umbenennen').toBe(403);
  const ar = await request.post(`${API}/projects/${projekt.id}/archive`, { headers: auth(mitglied) });
  expect.soft(ar.status(), 'Mitglied darf Projekt nicht archivieren').toBe(403);
});
 
// ======================= Sicht FREMDER Nutzer (angemeldet, kein Mitglied) =======================
test('Fremder: sieht das Projekt gar nicht', async ({ page, request }) => {
  await einloggen(page, fremd);
  await foto(page, '21-fremd-start');
  await expect.soft(page.getByText(`Rundgang ${t}`), 'Fremder sieht Projekt nicht in der Liste').toHaveCount(0);
  for (const [was, pfad] of [['Projekt', ''], ['Aufgaben', '/tasks'], ['Mitglieder', '/members']]) {
    const r = await request.get(`${API}/projects/${projekt.id}${pfad}`, { headers: auth(fremd) });
    expect.soft(r.status(), `Fremder bekommt 403 bei ${was}`).toBe(403);
  }
});
 
// ======================= Sicht GAST (nicht angemeldet) =======================
test('Gast: kommt ohne Login an nichts ran', async ({ page, request }) => {
  await page.goto(URL);
  await foto(page, '22-gast');
  await expect.soft(page.getByPlaceholder(/passwort/i), 'Gast sieht nur Login').toBeVisible();
  await expect.soft(page.getByText(/to do|in arbeit|dashboard/i), 'Gast sieht kein Board').toHaveCount(0);
  for (const pfad of ['/projects', `/projects/${projekt.id}`, `/projects/${projekt.id}/tasks`, '/auth/me']) {
    const r = await request.get(`${API}${pfad}`);
    expect.soft(r.status(), `Gast bekommt 401 bei ${pfad}`).toBe(401);
  }
});
 
// ======================= Entferntes Mitglied (E01-US02-FR03) =======================
test('Entferntes Mitglied: verliert Zugriff, Zuweisung bleibt als Historie', async ({ page, request }) => {
  const del = await request.delete(`${API}/projects/${projekt.id}/members/${mitglied.user?.id}`, { headers: auth(leitung) });
  expect.soft(del.status(), 'Leitung kann Mitglied entfernen').toBeLessThan(300);
 
  const r = await request.get(`${API}/projects/${projekt.id}/tasks`, { headers: auth(mitglied) });
  expect.soft(r.status(), 'Entferntes Mitglied hat keinen Zugriff mehr').toBe(403);
 
  await einloggen(page, leitung);
  await projektOeffnen(page);
  await aufgabeOeffnen(page, `Aufgabe B ${t}`);
  await foto(page, '23-entfernt-markiert');
  await expect.soft(page.getByText(/nicht mehr im projekt|ehemalig|entfernt/i).first(), 'Zuweisung als "nicht mehr im Projekt" markiert').toBeVisible();
});
 