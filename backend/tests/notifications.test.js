
require('dotenv').config();

const request = require('supertest');
const app = require('../server');
const pool = require('../db');

const email = `notif${Date.now()}@test.de`;

let token;
let notificationId;
let userId;
let secondUserId;

beforeAll(async () => {
  // Testbenutzer registrieren
  await request(app).post('/api/auth/register')
    .send({
      email,
      name: 'Benachrichtigungstester',
      password: 'geheim123'
    });

  // Einloggen und Token speichern
  const login = await request(app).post('/api/auth/login')
    .send({ email, password: 'geheim123' });

  token = login.body.token;

  // Benutzer-ID ermitteln
  const user = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [email]
  );

  userId = user.rows[0].id;

  // Eigene Testbenachrichtigung erstellen
  const result = await pool.query(
    `INSERT INTO notifications (user_id, type, message)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [userId, 'test', 'Testbenachrichtigung']
  );

  notificationId = result.rows[0].id;
});

afterAll(async () => {
  if (userId) {
    await pool.query(
      'DELETE FROM notifications WHERE user_id = $1',
      [userId]
    );
  }

  if (secondUserId) {
    await pool.query(
      'DELETE FROM notifications WHERE user_id = $1',
      [secondUserId]
    );
    await pool.query(
      'DELETE FROM users WHERE id = $1',
      [secondUserId]
    );
  }

  if (userId) {
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  }

  await pool.end();
});

test('E06-US01: Ohne Login keine Benachrichtigungen', async () => {
  const res = await request(app).get('/api/notifications');

  expect(res.status).toBe(401);
});

test('E06-US01: Eigene Benachrichtigungen abrufen', async () => {
  const res = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);
  expect(res.body.some(n => n.id === notificationId)).toBe(true);
});

test('E06-US01: Benachrichtigungen werden neueste zuerst angezeigt', async () => {
  const res = await request(app)
    .get('/api/notifications')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);

  for (let i = 1; i < res.body.length; i++) {
    expect(
      new Date(res.body[i - 1].created_at).getTime()
    ).toBeGreaterThanOrEqual(
      new Date(res.body[i].created_at).getTime()
    );
  }
});

test('E06-US01: Benachrichtigung als gelesen markieren', async () => {
  const res = await request(app)
    .patch(`/api/notifications/${notificationId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ is_read: true });

  expect(res.status).toBe(200);
  expect(res.body.is_read).toBe(true);
});

test('E06-US01: Benachrichtigung wieder als ungelesen markieren', async () => {
  const res = await request(app)
    .patch(`/api/notifications/${notificationId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ is_read: false });

  expect(res.status).toBe(200);
  expect(res.body.is_read).toBe(false);
});

test('E06-US01: Ungültiger Lesestatus wird abgelehnt', async () => {
  const res = await request(app)
    .patch(`/api/notifications/${notificationId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ is_read: 'ja' });

  expect(res.status).toBe(400);
});

test('E06-US01: Nicht existierende Benachrichtigung ergibt 404', async () => {
  const res = await request(app)
    .patch('/api/notifications/999999999')
    .set('Authorization', `Bearer ${token}`)
    .send({ is_read: true });

  expect(res.status).toBe(404);
});

test('E06-US01: Fremde Benachrichtigung kann nicht verändert werden', async () => {
  // Zweiten Benutzer erstellen
  const secondEmail = `notif-second-${Date.now()}@test.de`;

  const register = await request(app).post('/api/auth/register')
    .send({
      email: secondEmail,
      name: 'Zweiter Testbenutzer',
      password: 'geheim123'
    });

  expect(register.status).toBe(201);

  const secondUser = await pool.query(
    'SELECT id FROM users WHERE email = $1',
    [secondEmail]
  );

  secondUserId = secondUser.rows[0].id;

  // Benachrichtigung des zweiten Benutzers erstellen
  const foreignNotification = await pool.query(
    `INSERT INTO notifications (user_id, type, message)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [secondUserId, 'test', 'Fremde Benachrichtigung']
  );

  const foreignId = foreignNotification.rows[0].id;

  // Erster Benutzer versucht, diese zu verändern
  const res = await request(app)
    .patch(`/api/notifications/${foreignId}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ is_read: true });

  expect(res.status).toBe(404);
});
