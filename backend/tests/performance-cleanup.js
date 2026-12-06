
require('dotenv').config();
const pool = require('../db');

async function cleanupPerformanceData() {
  try {
    const result = await pool.query(
      `DELETE FROM tasks
       WHERE title LIKE 'PERF-TEST-%'
       RETURNING id`
    );

    console.log(`${result.rowCount} Performance-Testaufgaben wurden entfernt.`);
  } catch (error) {
    console.error('Fehler beim Entfernen der Performance-Testdaten:', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

cleanupPerformanceData();
