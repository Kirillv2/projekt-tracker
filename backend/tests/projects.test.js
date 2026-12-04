require('dotenv').config();
const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const email = `proj${Date.now()}@test.de`;
const key = 'T' + String(Date.now()).slice(-6); // eindeutiges Kürzel
let token;

beforeAll(async () => {
  await request(app).post('/api/auth/register')
    .send({ email, name: 'Projekttester', password: 'geheim123' });
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });
  token = login.body.token;
});

afterAll(() => pool.end());

test('E07-US01-FR02: Projekte nur mit Login', async () => {
  const res = await request(app).get('/api/projects');
  expect(res.status).toBe(401);
});

test('E01-US01-FR01: Projekt ohne Name wird abgelehnt', async () => {
  const res = await request(app).post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({ key });
  expect(res.status).toBe(400);
});

test('E01-US01-FR01: Ersteller wird Projektleitung', async () => {
  const res = await request(app).post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Testprojekt', key });
  expect(res.status).toBe(201);

  const liste = await request(app).get('/api/projects')
    .set('Authorization', `Bearer ${token}`);
  const projekt = liste.body.find((p) => p.key === key);
  expect(projekt.role).toBe('owner');
});

test('E01-US01-FR02: Standard-Spalten werden angelegt', async () => {
  const p = await pool.query('SELECT id FROM projects WHERE key = $1', [key]);
  const cols = await pool.query(
    'SELECT name FROM board_columns WHERE project_id = $1 ORDER BY position',
    [p.rows[0].id]
  );
  expect(cols.rows.map((c) => c.name)).toEqual(['To Do', 'In Arbeit', 'Erledigt']);
});

test('E01-US01-FR01: Doppeltes Kürzel wird abgelehnt', async () => {
  const res = await request(app).post('/api/projects')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Nochmal', key });
  expect(res.status).toBe(409);
});