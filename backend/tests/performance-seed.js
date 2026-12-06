
require('dotenv').config();
const pool = require('../db');

async function createPerformanceData() {
  try {
    // Demo-Projekt und Benutzer suchen
    const projectResult = await pool.query(
      `SELECT p.id, u.id AS user_id
       FROM projects p
       JOIN users u ON u.id = p.owner_id
       WHERE p.key = 'DEMO'`
    );

    if (projectResult.rows.length === 0) {
      throw new Error('Demo-Projekt nicht gefunden. Bitte zuerst npm run seed ausführen.');
    }

    const projectId = projectResult.rows[0].id;
    const userId = projectResult.rows[0].user_id;

    // Vorhandene Board-Spalten laden
    const columnsResult = await pool.query(
      `SELECT id, name
       FROM board_columns
       WHERE project_id = $1
       ORDER BY position`,
      [projectId]
    );

    if (columnsResult.rows.length === 0) {
      throw new Error('Keine Board-Spalten gefunden.');
    }

    // Bereits vorhandene Performance-Testaufgaben entfernen
    await pool.query(
      `DELETE FROM tasks
       WHERE project_id = $1
         AND title LIKE 'PERF-TEST-%'`,
      [projectId]
    );

    const priorities = ['niedrig', 'mittel', 'hoch', 'kritisch'];
    const tasksPerColumn = 500;
    let taskNumber = 0;

    // Viele Aufgaben gleichmäßig auf die Spalten verteilen
    for (const column of columnsResult.rows) {
      for (let i = 1; i <= tasksPerColumn; i++) {
        taskNumber++;

        const priority = priorities[i % priorities.length];

        await pool.query(
          `INSERT INTO tasks
            (project_id, number, title, column_id, position,
             assignee_id, priority, due_date, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_DATE + 7, $8)`,
          [
            projectId,
            taskNumber,
            `PERF-TEST-${taskNumber}`,
            column.id,
            i,
            userId,
            priority,
            userId
          ]
        );
      }
    }

    console.log(`${taskNumber} Performance-Testaufgaben wurden angelegt.`);
  } catch (error) {
    console.error('Fehler beim Erstellen der Performance-Testdaten:', error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

createPerformanceData();
