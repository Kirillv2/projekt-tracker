/*
 * Spalten-Logik (F-05).
 *
 * Spalten kommen jetzt aus dem Backend: GET /projects/:id/columns -> [{ id, name, position, wip_limit }].
 * Anlegen/Umbenennen/WIP-Limit/Reihenfolge/Löschen laufen über die Spalten-Routen (backend/routes/columns.js).
 * Dadurch sieht jede Sitzung (auch ein zweiter Browser) dieselben Spalten. Kein localStorage mehr.
 *
 * Die UI arbeitet weiter mit Objekten der Form { key, serverId, name, wipLimit }.
 */
 
// Backend-Spalten in das Format der UI umwandeln
export function toColumns(serverColumns) {
  return [...serverColumns]
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map((c) => ({
      key: `col-${c.id}`,
      serverId: c.id,
      name: c.name,
      wipLimit: c.wip_limit ?? null,
    }));
}
 
// Aufgaben nach column_id auf die Spalten verteilen (innerhalb der Spalte nach position)
export function groupTasks(columns, tasks) {
  const groups = {};
  columns.forEach((c) => { groups[c.key] = []; });
  if (columns.length === 0) return groups;
 
  const sorted = [...tasks].sort((a, b) => a.position - b.position || a.id - b.id);
  for (const t of sorted) {
    const col = columns.find((c) => c.serverId === t.column_id) || columns[0];
    groups[col.key].push(t);
  }
  return groups;
}
 
// Status-Kategorie einer Spalte für Dashboard-Zahlen: erste = offen, letzte = erledigt, dazwischen = in Bearbeitung
export function columnStage(columns, key) {
  const i = columns.findIndex((c) => c.key === key);
  if (i < 0) return 'open';
  if (columns.length === 1) return 'open';
  if (i === columns.length - 1) return 'done';
  if (i === 0) return 'open';
  return 'progress';
}
 