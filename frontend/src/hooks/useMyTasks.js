import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/endpoints';
import { buildColumns, groupTasks, inferServerColumns, loadLayout } from '../lib/columns';

// "Meine Aufgaben": Das Backend hat keine projektübergreifende Abfrage -> Aufgaben aller Projekte laden und filtern.
export function useMyTasks(projects, userId) {
  const [state, setState] = useState({ status: 'loading', error: null, items: [] });

  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current; // veraltete Antworten (Projektwechsel, Unmount) verwerfen
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const perProject = await Promise.all(
        projects.map(async (project) => {
          const [tasks, dash, members] = await Promise.all([
            api.listTasks(project.id),
            api.getDashboard(project.id),
            api.listMembers(project.id),
          ]);
          const layout = loadLayout(project.id);
          const inference = inferServerColumns(tasks, dash.byStatus || [], layout.serverIds);
          const columns = buildColumns(inference.columns, layout);
          const groups = groupTasks(columns, tasks, layout);
          const statusByTask = {};
          const lastColumn = columns[columns.length - 1];
          columns.forEach((c) => groups[c.key].forEach((t) => { statusByTask[t.id] = { name: c.name, done: columns.length > 1 && c.key === lastColumn.key }; }));
          return tasks
            .filter((t) => t.assignee_id === userId)
            .map((t) => ({
              ...t,
              project,
              statusName: statusByTask[t.id]?.name ?? '–',
              done: statusByTask[t.id]?.done ?? false,
              assignee: members.find((m) => m.id === t.assignee_id) || null,
            }));
        })
      );
      if (id === requestId.current) setState({ status: 'ready', error: null, items: perProject.flat() });
    } catch (err) {
      if (id === requestId.current) setState({ status: 'error', error: err.message, items: [] });
    }
  }, [projects, userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const ref = requestId;
    return () => { ref.current += 1; };
  }, [load]);

  return { ...state, reload: load };
}
