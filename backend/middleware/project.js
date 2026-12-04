const pool = require('../db');

// Lädt die Mitgliedschaft für :projectId und setzt req.membership
async function loadMembership(req, res, next) {
  const projectId = req.params.projectId;
  const result = await pool.query(
    `SELECT m.role, p.archived FROM project_members m
     JOIN projects p ON p.id = m.project_id
     WHERE m.project_id = $1 AND m.user_id = $2 AND m.active = TRUE`,
    [projectId, req.user.id]
  );
  if (result.rows.length === 0) {
    // E07-US02-FR01: Nicht-Mitglied sieht nichts
    return res.status(403).json({ error: 'Kein Mitglied dieses Projekts' });
  }
  req.membership = result.rows[0];
  next();
}

// E07-US02-FR01: nur Mitglieder
const requireMember = loadMembership;

// E07-US02-FR02: nur Projektleitung
function requireOwner(req, res, next) {
  loadMembership(req, res, () => {
    if (req.membership.role !== 'owner') {
      return res.status(403).json({ error: 'Nur die Projektleitung darf das' });
    }
    next();
  });
}

// E01-US01-FR03: archivierte Projekte sind schreibgeschützt
function requireNotArchived(req, res, next) {
  if (req.membership.archived) {
    return res.status(403).json({ error: 'Projekt ist archiviert' });
  }
  next();
}

module.exports = { requireMember, requireOwner, requireNotArchived };