const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');
const { requireMember, requireNotArchived } = require('../middleware/project');
const { logActivity } = require('../utils/activity');

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
router.use(requireMember);

async function ensureTaskInProject(projectId, taskId) {
    const res = await pool.query(
        'SELECT id FROM tasks WHERE id = $1 AND project_id = $2',
        [taskId, projectId]
    );
    return res.rows.length > 0;
}

// E02-US02-FR01: Alle Unteraufgaben einer Aufgabe abrufen
router.get('/', async (req, res) => {
    const { projectId, taskId } = req.params;
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const result = await pool.query(
        'SELECT * FROM subtasks WHERE task_id = $1 ORDER BY position ASC, id ASC',
        [taskId]
    );
    res.json(result.rows);
});

// E02-US02-FR01: Unteraufgabe (Checklisten-Eintrag) anlegen
router.post('/', requireNotArchived, async (req, res) => {
    const { projectId, taskId } = req.params;
    const { title } = req.body;

    if (!title || !title.trim()) {
        return res.status(400).json({ error: 'Titel der Unteraufgabe ist Pflicht' });
    }
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const pos = await pool.query(
        'SELECT COALESCE(MAX(position), -1) + 1 AS next_pos FROM subtasks WHERE task_id = $1',
        [taskId]
    );

    const inserted = await pool.query(
        'INSERT INTO subtasks (task_id, title, position) VALUES ($1, $2, $3) RETURNING *',
        [taskId, title.trim(), pos.rows[0].next_pos]
    );

    await logActivity(pool, taskId, req.user.id, 'subtask_added', 'subtask', null, title.trim());
    res.status(201).json(inserted.rows[0]);
});

// E02-US02-FR01: Unteraufgabe bearbeiten oder abhaken (done: true/false)
router.patch('/:subtaskId', requireNotArchived, async (req, res) => {
    const { projectId, taskId, subtaskId } = req.params;
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const current = await pool.query(
        'SELECT * FROM subtasks WHERE id = $1 AND task_id = $2',
        [subtaskId, taskId]
    );
    if (current.rows.length === 0) {
        return res.status(404).json({ error: 'Unteraufgabe nicht gefunden' });
    }
    const oldSubtask = current.rows[0];

    const { title, done, position } = req.body;
    if (title !== undefined && (!title || !title.trim())) {
        return res.status(400).json({ error: 'Titel darf nicht leer sein' });
    }
    if (done !== undefined && typeof done !== 'boolean') {
        return res.status(400).json({ error: 'done muss true oder false sein' });
    }

    const updated = await pool.query(
        `UPDATE subtasks
     SET title = COALESCE($1, title),
         done = COALESCE($2, done),
         position = COALESCE($3, position)
     WHERE id = $4 AND task_id = $5
     RETURNING *`,
        [
            title !== undefined ? title.trim() : null,
            done !== undefined ? done : null,
            position !== undefined ? position : null,
            subtaskId,
            taskId,
        ]
    );

    if (done !== undefined && done !== oldSubtask.done) {
        await logActivity(pool, taskId, req.user.id, 'subtask_toggled', oldSubtask.title, oldSubtask.done, done);
    }

    res.json(updated.rows[0]);
});

// E02-US02-FR01: Unteraufgabe löschen
router.delete('/:subtaskId', requireNotArchived, async (req, res) => {
    const { projectId, taskId, subtaskId } = req.params;
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const deleted = await pool.query(
        'DELETE FROM subtasks WHERE id = $1 AND task_id = $2 RETURNING *',
        [subtaskId, taskId]
    );
    if (deleted.rows.length === 0) {
        return res.status(404).json({ error: 'Unteraufgabe nicht gefunden' });
    }

    await logActivity(pool, taskId, req.user.id, 'subtask_deleted', 'subtask', deleted.rows[0].title, null);
    res.json({ ok: true });
});

module.exports = router;