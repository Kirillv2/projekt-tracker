/*
 * Spalten-Logik.
 *
 * Das Backend hat KEINEN Endpunkt, der Board-Spalten (id, name, position, wip_limit) liefert,
 * und keinen zum Anlegen/Umbenennen/Löschen/Sortieren. Bekannt sind nur:
 *   - tasks[].column_id          (aus GET /projects/:id/tasks)
 *   - /dashboard/:id -> byStatus [{ status: <Spaltenname>, count }] in Spaltenreihenfolge
 *
 * Übergangslösung:
 *   1. Server-Spalten werden aus byStatus (Namen/Reihenfolge) und den column_ids der Aufgaben rekonstruiert.
 *      Leere Spalten haben keine bekannte id -> sie wird aus einem lokalen Cache oder dem Nachbar-Muster geschätzt
 *      (das Backend prüft bei PATCH ohnehin, dass die Spalte zum Projekt gehört).
 *   2. Verwaltung (umbenennen, WIP-Limit, Reihenfolge, ausblenden, eigene Spalten) wird je Projekt im
 *      localStorage gespeichert. Aufgaben in rein lokalen Spalten werden lokal zugeordnet.
 *
 * Sobald das Backend Spalten-Endpunkte hat, müssen nur inferServerColumns/buildColumns durch API-Aufrufe
 * ersetzt werden – die UI arbeitet ausschließlich mit dem Ergebnis von buildColumns/groupTasks.
 */

const STORAGE_PREFIX = 'pt-board-layout:';

const emptyLayout = () => ({
  order: [],
  overrides: {},
  localColumns: {},
  hidden: [],
  localTasks: {},
  serverIds: [],
});

export function loadLayout(projectId) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + projectId);
    return { ...emptyLayout(), ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return emptyLayout();
  }
}

export function saveLayout(projectId, layout) {
  try {
    localStorage.setItem(STORAGE_PREFIX + projectId, JSON.stringify(layout));
  } catch {
    /* localStorage nicht verfügbar – Layout bleibt nur für diese Sitzung */
  }
}

export function inferServerColumns(tasks, byStatus, cachedIds = []) {
  const counts = new Map();
  for (const t of tasks) counts.set(t.column_id, (counts.get(t.column_id) || 0) + 1);
  const taskColumnIds = [...counts.keys()].sort((a, b) => a - b);

  const ids = byStatus.map(() => null);
  const guessed = byStatus.map(() => false);
  const withTasks = byStatus.map((s, i) => i).filter((i) => byStatus[i].count > 0);
  let uncertain = false;

  if (withTasks.length === taskColumnIds.length) {
    withTasks.forEach((idx, n) => {
      ids[idx] = taskColumnIds[n];
      if (counts.get(taskColumnIds[n]) !== byStatus[idx].count) uncertain = true;
    });
  } else if (tasks.length > 0) {
    uncertain = true;
  }

  const used = () => new Set(ids.filter((v) => v != null));
  const certain = ids.map((v) => v != null);

  byStatus.forEach((_, i) => {
    if (ids[i] != null) return;
    const cached = cachedIds[i];
    if (cached != null && !used().has(cached)) {
      ids[i] = cached;
    }
  });

  byStatus.forEach((_, i) => {
    if (ids[i] != null) return;
    let prev = -1;
    let next = -1;
    for (let j = i - 1; j >= 0; j--) if (ids[j] != null) { prev = j; break; }
    for (let j = i + 1; j < ids.length; j++) if (ids[j] != null) { next = j; break; }
    let candidate = null;
    if (prev >= 0) candidate = ids[prev] + (i - prev);
    else if (next >= 0) candidate = ids[next] - (next - i);
    if (candidate != null && candidate > 0 && !used().has(candidate) && (next < 0 || candidate < ids[next])) {
      ids[i] = candidate;
      guessed[i] = true;
    }
  });

  return {
    uncertain,
    columns: byStatus.map((s, i) => ({ index: i, name: s.status, serverId: ids[i], guessed: guessed[i], certain: certain[i] })),
  };
}

// Merkt sich sicher bekannte Spalten-ids, damit leere Spalten später nicht geraten werden müssen.
export function rememberServerIds(layout, inference) {
  const next = inference.columns.map((c, i) => (c.certain ? c.serverId : layout.serverIds[i] ?? null));
  if (JSON.stringify(next) === JSON.stringify(layout.serverIds)) return layout;
  return { ...layout, serverIds: next };
}

export function buildColumns(serverColumns, layout) {
  const all = [
    ...serverColumns.map((c) => ({
      key: `srv-${c.index}`,
      serverId: c.serverId,
      name: c.name,
      guessed: c.guessed,
      local: false,
    })),
    ...Object.entries(layout.localColumns).map(([key, v]) => ({
      key,
      serverId: null,
      name: v.name,
      guessed: false,
      local: true,
    })),
  ];
  const byKey = new Map(all.map((c) => [c.key, c]));
  const order = [
    ...layout.order.filter((k) => byKey.has(k)),
    ...all.map((c) => c.key).filter((k) => !layout.order.includes(k)),
  ];
  return order
    .filter((k) => !layout.hidden.includes(k))
    .map((k) => {
      const c = byKey.get(k);
      const o = layout.overrides[k] || {};
      return { ...c, name: o.name ?? c.name, wipLimit: o.wipLimit ?? null };
    });
}

// Spalten ohne bekannte Server-id halten ihre Aufgaben nur lokal.
export const isLocalColumn = (col) => col.serverId == null;

export function groupTasks(columns, tasks, layout) {
  const groups = {};
  columns.forEach((c) => { groups[c.key] = []; });
  if (columns.length === 0) return groups;

  const byId = new Map(tasks.map((t) => [t.id, t]));
  const placed = new Set();
  for (const c of columns) {
    if (!isLocalColumn(c)) continue;
    for (const id of layout.localTasks[c.key] || []) {
      const t = byId.get(id);
      if (t && !placed.has(id)) {
        groups[c.key].push(t);
        placed.add(id);
      }
    }
  }
  const rest = tasks
    .filter((t) => !placed.has(t.id))
    .sort((a, b) => a.position - b.position || a.id - b.id);
  for (const t of rest) {
    const col = columns.find((c) => !isLocalColumn(c) && c.serverId === t.column_id) || columns[0];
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

export function newLocalColumnKey() {
  return `loc-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
