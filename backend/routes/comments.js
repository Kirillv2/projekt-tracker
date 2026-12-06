const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');
const { requireMember, requireNotArchived } = require('../middleware/project');
const { logActivity } = require('../utils/activity');

const router = express.Router({ mergeParams: true });
router.use(requireAuth);
router.use(requireMember);

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isMentioned(body, member) {
    const firstName = member.name.trim().split(/\s+/)[0];
    const tokens = [member.email, member.name.trim(), firstName].filter(Boolean);
    return tokens.some((token) => {
        const pattern = new RegExp(`(?:^|[\\s(])@${escapeRegex(token)}(?=$|[\\s.,!?:;)])`, 'i');
        return pattern.test(body);
    });
}

// E05-US01-FR01: Alle Kommentare einer Aufgabe chronologisch abrufen
router.get('/', async (req, res) => {
    const { projectId, taskId } = req.params;
    const exists = await pool.query(
        'SELECT id FROM tasks WHERE id = $1 AND project_id = $2',
        [taskId, projectId]
    );
    if (exists.rows.length === 0) {
        return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
    }

    const result = await pool.query(
        `SELECT c.*, u.name AS author_name, u.email AS author_email
     FROM comments c
     JOIN users u ON u.id = c.author_id
     WHERE c.task_id = $1
     ORDER BY c.created_at ASC, c.id ASC`,
        [taskId]
    );
    res.json(result.rows);
});

// E05-US01-FR01 + FR02: Kommentar erstellen und @Erwähnungen benachrichtigen
router.post('/', requireNotArchived, async (req, res) => {
    const { projectId, taskId } = req.params;
    const { body } = req.body;

    if (!body || !body.trim()) {
        return res.status(400).json({ error: 'Kommentartext ist Pflicht' });
    }

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const taskRes = await client.query(
            `SELECT t.id, (p.key || '-' || t.number) AS key
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1 AND t.project_id = $2`,
            [taskId, projectId]
        );
        if (taskRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Aufgabe nicht gefunden' });
        }
        const taskKey = taskRes.rows[0].key;

        const inserted = await client.query(
            `INSERT INTO comments (task_id, author_id, body)
       VALUES ($1, $2, $3)
       RETURNING *`,
            [taskId, req.user.id, body.trim()]
        );
        const comment = inserted.rows[0];

        await logActivity(client, taskId, req.user.id, 'comment_added', 'comment', null, body.trim());

        // Aktive Projektmitglieder prüfen und bei @Erwähnung benachrichtigen (E05-US01-FR02)
        const membersRes = await client.query(
            `SELECT u.id, u.name, u.email
       FROM project_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.project_id = $1 AND m.active = TRUE AND u.id <> $2`,
            [projectId, req.user.id]
        );

        const mentionedUserIds = [];
        for (const member of membersRes.rows) {
            if (isMentioned(body, member)) {
                mentionedUserIds.push(member.id);
                const msg = `${req.user.name} hat dich in ${taskKey} erwähnt: ${body.trim().slice(0, 120)}`;
                await client.query(
                    `INSERT INTO notifications (user_id, task_id, type, message)
           VALUES ($1, $2, 'mention', $3)`,
                    [member.id, taskId, msg]
                );
            }
        }

        await client.query('COMMIT');
        res.status(201).json({
            ...comment,
            author_name: req.user.name,
            mentioned_user_ids: mentionedUserIds,
        });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(500).json({ error: err.message });
    } finally {
        client.release();
    }
});

module.exports = router;