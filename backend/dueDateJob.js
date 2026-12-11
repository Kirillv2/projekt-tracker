
const cron = require('node-cron');
const pool = require('./db');

// Prüft Aufgaben auf baldige und bereits überschrittene Fälligkeiten
async function checkDueDates() {
  try {
    console.log('Fälligkeitsprüfung gestartet...');

    const result = await pool.query(`
      SELECT
        t.id AS task_id,
        t.number AS task_number,
        t.title,
        t.due_date,
        t.assignee_id,
        p.key AS project_key,
        CASE
          WHEN t.due_date < CURRENT_DATE THEN 'overdue'
          ELSE 'due_soon'
        END AS notification_type
      FROM tasks t
      JOIN projects p ON p.id = t.project_id
      JOIN board_columns bc ON bc.id = t.column_id
      WHERE t.assignee_id IS NOT NULL
        AND t.due_date IS NOT NULL
        AND LOWER(TRIM(bc.name)) <> 'erledigt'
        AND (
          t.due_date = CURRENT_DATE + INTERVAL '1 day'
          OR t.due_date < CURRENT_DATE
        )
    `);

    for (const task of result.rows) {
      const type = task.notification_type;

      const message = type === 'overdue'
        ? `Die Aufgabe ${task.project_key}-${task.task_number} ist überfällig: ${task.title}`
        : `Die Aufgabe ${task.project_key}-${task.task_number} ist morgen fällig: ${task.title}`;

      await pool.query(
        `INSERT INTO notifications
          (user_id, task_id, type, message, notify_date)
         VALUES ($1, $2, $3, $4, CURRENT_DATE)
         ON CONFLICT DO NOTHING`,
        [task.assignee_id, task.task_id, type, message]
      );
    }

    console.log(`${result.rows.length} fällige Aufgaben geprüft.`);
  } catch (err) {
    console.error('Fehler bei der Fälligkeitsprüfung:', err);
    throw err;
  }
}

// Tägliche Prüfung um Mitternacht
function startDueDateJob() {
  cron.schedule('0 0 * * *', () => {
    checkDueDates().catch((err) => {
      console.error('Tägliche Fälligkeitsprüfung fehlgeschlagen:', err);
    });
  }, {
    timezone: 'Europe/Berlin'
  });

  console.log('Tägliche Fälligkeitsprüfung eingerichtet.');

  // Einmal direkt beim Start des Backends prüfen
  checkDueDates().catch((err) => {
    console.error('Fälligkeitsprüfung beim Start fehlgeschlagen:', err);
  });
}

module.exports = { checkDueDates, startDueDateJob };
