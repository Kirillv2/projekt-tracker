
const express = require('express');
const pool = require('../db');
const { types } = require('pg');
const requireAuth = require('../middleware/auth');
const { requireMember, requireNotArchived } = require('../middleware/project');
const { logActivity } = require('../utils/activity');

types.setTypeParser(1082, (value) => value);

const router = express.Router({ mergeParams: true });

router.use(requireAuth);
router.use(requireMember);

const VALID_PRIORITIES = ['niedrig', 'mittel', 'hoch', 'kritisch'];

function normalizeValue(val) {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

function normalizeDueDate(value) {
  if (value === null || value === undefined || value === '') return null;

  const date = String(value).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }

  return date;
}

// Benachrichtigung bei einer Zuweisung erstellen
async function createAssignmentNotification(client, task, projectKey, assignedUserId, actor) {
  if (!assignedUserId || String(assignedUserId) === String(actor.id)) {
    return;
  }

  const taskKey = `${projectKey}-${task.number}`;
  const message = `${actor.name} hat dir die Aufgabe ${taskKey} zugewiesen: ${task.title}`;

  await client.query(
    `INSERT INTO notifications (user_id, task_id, type, message)
     VALUES ($1, $2, 'assignment', $3)`,
    [assignedUserId, task.id, message]
  );
}

// Aufgabe anlegen
router.post('/', requireNotArchived, async (req, res) => {
  const { projectId } = req.params;
  const { title, description, assignee_id, priority, due_date } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'Titel ist ein Pflichtfeld' });
  }

  if (priority && !VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: 'Ungültige Priorität' });
  }

  const normalizedDueDate = normalizeDueDate(due_date);

  if (due_date && !normalizedDueDate) {
    return res.status(400).json({ error: 'Ungültiges Fälligkeitsdatum' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (assignee_id) {
      const memberCheck = await client.query(
        `SELECT 1
         FROM project_members
         WHERE project_id = $1 AND user_id = $2 AND active = TRUE`,
        [projectId, assignee_id]
      );

      if (memberCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Zugewiesene Person ist kein aktives Projektmitglied',
        });
      }
    }

    const proj = await client.query(
      `UPDATE projects
       SET task_counter = task_counter + 1
       WHERE id = $1
       RETURNING key, task_counter`,
      [projectId]
    );

    const { key: projectKey, task_counter: nextNumber } = proj.rows[0];

    const col = await client.query(
      `SELECT id
       FROM board_columns
       WHERE project_id = $1
       ORDER BY position ASC
       LIMIT 1`,
      [projectId]
    );

    if (col.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Projekt hat keine Board-Spalten' });
    }

    const firstColumnId = col.rows[0].id;

    const pos = await client.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next_pos
       FROM tasks
       WHERE column_id = $1`,
      [firstColumnId]
    );

    const inserted = await client.query(
      `INSERT INTO tasks
         (project_id, number, title, description, column_id, position,
          assignee_id, priority, due_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        projectId,
        nextNumber,
        title.trim(),
        description || null,
        firstColumnId,
        pos.rows[0].next_pos,
        assignee_id || null,
        priority || 'mittel',
        normalizedDueDate,
        req.user.id,
      ]
    );

    const task = inserted.rows[0];

    await logActivity(client, task.id, req.user.id, 'created', null, null, task.title);

    // E06-US01-FR01: Benachrichtigung bei direkter Zuweisung
    await createAssignmentNotification(
      client,
      task,
      projectKey,
      assignee_id,
      req.user
    );

    await client.query('COMMIT');

    res.status(201).json({
      ...task,
      key: `${projectKey}-${task.number}`,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Fehler beim Erstellen der Aufgabe:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Alle Aufgaben eines Projekts abrufen
router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT t.*, (p.key || '-' || t.number) AS key
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE t.project_id = $1
     ORDER BY t.column_id ASC, t.position ASC`,
    [req.params.projectId]
  );

  res.json(result.rows);
});

// Einzelne Aufgabe abrufen
router.get('/:taskId', async (req, res) => {
  const result = await pool.query(
    `SELECT t.*, (p.key || '-' || t.number) AS key
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     WHERE t.id = $1 AND t.project_id = $2`,
    [req.params.taskId, req.params.projectId]
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
  }

  res.json(result.rows[0]);
});

// Aufgabe bearbeiten und Änderungen protokollieren
router.patch('/:taskId', requireNotArchived, async (req, res) => {
  const { projectId, taskId } = req.params;

  const editableFields = [
    'title',
    'description',
    'column_id',
    'position',
    'assignee_id',
    'priority',
    'due_date',
  ];

  const loggedFields = [
    'title',
    'description',
    'column_id',
    'assignee_id',
    'priority',
    'due_date',
  ];

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const current = await client.query(
      `SELECT t.*, p.key AS project_key
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1 AND t.project_id = $2`,
      [taskId, projectId]
    );

    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const oldTask = current.rows[0];

    if ('title' in req.body && (!req.body.title || !req.body.title.trim())) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Titel darf nicht leer sein' });
    }

    if ('priority' in req.body && !VALID_PRIORITIES.includes(req.body.priority)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Ungültige Priorität' });
    }

    if ('due_date' in req.body && req.body.due_date !== null && req.body.due_date !== '') {
      const normalized = normalizeDueDate(req.body.due_date);

      if (!normalized) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'Ungültiges Fälligkeitsdatum' });
      }
    }

    if ('column_id' in req.body) {
      const colCheck = await client.query(
        `SELECT 1
         FROM board_columns
         WHERE id = $1 AND project_id = $2`,
        [req.body.column_id, projectId]
      );

      if (colCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Spalte gehört nicht zu diesem Projekt',
        });
      }
    }

    if ('assignee_id' in req.body && req.body.assignee_id !== null) {
      const memberCheck = await client.query(
        `SELECT 1
         FROM project_members
         WHERE project_id = $1 AND user_id = $2 AND active = TRUE`,
        [projectId, req.body.assignee_id]
      );

      if (memberCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Zugewiesene Person ist kein aktives Projektmitglied',
        });
      }
    }

    const setClauses = [];
    const values = [];
    const changes = [];

    for (const field of editableFields) {
      if (!(field in req.body)) continue;

      let newVal = req.body[field];

      if (field === 'title') {
        newVal = newVal.trim();
      }

      if (['description', 'assignee_id', 'due_date'].includes(field) && newVal === '') {
        newVal = null;
      }

      if (field === 'due_date') {
        newVal = normalizeDueDate(newVal);
      }

      values.push(newVal);
      setClauses.push(`${field} = $${values.length}`);

      if (loggedFields.includes(field)) {
        const oldNorm = normalizeValue(oldTask[field]);
        const newNorm = normalizeValue(newVal);

        if (oldNorm !== newNorm) {
          let type = 'field_updated';

          if (field === 'column_id') type = 'status_changed';
          if (field === 'assignee_id') type = 'assigned';

          changes.push({
            type,
            field,
            oldVal: oldNorm,
            newVal: newNorm,
          });
        }
      }
    }

    if (setClauses.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: 'Keine änderbaren Felder übergeben',
      });
    }

    values.push(taskId, projectId);

    const updated = await client.query(
      `UPDATE tasks
       SET ${setClauses.join(', ')}, updated_at = now()
       WHERE id = $${values.length - 1} AND project_id = $${values.length}
       RETURNING *`,
      values
    );

    for (const change of changes) {
      await logActivity(
        client,
        taskId,
        req.user.id,
        change.type,
        change.field,
        change.oldVal,
        change.newVal
      );

      // E06-US01-FR01: Benachrichtigung bei nachträglicher Zuweisung
      if (
        change.field === 'assignee_id' &&
        change.newVal &&
        String(change.newVal) !== String(req.user.id)
      ) {
        await createAssignmentNotification(
          client,
          updated.rows[0],
          oldTask.project_key,
          change.newVal,
          req.user
        );
      }
    }

    await client.query('COMMIT');

    res.json({
      ...updated.rows[0],
      key: `${oldTask.project_key}-${updated.rows[0].number}`,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Fehler beim Aktualisieren der Aufgabe:', err);
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Aufgabe löschen
router.delete('/:taskId', requireNotArchived, async (req, res) => {
  const result = await pool.query(
    'DELETE FROM tasks WHERE id = $1 AND project_id = $2 RETURNING id',
    [req.params.taskId, req.params.projectId]
  );

  if (result.rows.length === 0) {
    return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
  }

  res.json({ ok: true });
});

// Aktivitätshistorie chronologisch abrufen
router.get('/:taskId/activities', async (req, res) => {
  const exists = await pool.query(
    'SELECT id FROM tasks WHERE id = $1 AND project_id = $2',
    [req.params.taskId, req.params.projectId]
  );

  if (exists.rows.length === 0) {
    return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
  }

  const result = await pool.query(
    `SELECT a.*, u.name AS user_name
     FROM activities a
     JOIN users u ON u.id = a.user_id
     WHERE a.task_id = $1
     ORDER BY a.created_at ASC, a.id ASC`,
    [req.params.taskId]
  );

  res.json(result.rows);
});

module.exports = router;
