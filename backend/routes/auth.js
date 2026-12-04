const express = require('express');
const bcrypt = require('bcrypt');
const pool = require('../db');

const router = express.Router();

// E07: Registrieren
router.post('/register', async (req, res) => {
  const { email, name, password } = req.body;

  // 1. Prüfen, ob alles ausgefüllt ist
  if (!email || !name || !password) {
    return res.status(400).json({ error: 'E-Mail, Name und Passwort sind Pflicht' });
  }

  try {
    // 2. Passwort hashen (nie im Klartext speichern!)
    const hash = await bcrypt.hash(password, 10);

    // 3. In die Datenbank schreiben
    const result = await pool.query(
      'INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, name, hash]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    // E-Mail gibt es schon
    if (err.code === '23505') {
      return res.status(409).json({ error: 'E-Mail ist bereits registriert' });
    }
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;