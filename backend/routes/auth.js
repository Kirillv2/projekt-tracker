const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const requireAuth = require('../middleware/auth');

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

// E07: Login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'E-Mail und Passwort sind Pflicht' });
  }

  try {
    // 1. Nutzer suchen
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];

    // 2. Passwort prüfen (gleiche Meldung, egal was falsch ist, das ist sicherer)
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'E-Mail oder Passwort falsch' });
    }

    // 3. Token erstellen (8 Stunden gültig)
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Wer bin ich? (nur mit Token)
router.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

module.exports = router;