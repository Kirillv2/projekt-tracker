require('dotenv').config();
const fs = require('fs');
const path = require('path');
 
// Welche Datenbank wird benutzt?
// 1. Tests (Vitest setzt VITEST=true)  -> PGlite nur im Arbeitsspeicher
// 2. DATABASE_URL gesetzt (z. B. .env)  -> echtes PostgreSQL wie bisher
// 3. sonst (z. B. beim Prof ohne .env)  -> PGlite als Datei in backend/.pglite-data
//    -> kein PostgreSQL, kein pgAdmin, keine .env nötig
const imTest = Boolean(process.env.VITEST);
 
if (imTest || !process.env.DATABASE_URL) {
  const datenOrdner = path.join(__dirname, '.pglite-data');
 
  // Antwort von PGlite so umbauen, dass sie aussieht wie bei "pg"
  const adapter = (db) => async (text, params) => {
    const res = await db.query(text, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  };
 
  let ready;
  function getDb() {
    if (!ready) {
      ready = (async () => {
        const { PGlite } = await import('@electric-sql/pglite');
        const db = imTest ? new PGlite() : new PGlite(datenOrdner);
 
        // Beim allerersten Start: Tabellen anlegen (und außerhalb der Tests Testkonten säen)
        const check = await db.query("SELECT to_regclass('public.users') AS tabelle");
        if (!check.rows[0].tabelle) {
          const schema = fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8');
          await db.exec(schema);
          if (!imTest) {
            const { seed } = require('./db/seed');
            await seed({ query: adapter(db) });
            console.log('Eingebaute Datenbank neu angelegt (backend/.pglite-data) ✅');
          }
        }
 
        if (!imTest) {
          // Datenbank beim Beenden (Strg+C) sauber schließen
          const schliessen = async () => {
            try { await db.close(); } catch { /* egal */ }
            process.exit(0);
          };
          process.once('SIGINT', schliessen);
          process.once('SIGTERM', schliessen);
        }
        return db;
      })();
    }
    return ready;
  }
 
  async function query(text, params) {
    const db = await getDb();
    return adapter(db)(text, params);
  }
 
  if (!imTest) {
    console.log('Keine DATABASE_URL gefunden -> nutze eingebaute Datenbank (PGlite), kein PostgreSQL nötig.');
  }
 
  module.exports = {
    query,
    // für Transaktionen (BEGIN/COMMIT) mit pool.connect()
    connect: async () => ({ query, release: () => {} }),
    // im Test nichts tun, sonst Datenbank schließen (z. B. nach "npm run seed")
    end: async () => {
      if (!imTest && ready) {
        const db = await ready;
        await db.close();
      }
    },
  };
} else {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  module.exports = pool;
}
 