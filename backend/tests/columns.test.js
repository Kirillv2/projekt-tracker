require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');
 
// F-05: Spalten + WIP-Limit liegen in der DB und sind für alle Sitzungen gleich
const t = Date.now();
const ownerEmail = `spaltenchef${t}@test.de`;
const mitgliedEmail = `spaltenmitglied${t}@test.de`;
let ownerToken, mitgliedToken, fremdToken, projectId;
 
async function login(email) {
  const res = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });
  return res.body.token;
}
 
async function neuerNutzer(email) {
  await request(app).post('/api/auth/register')
    .send({ email, name: 'Tester', password: 'geheim123' });
  return login(email);
}
 
const alsOwner = (req) => req.set('Authorization', `Bearer ${ownerToken}`);
const spaltenUrl = () => `/api/projects/${projectId}/columns`;
 
beforeAll(async () => {
  ownerToken = await neuerNutzer(ownerEmail);
  mitgliedToken = await neuerNutzer(mitgliedEmail);
  fremdToken = await neuerNutzer(`spaltenfremd${t}@test.de`);
  const p = await alsOwner(request(app).post('/api/projects'))
    .send({ name: 'Spaltentest', key: 'SP' + String(t).slice(-6) });
  projectId = p.body.id;
  await alsOwner(request(app).post(`/api/projects/${projectId}/members`))
    .send({ email: mitgliedEmail });
});
 
afterAll(() => pool.end());
 
test('E03-US01-FR01: Neues Projekt liefert die Standardspalten in Reihenfolge', async () => {
  const res = await alsOwner(request(app).get(spaltenUrl()));
  expect(res.status).toBe(200);
  expect(res.body.map((c) => c.name)).toEqual(['To Do', 'In Arbeit', 'Erledigt']);
  expect(res.body[0].wip_limit).toBeNull();
});
 
test('E03-US01-FR02: Neue Spalte ist auch in einer zweiten Sitzung der Leitung sichtbar', async () => {
  const neu = await alsOwner(request(app).post(spaltenUrl())).send({ name: 'Review' });
  expect(neu.status).toBe(201);
  expect(neu.body.position).toBe(3);
 
  // zweiter "Browser": neu einloggen = neues Token, nichts aus dem localStorage
  const zweitesToken = await login(ownerEmail);
  const res = await request(app).get(spaltenUrl())
    .set('Authorization', `Bearer ${zweitesToken}`);
  expect(res.body.map((c) => c.name)).toContain('Review');
});
 
test('E03-US01-FR02: Spalte umbenennen und Reihenfolge ändern', async () => {
  const liste = await alsOwner(request(app).get(spaltenUrl()));
  const review = liste.body.find((c) => c.name === 'Review');
 
  const res = await alsOwner(request(app).patch(`${spaltenUrl()}/${review.id}`))
    .send({ name: 'Code-Review' });
  expect(res.status).toBe(200);
  expect(res.body.name).toBe('Code-Review');
 
  // Reihenfolge: wie im Frontend bekommt jede Spalte ihre neue Position
  const neu = [review, ...liste.body.filter((c) => c.id !== review.id)];
  for (let i = 0; i < neu.length; i++) {
    await alsOwner(request(app).patch(`${spaltenUrl()}/${neu[i].id}`)).send({ position: i });
  }
 
  const danach = await alsOwner(request(app).get(spaltenUrl()));
  expect(danach.body[0].name).toBe('Code-Review');
});
 
test('E03-US01-FR02: Leerer Name wird abgelehnt', async () => {
  const res = await alsOwner(request(app).post(spaltenUrl())).send({ name: '   ' });
  expect(res.status).toBe(400);
});
 
test('E03-US01-FR03: WIP-Limit wird gespeichert und kann entfernt werden', async () => {
  const liste = await alsOwner(request(app).get(spaltenUrl()));
  const spalte = liste.body.find((c) => c.name === 'In Arbeit');
 
  const setzen = await alsOwner(request(app).patch(`${spaltenUrl()}/${spalte.id}`))
    .send({ wip_limit: 2 });
  expect(setzen.body.wip_limit).toBe(2);
 
  // Mitglied sieht dasselbe Limit (kommt aus der DB)
  const sicht = await request(app).get(spaltenUrl())
    .set('Authorization', `Bearer ${mitgliedToken}`);
  expect(sicht.body.find((c) => c.id === spalte.id).wip_limit).toBe(2);
 
  const entfernen = await alsOwner(request(app).patch(`${spaltenUrl()}/${spalte.id}`))
    .send({ wip_limit: null });
  expect(entfernen.body.wip_limit).toBeNull();
});
 
test('E03-US01-FR03: Ungültiges WIP-Limit wird abgelehnt', async () => {
  const res = await alsOwner(request(app).post(spaltenUrl())).send({ name: 'Test', wip_limit: 0 });
  expect(res.status).toBe(400);
});
 
test('E07-US02-FR02: Mitglied darf Spalten sehen, aber nicht anlegen oder ändern', async () => {
  const lesen = await request(app).get(spaltenUrl())
    .set('Authorization', `Bearer ${mitgliedToken}`);
  expect(lesen.status).toBe(200);
 
  const anlegen = await request(app).post(spaltenUrl())
    .set('Authorization', `Bearer ${mitgliedToken}`)
    .send({ name: 'Verboten' });
  expect(anlegen.status).toBe(403);
 
  const aendern = await request(app).patch(`${spaltenUrl()}/${lesen.body[0].id}`)
    .set('Authorization', `Bearer ${mitgliedToken}`)
    .send({ wip_limit: 5 });
  expect(aendern.status).toBe(403);
});
 
test('E07-US02-FR01: Nicht-Mitglied sieht keine Spalten', async () => {
  const res = await request(app).get(spaltenUrl())
    .set('Authorization', `Bearer ${fremdToken}`);
  expect(res.status).toBe(403);
});
 
test('E03-US01-FR02: Spalte mit Aufgaben wird nicht gelöscht, leere schon', async () => {
  // neue Aufgaben landen in der ersten Spalte (hier: Code-Review)
  const liste = await alsOwner(request(app).get(spaltenUrl()));
  const erste = liste.body[0];
  await alsOwner(request(app).post(`/api/projects/${projectId}/tasks`)).send({ title: 'Blockiert Löschen' });
 
  const voll = await alsOwner(request(app).delete(`${spaltenUrl()}/${erste.id}`));
  expect(voll.status).toBe(409);
 
  const leer = await alsOwner(request(app).post(spaltenUrl())).send({ name: 'Weg damit' });
  const geloescht = await alsOwner(request(app).delete(`${spaltenUrl()}/${leer.body.id}`));
  expect(geloescht.status).toBe(200);
 
  const danach = await alsOwner(request(app).get(spaltenUrl()));
  expect(danach.body.map((c) => c.name)).not.toContain('Weg damit');
});
 