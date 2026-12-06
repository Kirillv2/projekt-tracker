
require('dotenv').config();

const request = require('supertest');
const app = require('../server');
const pool = require('../db');

let token;
let outsiderToken;
let userId;
let outsiderId;
let projectId;
let columnId;
let doneColumnId;

const email = `dashboard-${Date.now()}@test.de`;
const outsiderEmail = `outsider-${Date.now()}@test.de`;

beforeAll(async () => {
  // Testbenutzer registrieren
  await request(app).post('/api/auth/register')
    .send({
      email,
      name: 'Dashboard Tester',
      password: 'geheim123'
    });

  // Einloggen
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });

  token = login.body.token;

  const userResult = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [email]
  );
  userId = userResult.rows[0].id;

  // Zweiten Benutzer registrieren, der kein Projektmitglied wird
  await request(app).post('/api/auth/register')
    .send({
      email: outsiderEmail,
      name: 'Externer Tester',
      password: 'geheim123'
    });

  const outsiderLogin = await request(app).post('/api/auth/login')
    .send({ email: outsiderEmail, password: 'geheim123' });

  outsiderToken = outsiderLogin.body.token;

  const outsiderResult = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [outsiderEmail]
  );
  outsiderId = outsiderResult.rows[0].id;

  // Testprojekt erstellen
  const projectResult = await pool.query(
    `INSERT INTO projects (name, key, owner_id)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ['Dashboard Testprojekt', `T${Date.now().toString().slice(-6)}`, userId]
  );
  projectId = projectResult.rows[0].id;

  await pool.query(
    `INSERT INTO project_members (project_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [projectId, userId]
  );

  // Status-Spalten erstellen
  const columnResult = await pool.query(
    `INSERT INTO board_columns (project_id, name, position)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [projectId, 'In Arbeit', 1]
  );
  columnId = columnResult.rows[0].id;

  const doneResult = await pool.query(
    `INSERT INTO board_columns (project_id, name, position)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [projectId, 'Erledigt', 2]
  );
  doneColumnId = doneResult.rows[0].id;

  // Überfällige Aufgabe mit hoher Priorität erstellen
  await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position,
       assignee_id, priority, due_date, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE - 1, $8)`,
    [
      projectId,
      1,
      'Dashboard Testaufgabe',
      columnId,
      1,
      userId,
      'hoch',
      userId
    ]
  );

  // Erledigte Aufgabe mit niedriger Priorität erstellen
  await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position,
       assignee_id, priority, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      projectId,
      2,
      'Erledigte Dashboard Aufgabe',
      doneColumnId,
      1,
      userId,
      'niedrig',
      userId
    ]
  );
});

afterAll(async () => {
  if (projectId) {
    await pool.query('DELETE FROM projects WHERE id = $1', [projectId]);
  }

  if (userId) {
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  }

  if (outsiderId) {
    await pool.query('DELETE FROM users WHERE id = $1', [outsiderId]);
  }

  await pool.end();
});

test('E08-US01-FR01: Dashboard zählt Aufgaben nach Status', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}`)
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);
  expect(res.body.totalTasks).toBe(2);

  const inProgress = res.body.byStatus.find(
    item => item.status === 'In Arbeit'
  );

  const completed = res.body.byStatus.find(
    item => item.status === 'Erledigt'
  );

  expect(inProgress.count).toBe(1);
  expect(completed.count).toBe(1);
});

test('E08-US01-FR02: Dashboard zählt überfällige Aufgaben und Prioritäten', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}`)
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);
  expect(res.body.overdueTasks).toBe(1);
  expect(res.body.completedTasks).toBe(1);
  expect(res.body.openTasks).toBe(1);

  const highPriority = res.body.byPriority.find(
    item => item.priority === 'hoch'
  );

  expect(highPriority.count).toBe(1);
});

test('E08-US01-FR02: Dashboard zeigt alle Prioritäten auch ohne Aufgaben', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}`)
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);

  expect(res.body.byPriority).toEqual([
    { priority: 'kritisch', count: 0 },
    { priority: 'hoch', count: 1 },
    { priority: 'mittel', count: 0 },
    { priority: 'niedrig', count: 1 }
  ]);
});

test('E08-US01-FR03: CSV-Export enthält Aufgaben und Spalten', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}/export.csv`)
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);
  expect(res.headers['content-type']).toContain('text/csv');
  expect(res.text).toContain('Aufgabennummer');
  expect(res.text).toContain('Fälligkeitsdatum');
  expect(res.text).toContain('Dashboard Testaufgabe');
  expect(res.text).toContain('hoch');
});

test('E08-US01: Ohne Login kein Dashboard-Zugriff', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}`);

  expect(res.status).toBe(401);
});

test('E07-US02-FR01: Nicht-Mitglieder dürfen das Dashboard nicht sehen', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}`)
    .set('Authorization', `Bearer ${outsiderToken}`);

  expect(res.status).toBe(403);
  expect(res.body.error).toBe('Kein Mitglied dieses Projekts');
});

test('E07-US02-FR01: Nicht-Mitglieder dürfen keinen CSV-Export abrufen', async () => {
  const res = await request(app)
    .get(`/api/dashboard/${projectId}/export.csv`)
    .set('Authorization', `Bearer ${outsiderToken}`);

  expect(res.status).toBe(403);
  expect(res.body.error).toBe('Kein Mitglied dieses Projekts');
});
test('E08-US01-FR03: CSV-Export entschärft Formeln und maskiert Anführungszeichen', async () => {
  // Testaufgabe mit potenziell gefährlichem Inhalt erstellen
  await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      projectId,
      3,
      '="Formel"; "Test"',
      columnId,
      3,
      userId
    ]
  );

  const res = await request(app)
    .get(`/api/dashboard/${projectId}/export.csv`)
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);

  // Formel muss durch ein vorangestelltes Apostroph entschärft sein
  expect(res.text).toContain(`"'=""Formel""; ""Test"""`);
});
