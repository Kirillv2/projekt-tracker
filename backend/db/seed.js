const bcrypt = require('bcryptjs');
 
const konten = [
  { email: 'leitung@test.de', name: 'Lena Leitung', password: 'Test1234!' },
  { email: 'mitglied@test.de', name: 'Max Mitglied', password: 'Test1234!' },
  { email: 'gast@test.de', name: 'Gina Gast', password: 'Test1234!' },
];
 
// pool = alles mit einer query()-Funktion (pg Pool oder eingebaute PGlite-DB)
async function seed(pool) {
  const ids = [];
  for (const k of konten) {
    const hash = await bcrypt.hash(k.password, 10);
    const r = await pool.query(
      `INSERT INTO users (email, name, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT (email) DO UPDATE SET password_hash = $3
       RETURNING id`,
      [k.email, k.name, hash]
    );
    ids.push(r.rows[0].id);
  }
 
  // Demo-Projekt: Lena leitet, Max ist Mitglied, Gina ist nicht dabei
  const p = await pool.query(
    `INSERT INTO projects (name, key, description, owner_id)
     VALUES ('Demo-Projekt', 'DEMO', 'Zum Ausprobieren', $1)
     ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name
     RETURNING id`,
    [ids[0]]
  );
  const projectId = p.rows[0].id;
 
  await pool.query(
    `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'member')
     ON CONFLICT DO NOTHING`,
    [projectId, ids[0], ids[1]]
  );
 
  const spalten = ['To Do', 'In Arbeit', 'Erledigt'];
  const vorhanden = await pool.query('SELECT 1 FROM board_columns WHERE project_id = $1', [projectId]);
  if (vorhanden.rows.length === 0) {
    for (let i = 0; i < spalten.length; i++) {
      await pool.query(
        'INSERT INTO board_columns (project_id, name, position) VALUES ($1, $2, $3)',
        [projectId, spalten[i], i]
      );
    }
  }
 
  console.log('Testkonten und Demo-Projekt angelegt ✅');
}
 
module.exports = { seed };
 
// Direkt gestartet mit "npm run seed"
if (require.main === module) {
  require('dotenv').config();
  const pool = require('../db');
  seed(pool).then(() => pool.end());
}
 