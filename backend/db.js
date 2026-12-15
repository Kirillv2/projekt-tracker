require('dotenv').config();

// Vitest setzt automatisch VITEST=true → dann In-Memory-DB statt echtem Postgres
if (process.env.VITEST) {
  const fs = require('fs');
  const path = require('path');

  let ready;
  function getDb() {
    if (!ready) {
      ready = (async () => {
        const { PGlite } = await import('@electric-sql/pglite');
        const db = new PGlite();
        const schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
        await db.exec(schema);
        return db;
      })();
    }
    return ready;
  }

  // Antwort so umbauen, dass sie aussieht wie bei "pg"
  async function query(text, params) {
    const db = await getDb();
    const res = await db.query(text, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  }

  module.exports = {
    query,
    // für Transaktionen (BEGIN/COMMIT) mit pool.connect()
    connect: async () => ({ query, release: () => {} }),
    end: async () => {},
  };
} else {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  module.exports = pool;
}