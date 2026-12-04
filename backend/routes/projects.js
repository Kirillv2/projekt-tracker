const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');
const { requireMember, requireOwner, requireNotArchived } = require('../middleware/project');

const router = express.Router();
router.use(requireAuth); // alle Projekt-Routen nur mit Login (E07-US01-FR02)

// E01-US01-FR01 + FR02: Projekt anlegen
router.post('/', async (req, res) => {
  const { name, key, description } = req.body;
  if (!name || !key) {
    return res.status(400).json({ error: 'Name und Kürzel sind Pflicht' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN'); // alles oder nichts

    // 1. Projekt anlegen
    const p = await client.query(
      'INSERT INTO projects (name, key, description, owner_id) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, key.toUpperCase(), description || null, req.user.id]
    );
    const project = p.rows[0];

    // 2. Ersteller wird Projektleitung
    await client.query(
      "INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner')",
      [project.id, req.user.id]
    );

    // 3. Standard-Spalten
    const spalten = ['To Do', 'In Arbeit', 'Erledigt'];
    for (let i = 0; i < spalten.length; i++) {
      await client.query(
        'INSERT INTO board_columns (project_id, name, position) VALUES ($1, $2, $3)',
        [project.id, spalten[i], i]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(project);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Kürzel ist schon vergeben' });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Meine Projekte anzeigen (nur wo ich aktives Mitglied bin)
router.get('/', async (req, res) => {
  const result = await pool.query(
    `SELECT p.*, m.role FROM projects p
     JOIN project_members m ON m.project_id = p.id
     WHERE m.user_id = $1 AND m.active = TRUE
     ORDER BY p.created_at DESC`,
    [req.user.id]
  );
  res.json(result.rows);
});

// Ein Projekt ansehen (nur Mitglieder)
router.get('/:projectId', requireMember, async (req, res) => {
  const result = await pool.query('SELECT * FROM projects WHERE id = $1', [req.params.projectId]);
  res.json({ ...result.rows[0], role: req.membership.role });
});

// E01-US01-FR03: Name/Beschreibung bearbeiten (nur Projektleitung, nicht archiviert)
router.patch('/:projectId', requireOwner, requireNotArchived, async (req, res) => {
  const { name, description } = req.body;
  const result = await pool.query(
    `UPDATE projects SET name = COALESCE($1, name), description = COALESCE($2, description)
     WHERE id = $3 RETURNING *`,
    [name, description, req.params.projectId]
  );
  res.json(result.rows[0]);
});

// E01-US01-FR03: Archivieren (nur Projektleitung)
router.post('/:projectId/archive', requireOwner, async (req, res) => {
  const result = await pool.query(
    'UPDATE projects SET archived = TRUE WHERE id = $1 RETURNING *',
    [req.params.projectId]
  );
  res.json(result.rows[0]);
});

// Mitglieder anzeigen (alle Mitglieder dürfen das sehen)
router.get('/:projectId/members', requireMember, async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, m.role, m.active FROM project_members m
     JOIN users u ON u.id = m.user_id
     WHERE m.project_id = $1 ORDER BY m.joined_at`,
    [req.params.projectId]
  );
  res.json(result.rows);
});

// E01-US02-FR01: Mitglied hinzufügen (nur Projektleitung)
router.post('/:projectId/members', requireOwner, requireNotArchived, async (req, res) => {
  const { email } = req.body;
  const u = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (u.rows.length === 0) {
    return res.status(404).json({ error: 'Nutzer nicht gefunden' });
  }
  // Falls früher entfernt: wieder aktivieren
  await pool.query(
    `INSERT INTO project_members (project_id, user_id) VALUES ($1, $2)
     ON CONFLICT (project_id, user_id) DO UPDATE SET active = TRUE`,
    [req.params.projectId, u.rows[0].id]
  );
  res.status(201).json({ ok: true });
});

// E01-US02-FR01 + FR03: Mitglied entfernen = als "nicht mehr im Projekt" markieren
router.delete('/:projectId/members/:userId', requireOwner, requireNotArchived, async (req, res) => {
  if (Number(req.params.userId) === req.user.id) {
    return res.status(400).json({ error: 'Projektleitung kann sich nicht selbst entfernen' });
  }
  await pool.query(
    'UPDATE project_members SET active = FALSE WHERE project_id = $1 AND user_id = $2',
    [req.params.projectId, req.params.userId]
  );
  res.json({ ok: true });
});

module.exports = router;