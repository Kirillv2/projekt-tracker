require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const email = `test${Date.now()}@test.de`;

afterAll(() => pool.end());

test('E07-US01-FR01: Registrieren klappt', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ email, name: 'Tester', password: 'geheim123' });
  expect(res.status).toBe(201);
});

test('E07-US01-FR01: Doppelte E-Mail wird abgelehnt', async () => {
  const res = await request(app).post('/api/auth/register')
    .send({ email, name: 'Tester', password: 'geheim123' });
  expect(res.status).toBe(409);
});

test('E07-US01-FR01: Falsches Passwort wird abgelehnt', async () => {
  const res = await request(app).post('/api/auth/login')
    .send({ email, password: 'falsch' });
  expect(res.status).toBe(401);
});

test('E07-US01-FR02: Ohne Token kein Zugriff', async () => {
  const res = await request(app).get('/api/auth/me');
  expect(res.status).toBe(401);
});

test('E07-US01-FR02: Mit Token Zugriff', async () => {
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });
  const res = await request(app).get('/api/auth/me')
    .set('Authorization', `Bearer ${login.body.token}`);
  expect(res.status).toBe(200);
  expect(res.body.email).toBe(email);
});