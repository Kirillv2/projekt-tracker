
const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');
const { requireMember } = require('../middleware/project');

const router = express.Router();

router.use(requireAuth);

// E08-US01-FR01 + FR02: Dashboard-Kennzahlen eines Projekts
router.get('/:projectId', requireMember, async (req, res) => {
  try {
    const projectId = req.params.projectId;

    // Aufgaben nach Status-Spalte zählen
    const statusResult = await pool.query(
      `SELECT
         bc.name AS status,
         COUNT(t.id)::int AS count
       FROM board_columns bc
       LEFT JOIN tasks t
         ON t.column_id = bc.id
         AND t.project_id = bc.project_id
       WHERE bc.project_id = $1
       GROUP BY bc.id, bc.name, bc.position
       ORDER BY bc.position`,
      [projectId]
    );

    // Alle vier Prioritäten anzeigen, auch wenn keine Aufgabe vorhanden ist
    const priorityResult = await pool.query(
      `SELECT
         priorities.priority,
         COUNT(tasks.id)::int AS count
       FROM (
         VALUES
           ('kritisch'),
           ('hoch'),
           ('mittel'),
           ('niedrig')
       ) AS priorities(priority)
       LEFT JOIN tasks
         ON tasks.priority = priorities.priority
         AND tasks.project_id = $1
       GROUP BY priorities.priority
       ORDER BY CASE priorities.priority
         WHEN 'kritisch' THEN 1
         WHEN 'hoch' THEN 2
         WHEN 'mittel' THEN 3
         WHEN 'niedrig' THEN 4
       END`,
      [projectId]
    );

    // Gesamtzahl und überfällige Aufgaben zählen
    const summaryResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total_tasks,
         COUNT(*) FILTER (
           WHERE t.due_date < CURRENT_DATE
             AND LOWER(TRIM(bc.name)) <> 'erledigt'
         )::int AS overdue_tasks,
         COUNT(*) FILTER (
           WHERE LOWER(TRIM(bc.name)) = 'erledigt'
         )::int AS completed_tasks
       FROM tasks t
       JOIN board_columns bc
         ON bc.id = t.column_id
         AND bc.project_id = t.project_id
       WHERE t.project_id = $1`,
      [projectId]
    );

    const summary = summaryResult.rows[0];

    res.json({
      totalTasks: summary.total_tasks,
      overdueTasks: summary.overdue_tasks,
      completedTasks: summary.completed_tasks,
      openTasks: summary.total_tasks - summary.completed_tasks,
      byStatus: statusResult.rows,
      byPriority: priorityResult.rows
    });
  } catch (err) {
    console.error('Fehler beim Laden des Dashboards:', err);
    res.status(500).json({
      error: 'Dashboard konnte nicht geladen werden'
    });
  }
});

// E08-US01-FR03: Aufgaben eines Projekts als CSV exportieren
router.get('/:projectId/export.csv', requireMember, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         t.number,
         t.title,
         bc.name AS status,
         t.priority,
         u.name AS assignee,
         t.due_date
       FROM tasks t
       JOIN board_columns bc
         ON bc.id = t.column_id
         AND bc.project_id = t.project_id
       LEFT JOIN users u ON u.id = t.assignee_id
       WHERE t.project_id = $1
       ORDER BY t.number`,
      [req.params.projectId]
    );

    // CSV-Werte sicher in Anführungszeichen setzen
    const csvValue = (value) => {
      if (value === null || value === undefined) {
        return '""';
      }

      let text = String(value);

      // Schutz vor ausführbaren Tabellenkalkulations-Formeln
      if (/^[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const header = [
      'Aufgabennummer',
      'Titel',
      'Status',
      'Priorität',
      'Zugewiesen an',
      'Fälligkeitsdatum'
    ];

    const lines = [
      header.map(csvValue).join(';'),
      ...result.rows.map(task => [
        task.number,
        task.title,
        task.status,
        task.priority,
        task.assignee,
        task.due_date
      ].map(csvValue).join(';'))
    ];

    const csv = '\uFEFF' + lines.join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="projekt-${req.params.projectId}-aufgaben.csv"`
    );

    res.send(csv);
  } catch (err) {
    console.error('Fehler beim CSV-Export:', err);
    res.status(500).json({
      error: 'CSV-Export fehlgeschlagen'
    });
  }
});

module.exports = router;
