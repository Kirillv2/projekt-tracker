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

// E02-US02-FR02: Alle Labels eines Projekts abrufen
router.get('/labels', async (req, res) => {
    const result = await pool.query(
        'SELECT * FROM labels WHERE project_id = $1 ORDER BY name ASC',
        [req.params.projectId]
    );
    res.json(result.rows);
});

// E02-US02-FR02: Neues Label im Projekt anlegen
router.post('/labels', requireNotArchived, async (req, res) => {
    const { name, color } = req.body;
    if (!name || !name.trim()) {
        return res.status(400).json({ error: 'Label-Name ist Pflicht' });
    }

    try {
        const result = await pool.query(
            "INSERT INTO labels (project_id, name, color) VALUES ($1, $2, COALESCE($3, '#888888')) RETURNING *",
            [req.params.projectId, name.trim(), color || null]
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Label existiert in diesem Projekt bereits' });
        }
        res.status(500).json({ error: err.message });
    }
});

// E02-US02-FR02: Label aus Projekt löschen
router.delete('/labels/:labelId', requireNotArchived, async (req, res) => {
    const result = await pool.query(
        'DELETE FROM labels WHERE id = $1 AND project_id = $2 RETURNING id',
        [req.params.labelId, req.params.projectId]
    );
    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Label nicht gefunden' });
    }
    res.json({ ok: true });
});

// E02-US02-FR02: Alle Aufgaben mit einem bestimmten Label abrufen (Filter)
router.get('/labels/:labelId/tasks', async (req, res) => {
    const result = await pool.query(
        `SELECT t.*, (p.key || '-' || t.number) AS key
     FROM tasks t
     JOIN projects p ON p.id = t.project_id
     JOIN task_labels tl ON tl.task_id = t.id
     WHERE t.project_id = $1 AND tl.label_id = $2
     ORDER BY t.column_id ASC, t.position ASC`,
        [req.params.projectId, req.params.labelId]
    );
    res.json(result.rows);
});

// E02-US02-FR02: Labels einer Aufgabe abrufen
router.get('/tasks/:taskId/labels', async (req, res) => {
    const { projectId, taskId } = req.params;
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const result = await pool.query(
        `SELECT l.*
     FROM labels l
     JOIN task_labels tl ON tl.label_id = l.id
     WHERE tl.task_id = $1
     ORDER BY l.name ASC`,
        [taskId]
    );
    res.json(result.rows);
});

// E02-US02-FR02: Label an eine Aufgabe anhängen (per label_id oder frei per name)
router.post('/tasks/:taskId/labels', requireNotArchived, async (req, res) => {
    const { projectId, taskId } = req.params;
    const { label_id, name, color } = req.body;

    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    let label;
    if (label_id) {
        const found = await pool.query(
            'SELECT * FROM labels WHERE id = $1 AND project_id = $2',
            [label_id, projectId]
        );
        if (found.rows.length === 0) {
            return res.status(404).json({ error: 'Label gehört nicht zu diesem Projekt' });
        }
        label = found.rows[0];
    } else if (name && name.trim()) {
        const upsert = await pool.query(
            `INSERT INTO labels (project_id, name, color)
       VALUES ($1, $2, COALESCE($3, '#888888'))
       ON CONFLICT (project_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING *`,
            [projectId, name.trim(), color || null]
        );
        label = upsert.rows[0];
    } else {
        return res.status(400).json({ error: 'label_id oder name muss angegeben werden' });
    }

    await pool.query(
        'INSERT INTO task_labels (task_id, label_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [taskId, label.id]
    );

    await logActivity(pool, taskId, req.user.id, 'label_added', 'label', null, label.name);
    res.status(201).json(label);
});

// E02-US02-FR02: Label von einer Aufgabe entfernen
router.delete('/tasks/:taskId/labels/:labelId', requireNotArchived, async (req, res) => {
    const { projectId, taskId, labelId } = req.params;
    if (!(await ensureTaskInProject(projectId, taskId))) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const labelRes = await pool.query(
        'SELECT name FROM labels WHERE id = $1 AND project_id = $2',
        [labelId, projectId]
    );
    const removed = await pool.query(
        'DELETE FROM task_labels WHERE task_id = $1 AND label_id = $2 RETURNING label_id',
        [taskId, labelId]
    );
    if (removed.rows.length === 0) {
        return res.status(404).json({ error: 'Label ist dieser Aufgabe nicht zugeordnet' });
    }

    await logActivity(pool, taskId, req.user.id, 'label_removed', 'label', labelRes.rows[0]?.name || labelId, null);
    res.json({ ok: true });
});

module.exports = router;