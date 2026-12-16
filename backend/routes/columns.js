const express = require('express');
const pool = require('../db');
const requireAuth = require('../middleware/auth');
const { requireMember, requireOwner, requireNotArchived } = require('../middleware/project');
 
// F-05: Board-Spalten liegen jetzt in der DB (Tabelle board_columns) statt im localStorage
const router = express.Router({ mergeParams: true }); // mergeParams: damit :projectId ankommt
router.use(requireAuth);
 
const FELDER = 'id, name, position, wip_limit';
 
// WIP-Limit prüfen: leer/null = kein Limit, sonst ganze Zahl ab 1
function pruefeWipLimit(wert) {
  if (wert === null || wert === undefined || wert === '') return { ok: true, wert: null };
  const zahl = Number(wert);
  if (!Number.isInteger(zahl) || zahl < 1) return { ok: false };
  return { ok: true, wert: zahl };
}
 
// Name prüfen: Pflicht, höchstens 50 Zeichen (wie VARCHAR(50) in schema.sql)
function pruefeName(name) {
  if (typeof name !== 'string' || !name.trim()) return { ok: false, fehler: 'Name ist ein Pflichtfeld' };
  if (name.trim().length > 50) return { ok: false, fehler: 'Name darf höchstens 50 Zeichen lang sein' };
  return { ok: true, wert: name.trim() };
}
 
// Spalte dieses Projekts laden (oder null)
async function ladeSpalte(projectId, columnId) {
  const result = await pool.query(
    `SELECT ${FELDER} FROM board_columns WHERE id = $1 AND project_id = $2`,
    [columnId, projectId]
  );
  return result.rows[0] || null;
}
 
// E03-US01-FR01: Spalten eines Projekts in Reihenfolge (alle Mitglieder)
router.get('/', requireMember, async (req, res) => {
  const result = await pool.query(
    `SELECT ${FELDER} FROM board_columns WHERE project_id = $1 ORDER BY position, id`,
    [req.params.projectId]
  );
  res.json(result.rows);
});
 
// E03-US01-FR02: Spalte anlegen (nur Projektleitung), kommt ans Ende
router.post('/', requireOwner, requireNotArchived, async (req, res) => {
  const name = pruefeName(req.body.name);
  if (!name.ok) return res.status(400).json({ error: name.fehler });
 
  const wip = pruefeWipLimit(req.body.wip_limit);
  if (!wip.ok) return res.status(400).json({ error: 'WIP-Limit muss eine ganze Zahl ab 1 sein' });
 
  const result = await pool.query(
    `INSERT INTO board_columns (project_id, name, position, wip_limit)
     VALUES ($1, $2,
       (SELECT COALESCE(MAX(position), -1) + 1 FROM board_columns WHERE project_id = $1),
       $3)
     RETURNING ${FELDER}`,
    [req.params.projectId, name.wert, wip.wert]
  );
  res.status(201).json(result.rows[0]);
});
 
// E03-US01-FR02 + E03-US01-FR03: umbenennen, WIP-Limit setzen, Position ändern (nur Projektleitung)
router.patch('/:columnId', requireOwner, requireNotArchived, async (req, res) => {
  const spalte = await ladeSpalte(req.params.projectId, req.params.columnId);
  if (!spalte) return res.status(404).json({ error: 'Spalte nicht gefunden' });
 
  let neuerName = spalte.name;
  if ('name' in req.body) {
    const name = pruefeName(req.body.name);
    if (!name.ok) return res.status(400).json({ error: name.fehler });
    neuerName = name.wert;
  }
 
  let neuesLimit = spalte.wip_limit;
  if ('wip_limit' in req.body) {
    const wip = pruefeWipLimit(req.body.wip_limit);
    if (!wip.ok) return res.status(400).json({ error: 'WIP-Limit muss eine ganze Zahl ab 1 sein' });
    neuesLimit = wip.wert;
  }
 
  let neuePosition = spalte.position;
  if ('position' in req.body) {
    const pos = Number(req.body.position);
    if (!Number.isInteger(pos) || pos < 0) return res.status(400).json({ error: 'Ungültige Position' });
    neuePosition = pos;
  }
 
  const result = await pool.query(
    `UPDATE board_columns SET name = $1, wip_limit = $2, position = $3
     WHERE id = $4 RETURNING ${FELDER}`,
    [neuerName, neuesLimit, neuePosition, spalte.id]
  );
  res.json(result.rows[0]);
});
 
// E03-US01-FR02: Spalte löschen (nur Projektleitung, nur leere Spalten, nie die letzte)
router.delete('/:columnId', requireOwner, requireNotArchived, async (req, res) => {
  const spalte = await ladeSpalte(req.params.projectId, req.params.columnId);
  if (!spalte) return res.status(404).json({ error: 'Spalte nicht gefunden' });
 
  const aufgaben = await pool.query('SELECT COUNT(*)::int AS anzahl FROM tasks WHERE column_id = $1', [spalte.id]);
  if (aufgaben.rows[0].anzahl > 0) {
    return res.status(409).json({ error: 'Spalte enthält noch Aufgaben – bitte vorher verschieben' });
  }
 
  const spalten = await pool.query('SELECT COUNT(*)::int AS anzahl FROM board_columns WHERE project_id = $1', [req.params.projectId]);
  if (spalten.rows[0].anzahl <= 1) {
    return res.status(400).json({ error: 'Die letzte Spalte kann nicht gelöscht werden' });
  }
 
  await pool.query('DELETE FROM board_columns WHERE id = $1', [spalte.id]);
  res.json({ ok: true });
});
 
module.exports = router;
 