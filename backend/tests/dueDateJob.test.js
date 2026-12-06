
require('dotenv').config();

const { checkDueDates } = require('../dueDateJob');
const pool = require('../db');

let testUserId;
let testProjectId;
let testTaskId;
let testColumnId;
let doneColumnId;
let tomorrowTaskId;
let doneTaskId;

beforeAll(async () => {
  const userResult = await pool.query(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [`due-test-${Date.now()}@test.de`, 'test-hash', 'Due-Date-Test']
  );
  testUserId = userResult.rows[0].id;

  const projectResult = await pool.query(
    `INSERT INTO projects (name, key, owner_id)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ['Due-Date-Testprojekt', `D${Date.now().toString().slice(-6)}`, testUserId]
  );
  testProjectId = projectResult.rows[0].id;

  await pool.query(
    `INSERT INTO project_members (project_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [testProjectId, testUserId]
  );

  const columnResult = await pool.query(
    `INSERT INTO board_columns (project_id, name, position)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [testProjectId, 'In Arbeit', 1]
  );
  testColumnId = columnResult.rows[0].id;

  const doneResult = await pool.query(
    `INSERT INTO board_columns (project_id, name, position)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [testProjectId, 'Erledigt', 2]
  );
  doneColumnId = doneResult.rows[0].id;

  // Überfällige Testaufgabe
  const overdueResult = await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position,
       assignee_id, due_date, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE - 1, $7)
     RETURNING id`,
    [testProjectId, 1, 'Testaufgabe überfällig',
     testColumnId, 1, testUserId, testUserId]
  );
  testTaskId = overdueResult.rows[0].id;

  // Morgen fällige Testaufgabe
  const tomorrowResult = await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position,
       assignee_id, due_date, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE + 1, $7)
     RETURNING id`,
    [testProjectId, 2, 'Testaufgabe morgen fällig',
     testColumnId, 2, testUserId, testUserId]
  );
  tomorrowTaskId = tomorrowResult.rows[0].id;

  // Bereits erledigte, überfällige Testaufgabe
  const doneTaskResult = await pool.query(
    `INSERT INTO tasks
      (project_id, number, title, column_id, position,
       assignee_id, due_date, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, CURRENT_DATE - 1, $7)
     RETURNING id`,
    [testProjectId, 3, 'Erledigte Testaufgabe',
     doneColumnId, 1, testUserId, testUserId]
  );
  doneTaskId = doneTaskResult.rows[0].id;
});

afterAll(async () => {
  if (testProjectId) {
    await pool.query('DELETE FROM projects WHERE id = $1', [testProjectId]);
  }
  if (testUserId) {
    await pool.query('DELETE FROM users WHERE id = $1', [testUserId]);
  }
  await pool.end();
});

test('E04-US02-FR03: Überfällige Aufgabe erzeugt Benachrichtigung', async () => {
  await checkDueDates();

  const result = await pool.query(
    `SELECT type, message
     FROM notifications
     WHERE user_id = $1 AND task_id = $2`,
    [testUserId, testTaskId]
  );

  expect(result.rows.length).toBe(1);
  expect(result.rows[0].type).toBe('overdue');
  expect(result.rows[0].message).toContain('Testaufgabe überfällig');
});

test('E04-US02-FR03: Wiederholte Prüfung erzeugt keine doppelte Benachrichtigung', async () => {
  await checkDueDates();

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND task_id = $2`,
    [testUserId, testTaskId]
  );

  expect(result.rows[0].count).toBe(1);
});

test('E04-US02-FR03: Morgen fällige Aufgabe erzeugt due_soon-Benachrichtigung', async () => {
  await checkDueDates();

  const result = await pool.query(
    `SELECT type, message
     FROM notifications
     WHERE user_id = $1 AND task_id = $2`,
    [testUserId, tomorrowTaskId]
  );

  expect(result.rows.length).toBe(1);
  expect(result.rows[0].type).toBe('due_soon');
  expect(result.rows[0].message).toContain('Testaufgabe morgen fällig');
});

test('E04-US02-FR03: Erledigte Aufgabe erzeugt keine Überfälligkeitsbenachrichtigung', async () => {
  await checkDueDates();

  const result = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM notifications
     WHERE user_id = $1 AND task_id = $2`,
    [testUserId, doneTaskId]
  );

  expect(result.rows[0].count).toBe(0);
});
