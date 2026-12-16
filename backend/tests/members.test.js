require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');
 
const t = Date.now();
const mitgliedEmail = `mitglied${t}@test.de`;
let ownerToken, mitgliedToken, mitgliedId, projectId;
 
async function neuerNutzer(email) {
  const reg = await request(app).post('/api/auth/register')
    .send({ email, name: 'Tester', password: 'geheim123' });
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });
  return { token: login.body.token, id: reg.body.id };
}
 
beforeAll(async () => {
  ownerToken = (await neuerNutzer(`chef${t}@test.de`)).token;
  const m = await neuerNutzer(mitgliedEmail);
  mitgliedToken = m.token;
  mitgliedId = m.id;
  const p = await request(app).post('/api/projects')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Mitgliedertest', key: 'M' + String(t).slice(-6) });
  projectId = p.body.id;
});
 
afterAll(() => pool.end());
 
test('E01-US02-FR01: Projektleitung fügt Mitglied hinzu', async () => {
  const res = await request(app).post(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ email: mitgliedEmail });
  expect(res.status).toBe(201);
 
  const sicht = await request(app).get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${mitgliedToken}`);
  expect(sicht.status).toBe(200);
});
 
test('E07-US02-FR02: Mitglied darf keine Mitglieder hinzufügen', async () => {
  const res = await request(app).post(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${mitgliedToken}`)
    .send({ email: mitgliedEmail });
  expect(res.status).toBe(403);
});
 
test('E01-US02-FR03: Entferntes Mitglied bleibt als inaktiv erhalten', async () => {
  await request(app).delete(`/api/projects/${projectId}/members/${mitgliedId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
 
  const liste = await request(app).get(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const eintrag = liste.body.find((m) => m.id === mitgliedId);
  expect(eintrag.active).toBe(false);
 
  const sicht = await request(app).get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${mitgliedToken}`);
  expect(sicht.status).toBe(403);
});
// F-02: Aufgaben eines entfernten Mitglieds bleiben ihm zugewiesen
test('E01-US02-FR03: Aufgabe eines entfernten Mitglieds behält die Zuweisung', async () => {
  const email = `weg${t}@test.de`;
  const weg = await neuerNutzer(email);
  await request(app).post(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ email });
 
  const aufgabe = await request(app).post(`/api/projects/${projectId}/tasks`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ title: 'Aufgabe für Mitglied', assignee_id: weg.id });
  expect(aufgabe.status).toBe(201);
 
  await request(app).delete(`/api/projects/${projectId}/members/${weg.id}`)
    .set('Authorization', `Bearer ${ownerToken}`);
 
  // Die Aufgabe ist weiterhin der Person zugewiesen (nicht "Nicht zugewiesen")
  const danach = await request(app).get(`/api/projects/${projectId}/tasks/${aufgabe.body.id}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  expect(danach.body.assignee_id).toBe(weg.id);
 
  // Die Mitgliederliste liefert Name + active=false -> Frontend zeigt "nicht mehr im Projekt"
  const liste = await request(app).get(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const eintrag = liste.body.find((m) => m.id === weg.id);
  expect(eintrag.name).toBe('Tester');
  expect(eintrag.active).toBe(false);
});
 