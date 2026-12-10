import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/endpoints';

// Das Backend liefert Aktivitäten nur je Aufgabe. Für den Feed werden die zuletzt geänderten Aufgaben abgefragt.
export function useProjectActivity(projectId, tasks, limitTasks = 12) {
  const recent = useMemo(
    () => [...tasks].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, limitTasks),
    [tasks, limitTasks]
  );
  const signature = recent.map((t) => `${t.id}:${t.updated_at}`).join('|');
  const [state, setState] = useState({ status: 'loading', items: [], error: null });

  useEffect(() => {
    let cancelled = false;
    if (!projectId) return undefined;
    if (recent.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState({ status: 'ready', items: [], error: null });
      return undefined;
    }
    setState((s) => ({ ...s, status: 'loading' }));
    Promise.all(recent.map((t) => api.listActivities(projectId, t.id).then((list) => list.map((a) => ({ ...a, task: t })))))
      .then((lists) => {
        if (cancelled) return;
        const items = lists.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
        setState({ status: 'ready', items, error: null });
      })
      .catch((err) => { if (!cancelled) setState({ status: 'error', items: [], error: err.message }); });
    return () => { cancelled = true; };
    // signature ersetzt recent als Abhängigkeit, damit nur echte Änderungen neu laden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, signature]);

  return state;
}
