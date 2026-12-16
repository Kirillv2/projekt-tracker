import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/endpoints';
import {
  buildColumns,
  groupTasks,
  inferServerColumns,
  isLocalColumn,
  loadLayout,
  newLocalColumnKey,
  rememberServerIds,
  saveLayout,
} from '../lib/columns';
 
// Lädt ein Projekt (Aufgaben, Mitglieder, Labels, Spalten) und bündelt alle Änderungen daran.
export function useProjectBoard(projectId) {
  const [state, setState] = useState({ status: 'idle', error: null });
  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [allMembers, setAllMembers] = useState([]); // F-02: auch entfernte Mitglieder (active=false)
  const [labels, setLabels] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [labelsByTask, setLabelsByTask] = useState({});
  const [serverColumns, setServerColumns] = useState([]);
  const [uncertain, setUncertain] = useState(false);
  const byStatusRef = useRef([]);
  const [layout, setLayout] = useState(null);
  const projectRef = useRef(projectId);
 
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!projectId) return;
    if (!silent) setState({ status: 'loading', error: null });
    try {
      const [proj, mem, lab, tsk, dash] = await Promise.all([
        api.getProject(projectId),
        api.listMembers(projectId),
        api.listLabels(projectId),
        api.listTasks(projectId),
        api.getDashboard(projectId),
      ]);
      // Es gibt keinen Bulk-Endpunkt für Aufgaben-Labels -> ein Aufruf pro Label statt pro Aufgabe
      const perLabel = await Promise.all(lab.map((l) => api.listLabelTasks(projectId, l.id)));
      const map = {};
      lab.forEach((l, i) => perLabel[i].forEach((t) => { (map[t.id] ||= []).push(l); }));
 
      if (projectRef.current !== projectId) return;
      let lay = loadLayout(projectId);
      const inference = inferServerColumns(tsk, dash.byStatus || [], lay.serverIds);
      lay = rememberServerIds(lay, inference);
      saveLayout(projectId, lay);
 
      setProject(proj);
      setMembers(mem.filter((m) => m.active));
      setAllMembers(mem);
      setLabels(lab);
      setTasks(tsk);
      setLabelsByTask(map);
      byStatusRef.current = dash.byStatus || [];
      setServerColumns(inference.columns);
      setUncertain(inference.uncertain);
      setLayout(lay);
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
    setLayout(null);
    if (projectId) load();
    else setState({ status: 'idle', error: null });
  }, [projectId, load]);
 
  const columns = useMemo(
    () => (layout ? buildColumns(serverColumns, layout) : []),
    [serverColumns, layout]
  );
  const grouped = useMemo(
    () => (layout ? groupTasks(columns, tasks, layout) : {}),
    [columns, tasks, layout]
  );
  const readOnly = Boolean(project?.archived);
  // Rolle kommt aus GET /projects/:id (role: 'owner' | 'member'); Spalten verwalten darf nur die Projektleitung (E07-US02-FR02)
  const canManageColumns = project?.role === 'owner' && !readOnly;
 
  const updateLayout = useCallback(
    (fn) => {
      setLayout((current) => {
        const next = fn(current);
        saveLayout(projectId, next);
        return next;
      });
    },
    [projectId]
  );
 
  // ---------- Aufgaben ----------
  const patchLocalTask = useCallback((id, patch) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);
 
  const placeTask = useCallback(
    async (taskId, columnKey, cols = columns) => {
      const col = cols.find((c) => c.key === columnKey);
      if (!col) return;
      if (isLocalColumn(col)) {
        updateLayout((l) => ({ ...l, localTasks: { ...l.localTasks, [col.key]: [...(l.localTasks[col.key] || []).filter((x) => x !== taskId), taskId] } }));
      } else {
        const updated = await api.updateTask(projectId, taskId, { column_id: col.serverId });
        patchLocalTask(taskId, updated);
      }
    },
    [columns, projectId, updateLayout, patchLocalTask]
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
          let cols = columns;
          if (columns.some((c) => !c.local && c.serverId == null)) {
            // Neue Aufgaben landen immer in der ersten Spalte -> dadurch wird deren id bekannt
            const status = byStatusRef.current.map((s, i) => (i === 0 ? { ...s, count: s.count + 1 } : s));
            byStatusRef.current = status;
            const inference = inferServerColumns([...tasks, created], status, layout.serverIds);
            setServerColumns(inference.columns);
            updateLayout((l) => rememberServerIds(l, inference));
            cols = buildColumns(inference.columns, layout);
          }
          await placeTask(created.id, columnKey, cols);
        } catch { /* Aufgabe bleibt in der ersten Spalte */ }
      }
      return created;
    },
    [projectId, labels, placeTask, columns, tasks, layout, updateLayout]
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
      updateLayout((l) => ({
        ...l,
        localTasks: Object.fromEntries(Object.entries(l.localTasks).map(([k, ids]) => [k, ids.filter((i) => i !== taskId)])),
      }));
    },
    [projectId, updateLayout]
  );
 
  // Übernimmt eine neue Anordnung { spaltenKey: [taskIds] } optimistisch und schreibt sie ins Backend.
  const applyOrder = useCallback(
    async (next) => {
      const patches = [];
      const taskById = new Map(tasks.map((t) => [t.id, t]));
      let localTasks = { ...layout.localTasks };
      const optimistic = new Map();
 
      for (const col of columns) {
        const ids = next[col.key] || [];
        const before = (grouped[col.key] || []).map((t) => t.id);
        if (ids.join() === before.join()) continue;
        if (isLocalColumn(col)) {
          localTasks[col.key] = ids;
          continue;
        }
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
      // Aufgaben, die in eine Server-Spalte gewandert sind, dürfen nicht mehr lokal zugeordnet sein
      const serverIds = new Set(columns.filter((c) => !isLocalColumn(c)).flatMap((c) => next[c.key] || []));
      localTasks = Object.fromEntries(Object.entries(localTasks).map(([k, ids]) => [k, ids.filter((i) => !serverIds.has(i))]));
 
      const snapshot = { tasks, layout };
      setTasks((ts) => ts.map((t) => (optimistic.has(t.id) ? { ...t, ...optimistic.get(t.id) } : t)));
      updateLayout((l) => ({ ...l, localTasks }));
 
      try {
        await Promise.all(patches.map(([id, patch]) => api.updateTask(projectId, id, patch)));
      } catch (err) {
        setTasks(snapshot.tasks);
        updateLayout(() => snapshot.layout);
        load({ silent: true });
        throw err;
      }
    },
    [tasks, layout, columns, grouped, projectId, updateLayout, load]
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
 
  // ---------- Spaltenverwaltung (lokal, siehe lib/columns.js) ----------
  const addColumn = useCallback(
    (name) => {
      if (!canManageColumns) return;
      const key = newLocalColumnKey();
      updateLayout((l) => ({
        ...l,
        localColumns: { ...l.localColumns, [key]: { name } },
        order: [...columns.map((c) => c.key), key],
      }));
    },
    [columns, updateLayout, canManageColumns]
  );
 
  const editColumn = useCallback(
    (key, { name, wipLimit }) => {
      if (!canManageColumns) return;
      updateLayout((l) => ({ ...l, overrides: { ...l.overrides, [key]: { ...l.overrides[key], name, wipLimit } } }));
    },
    [updateLayout, canManageColumns]
  );
 
  const reorderColumns = useCallback(
    (keys) => { if (canManageColumns) updateLayout((l) => ({ ...l, order: keys })); },
    [updateLayout, canManageColumns]
  );
 
  // Aufgaben müssen vorher verschoben werden (siehe DeleteColumnModal) – hier wird die Spalte nur noch entfernt
  const removeColumn = useCallback(
    (key) => {
      if (!canManageColumns) return;
      updateLayout((l) => {
        const { [key]: removedLocal, ...localColumns } = l.localColumns;
        void removedLocal;
        const { [key]: removedTasks, ...localTasks } = l.localTasks;
        void removedTasks;
        return {
          ...l,
          localColumns,
          localTasks,
          order: l.order.filter((k) => k !== key),
          hidden: key.startsWith('srv-') ? [...l.hidden, key] : l.hidden,
        };
      });
    },
    [updateLayout, canManageColumns]
  );
 
  const restoreColumns = useCallback(() => { if (canManageColumns) updateLayout((l) => ({ ...l, hidden: [] })); }, [updateLayout, canManageColumns]);
  const hiddenCount = layout?.hidden.length || 0;
 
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
    uncertain,
    readOnly,
    canManageColumns,
    hiddenCount,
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
    restoreColumns,
  };
}
 