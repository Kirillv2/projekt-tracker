const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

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

module.exports = router;