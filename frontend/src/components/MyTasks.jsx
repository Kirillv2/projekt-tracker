import { useMemo, useState } from 'react';
import { PRIORITY_RANK } from '../lib/constants';
import { dueState, formatDate, toDateInput } from '../lib/dates';
import { useMyTasks } from '../hooks/useMyTasks';
import Avatar from './Avatar';
import { PriorityBadge } from './Badges';
import { IconCalendar, IconCheckCircle } from './Icons';
import SearchBar from './SearchBar';
import { EmptyState, ErrorState, LoadingState } from './States';

export default function MyTasks({ projects, user, onOpenTask }) {
  const { status, error, items, reload } = useMyTasks(projects, user.id);
  const [search, setSearch] = useState('');
  const [showDone, setShowDone] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((t) => (showDone || !t.done) && (!q || t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q)))
      .sort((a, b) => {
        const da = toDateInput(a.due_date) || '9999';
        const db = toDateInput(b.due_date) || '9999';
        return da.localeCompare(db) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
  }, [items, search, showDone]);

  if (status === 'loading') return <div className="page"><LoadingState label="Deine Aufgaben werden gesammelt …" /></div>;
  if (status === 'error') return <div className="page"><ErrorState message={error} onRetry={reload} /></div>;

  return (
    <div className="page">
      <div className="toolbar">
        <SearchBar value={search} onChange={setSearch} placeholder="In meinen Aufgaben suchen …" />
        <label className="check"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Erledigte anzeigen</label>
        <span className="muted small toolbar-end">{rows.length} {rows.length === 1 ? 'Aufgabe' : 'Aufgaben'}</span>
      </div>

      {rows.length === 0 ? (
        <section className="card">
          <EmptyState icon={<IconCheckCircle size={30} />} title={items.length === 0 ? 'Dir ist noch nichts zugewiesen' : 'Keine passenden Aufgaben'}>
            {items.length === 0 ? 'Sobald dir in einem Projekt eine Aufgabe zugewiesen wird, erscheint sie hier.' : 'Passe die Suche an oder blende erledigte Aufgaben ein.'}
          </EmptyState>
        </section>
      ) : (
        <div className="table-wrap card">
          <table className="table">
            <thead>
              <tr><th>Aufgabe</th><th>Projekt</th><th>Status</th><th>Priorität</th><th>Fällig</th><th>Zugewiesen</th></tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const due = dueState(t.due_date, t.done);
                return (
                  <tr key={`${t.project.id}-${t.id}`} className={t.done ? 'is-done' : ''}>
                    <td data-label="Aufgabe">
                      <button type="button" className="row-link" onClick={() => onOpenTask(t)}>
                        <span className="task-key">{t.key}</span> {t.title}
                      </button>
                    </td>
                    <td data-label="Projekt">{t.project.name}</td>
                    <td data-label="Status"><span className="badge">{t.statusName}</span></td>
                    <td data-label="Priorität"><PriorityBadge priority={t.priority} /></td>
                    <td data-label="Fällig">{t.due_date ? <span className={`due due-${due || 'done'}`}><IconCalendar size={13} /> {formatDate(t.due_date)}</span> : <span className="muted">–</span>}</td>
                    <td data-label="Zugewiesen"><span className="person"><Avatar name={t.assignee?.name || user.name} size={22} /> {t.assignee?.name || user.name}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
