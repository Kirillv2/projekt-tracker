import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/endpoints';
import { groupTasks, toColumns } from '../lib/columns';
 
// Lädt ein Projekt (Aufgaben, Mitglieder, Labels, Spalten) und bündelt alle Änderungen daran.
export function useProjectBoard(projectId) {
  const [state, setState] = useState({ status: 'idle', error: null });
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [allMembers, setAllMembers] = useState([]); // F-02: auch entfernte Mitglieder (active=false)
  const [labels, setLabels] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [labelsByTask, setLabelsByTask] = useState({});
  // F-05: Spalten kommen aus dem Backend (GET /projects/:id/columns)
  const [serverColumns, setServerColumns] = useState([]);
  const projectRef = useRef(projectId);
 
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!projectId) return;
    if (!silent) setState({ status: 'loading', error: null });
    try {
      const [proj, mem, lab, tsk, cols] = await Promise.all([
        api.getProject(projectId),
        api.listMembers(projectId),
        api.listLabels(projectId),
        api.listTasks(projectId),
        api.listColumns(projectId),
      ]);
      // Es gibt keinen Bulk-Endpunkt für Aufgaben-Labels -> ein Aufruf pro Label statt pro Aufgabe
      const perLabel = await Promise.all(lab.map((l) => api.listLabelTasks(projectId, l.id)));
      const map = {};
      lab.forEach((l, i) => perLabel[i].forEach((t) => { (map[t.id] ||= []).push(l); }));
 
      if (projectRef.current !== projectId) return;
 
      setProject(proj);
      setMembers(mem.filter((m) => m.active));
      setAllMembers(mem);
      setLabels(lab);
      setTasks(tsk);
      setLabelsByTask(map);
      setServerColumns(cols);
      setState({ status: 'ready', error: null });
    } catch (err) {
      if (projectRef.current !== projectId) return;
      setState({ status: 'error', error: err.message });
    }
  }, [projectId]);
 
  useEffect(() => {
    projectRef.current = projectId;
    setProject(null);
    setTasks([]);
    setServerColumns([]);
    if (projectId) load();
    else setState({ status: 'idle', error: null });
  }, [projectId, load]);
 
  const columns = useMemo(() => toColumns(serverColumns), [serverColumns]);
  const grouped = useMemo(() => groupTasks(columns, tasks), [columns, tasks]);
  const readOnly = Boolean(project?.archived);
  // Rolle kommt aus GET /projects/:id (role: 'owner' | 'member'); Spalten verwalten darf nur die Projektleitung (E07-US02-FR02)
  const canManageColumns = project?.role === 'owner' && !readOnly;
 
  // ---------- Aufgaben ----------
  const patchLocalTask = useCallback((id, patch) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);
 
  const placeTask = useCallback(
    async (taskId, columnKey) => {
      const col = columns.find((c) => c.key === columnKey);
      if (!col) return;
      const updated = await api.updateTask(projectId, taskId, { column_id: col.serverId });
      patchLocalTask(taskId, updated);
    },
    [columns, projectId, patchLocalTask]
  );
 
  const createTask = useCallback(
    async (values, { labelIds = [], columnKey } = {}) => {
      const created = await api.createTask(projectId, values);
      setTasks((ts) => [...ts, created]);
      const attached = [];
      for (const id of labelIds) {
        try {
          await api.attachLabel(projectId, created.id, id);
          attached.push(labels.find((l) => l.id === id));
        } catch { /* Label-Fehler sollen die Erstellung nicht verhindern */ }
      }
      if (attached.length) setLabelsByTask((m) => ({ ...m, [created.id]: attached.filter(Boolean) }));
      if (columnKey) {
        try {
          await placeTask(created.id, columnKey);
        } catch { /* Aufgabe bleibt in der ersten Spalte */ }
      }
      return created;
    },
    [projectId, labels, placeTask]
  );
 
  const updateTask = useCallback(
    async (taskId, patch) => {
      const updated = await api.updateTask(projectId, taskId, patch);
      patchLocalTask(taskId, updated);
      return updated;
    },
    [projectId, patchLocalTask]
  );
 
  const deleteTask = useCallback(
    async (taskId) => {
      await api.deleteTask(projectId, taskId);
      setTasks((ts) => ts.filter((t) => t.id !== taskId));
      setLabelsByTask((m) => { const { [taskId]: removed, ...rest } = m; void removed; return rest; });
    },
    [projectId]
  );
 
  // Übernimmt eine neue Anordnung { spaltenKey: [taskIds] } optimistisch und schreibt sie ins Backend.
  const applyOrder = useCallback(
    async (next) => {
      const patches = [];
      const taskById = new Map(tasks.map((t) => [t.id, t]));
      const optimistic = new Map();
 
      for (const col of columns) {
        const ids = next[col.key] || [];
        const before = (grouped[col.key] || []).map((t) => t.id);
        if (ids.join() === before.join()) continue;
        ids.forEach((id, i) => {
          const t = taskById.get(id);
          const patch = {};
          if (t.column_id !== col.serverId) patch.column_id = col.serverId;
          if (t.position !== i) patch.position = i;
          if (Object.keys(patch).length) {
            patches.push([id, patch]);
            optimistic.set(id, patch);
          }
        });
      }
 
      const snapshot = tasks;
      setTasks((ts) => ts.map((t) => (optimistic.has(t.id) ? { ...t, ...optimistic.get(t.id) } : t)));
 
      try {
        await Promise.all(patches.map(([id, patch]) => api.updateTask(projectId, id, patch)));
      } catch (err) {
        setTasks(snapshot);
        load({ silent: true });
        throw err;
      }
    },
    [tasks, columns, grouped, projectId, load]
  );
 
  const moveTaskToColumn = useCallback(
    async (taskId, columnKey) => {
      const next = Object.fromEntries(columns.map((c) => [c.key, grouped[c.key].map((t) => t.id).filter((id) => id !== taskId)]));
      next[columnKey] = [...next[columnKey], taskId];
      return applyOrder(next);
    },
    [columns, grouped, applyOrder]
  );
 
 
  // ---------- Labels ----------
  const createLabel = useCallback(
    async (name, color) => {
      const label = await api.createLabel(projectId, { name, color });
      setLabels((ls) => [...ls, label].sort((a, b) => a.name.localeCompare(b.name)));
      return label;
    },
    [projectId]
  );
 
  const setTaskLabels = useCallback(
    async (taskId, nextIds) => {
      const current = (labelsByTask[taskId] || []).map((l) => l.id);
      for (const id of nextIds.filter((i) => !current.includes(i))) await api.attachLabel(projectId, taskId, id);
      for (const id of current.filter((i) => !nextIds.includes(i))) await api.detachLabel(projectId, taskId, id);
      setLabelsByTask((m) => ({ ...m, [taskId]: nextIds.map((id) => labels.find((l) => l.id === id)).filter(Boolean) }));
    },
    [projectId, labels, labelsByTask]
  );
 
  // ---------- Spaltenverwaltung (F-05: über das Backend, nur Projektleitung) ----------
  const addColumn = useCallback(
    async ({ name, wipLimit = null }) => {
      if (!canManageColumns) return;
      const created = await api.createColumn(projectId, { name, wip_limit: wipLimit });
      setServerColumns((cs) => [...cs, created]);
    },
    [projectId, canManageColumns]
  );
 
  const editColumn = useCallback(
    async (key, { name, wipLimit }) => {
      if (!canManageColumns) return;
      const col = columns.find((c) => c.key === key);
      if (!col) return;
      const updated = await api.updateColumn(projectId, col.serverId, { name, wip_limit: wipLimit });
      setServerColumns((cs) => cs.map((c) => (c.id === updated.id ? updated : c)));
    },
    [projectId, columns, canManageColumns]
  );
 
  // Neue Reihenfolge: jede Spalte bekommt ihren Index als position
  const reorderColumns = useCallback(
    async (keys) => {
      if (!canManageColumns) return;
      const ids = keys.map((k) => columns.find((c) => c.key === k)?.serverId).filter((id) => id != null);
      const before = serverColumns;
      // sofort anzeigen, dann speichern
      setServerColumns((cs) => cs.map((c) => ({ ...c, position: ids.indexOf(c.id) })));
      try {
        await Promise.all(ids.map((id, i) => api.updateColumn(projectId, id, { position: i })));
      } catch (err) {
        setServerColumns(before);
        throw err;
      }
    },
    [projectId, columns, serverColumns, canManageColumns]
  );
 
  // Aufgaben müssen vorher verschoben werden (siehe DeleteColumnModal) – das Backend löscht nur leere Spalten
  const removeColumn = useCallback(
    async (key) => {
      if (!canManageColumns) return;
      const col = columns.find((c) => c.key === key);
      if (!col) return;
      await api.deleteColumn(projectId, col.serverId);
      setServerColumns((cs) => cs.filter((c) => c.id !== col.serverId));
    },
    [projectId, columns, canManageColumns]
  );
 
  return {
    projectId,
    status: state.status,
    error: state.error,
    reload: load,
    project,
    members,
    allMembers,
    labels,
    tasks,
    labelsByTask,
    columns,
    grouped,
    readOnly,
    canManageColumns,
    createTask,
    updateTask,
    deleteTask,
    moveTaskToColumn,
    applyOrder,
    createLabel,
    setTaskLabels,
    addColumn,
    editColumn,
    reorderColumns,
    removeColumn,
  };
}
 