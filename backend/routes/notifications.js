
const express = require('express');
const router = express.Router();
const pool = require('../db');
const requireAuth = require('../middleware/auth');

// Alle Benachrichtigungen des eingeloggten Benutzers abrufen
router.get('/', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, task_id, type, message, is_read, created_at, notify_date
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('Fehler beim Laden der Benachrichtigungen:', err);
    res.status(500).json({ error: 'Benachrichtigungen konnten nicht geladen werden' });
  }
});

// Eine Benachrichtigung als gelesen oder ungelesen markieren
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const { is_read } = req.body;

    if (typeof is_read !== 'boolean') {
      return res.status(400).json({
        error: 'is_read muss true oder false sein'
      });
    }

    const result = await pool.query(
      `UPDATE notifications
       SET is_read = $1
       WHERE id = $2 AND user_id = $3
       RETURNING id, task_id, type, message, is_read, created_at, notify_date`,
      [is_read, req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Benachrichtigung nicht gefunden'
      });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('Fehler beim Aktualisieren der Benachrichtigung:', err);
    res.status(500).json({
      error: 'Benachrichtigung konnte nicht aktualisiert werden'
    });
  }
});

module.exports = router;
