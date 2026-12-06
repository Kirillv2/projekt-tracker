require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const t = Date.now();
let ownerToken, fremdToken, projectId;

async function neuerNutzer(email) {
  await request(app).post('/api/auth/register')
    .send({ email, name: 'Tester', password: 'geheim123' });
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });
  return login.body.token;
}

beforeAll(async () => {
  ownerToken = await neuerNutzer(`owner${t}@test.de`);
  fremdToken = await neuerNutzer(`fremd${t}@test.de`);
  const p = await request(app).post('/api/projects')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Rechtetest', key: 'R' + String(t).slice(-6) });
  projectId = p.body.id;
});

afterAll(() => pool.end());

test('E07-US02-FR01: Nicht-Mitglied bekommt 403', async () => {
  const res = await request(app).get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${fremdToken}`);
  expect(res.status).toBe(403);
});

test('E07-US02-FR01 E01-US02-FR02: Mitglied darf Projekt sehen', async () => {
  const res = await request(app).get(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${ownerToken}`);
  expect(res.status).toBe(200);
});

test('E07-US02-FR02: Nicht-Projektleitung darf nicht bearbeiten', async () => {
  const res = await request(app).patch(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${fremdToken}`)
    .send({ name: 'Gehackt' });
  expect(res.status).toBe(403);
});

test('E01-US01-FR03: Projektleitung darf bearbeiten', async () => {
  const res = await request(app).patch(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ description: 'Neu' });
  expect(res.status).toBe(200);
  expect(res.body.description).toBe('Neu');
});

test('E01-US01-FR03: Archiviertes Projekt ist schreibgeschützt', async () => {
  await request(app).post(`/api/projects/${projectId}/archive`)
    .set('Authorization', `Bearer ${ownerToken}`);
  const res = await request(app).patch(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Geht nicht' });
  expect(res.status).toBe(403);
});