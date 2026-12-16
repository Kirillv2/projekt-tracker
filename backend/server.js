require('dotenv').config();
 
// Ohne .env (z. B. beim Prof) gibt es kein JWT_SECRET -> Standardwert nur für lokal
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = 'nur-lokal-dev-secret';
}
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const { startDueDateJob } = require('./dueDateJob');
 
const app = express();
app.use(cors());
app.use(express.json());
 
// Test-Route: prüft Server UND Datenbank
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT COUNT(*) FROM users');
    res.json({ status: 'ok', db: 'verbunden', users: result.rows[0].count });
  } catch (err) {
    res.status(500).json({ status: 'fehler', message: err.message });
  }
});
 
app.use('/api/auth', require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/projects/:projectId/tasks', require('./routes/tasks'));
app.use('/api/projects/:projectId/columns', require('./routes/columns')); // F-05
app.use('/api/projects/:projectId/tasks/:taskId/comments', require('./routes/comments'));
app.use('/api/projects/:projectId/tasks/:taskId/subtasks', require('./routes/subtasks'));
app.use('/api/projects/:projectId', require('./routes/labels'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/dashboard', require('./routes/dashboard'));
 
const PORT = process.env.PORT || 3000;
if (require.main === module) {
  startDueDateJob();
  app.listen(PORT, () => {
    console.log(`Server läuft auf http://localhost:${PORT}`);
  });
}
 
module.exports = app;