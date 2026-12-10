
import { useState } from 'react';
import { api } from '../api/endpoints';
import { PRIORITIES } from '../lib/constants';
import { columnStage } from '../lib/columns';
import { dueState } from '../lib/dates';
import { useToast } from '../context/toastContext';
import { useProjectActivity } from '../hooks/useProjectActivity';
import ActivityFeed from './ActivityFeed';
import Avatar from './Avatar';
import { EmptyState } from './States';
import { IconBoard } from './Icons';

function Stat({ label, value, tone, hint }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {hint && <span className="stat-hint">{hint}</span>}
    </div>
  );
}

function AddMember({ board }) {
  const notify = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  if (board.project?.role !== 'owner' || board.readOnly) return null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.addMember(board.projectId, email.trim());
      notify('Mitglied hinzugefügt', 'success');
      setEmail('');
      board.reload({ silent: true });
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={submit}>
      <input
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="E-Mail eines registrierten Nutzers"
      />
      <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
        Hinzufügen
      </button>
    </form>
  );
}

export default function ProjectOverview({ board, user, onOpenTask, onNavigate }) {
  const notify = useToast();
  const [exporting, setExporting] = useState(false);

  const { columns, grouped, tasks, members, project } = board;
  const activity = useProjectActivity(board.projectId, tasks);

  const stages = { open: 0, progress: 0, done: 0 };
  let overdue = 0;

  columns.forEach((c) => {
    const stage = columnStage(columns, c.key);
    stages[stage] += grouped[c.key].length;
    grouped[c.key].forEach((t) => {
      if (dueState(t.due_date, stage === 'done') === 'overdue') overdue += 1;
    });
  });

  const total = tasks.length;
  const percent = total ? Math.round((stages.done / total) * 100) : 0;
  const prio = PRIORITIES.map((p) => ({
    ...p,
    count: tasks.filter((t) => t.priority === p.value).length,
  }));
  const maxPrio = Math.max(1, ...prio.map((p) => p.count));
  const maxCol = Math.max(1, ...columns.map((c) => grouped[c.key].length));
  const mine = tasks.filter((t) => t.assignee_id === user.id).length;

  async function exportCsv() {
    setExporting(true);
    try {
      await api.exportTasksCsv(board.projectId);
      notify('CSV-Datei wurde heruntergeladen', 'success');
    } catch (err) {
      notify(err.message || 'CSV-Export fehlgeschlagen', 'error');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="page">
      <section className="project-hero">
        <div>
          <p className="eyebrow">
            {project.key} · {project.role === 'owner' ? 'Projektleitung' : 'Mitglied'}
          </p>
          <h2>{project.name}</h2>
          <p className="muted">
            {project.description || 'Keine Projektbeschreibung hinterlegt.'}
          </p>
        </div>

        <div className="row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onNavigate('board')}
          >
            <IconBoard size={15} /> Zum Board
          </button>

          <button
            type="button"
            className="btn btn-primary"
            onClick={exportCsv}
            disabled={exporting}
          >
            {exporting ? 'Export läuft ...' : 'CSV exportieren'}
          </button>
        </div>
      </section>

      {total === 0 ? (
        <section className="card">
          <EmptyState
            icon={<IconBoard size={28} />}
            title="Dieses Projekt hat noch keine Aufgaben"
          >
            Lege über „Neue Aufgabe“ die erste Aufgabe an – sie landet in der ersten Spalte des Boards.
          </EmptyState>
        </section>
      ) : (
        <>
          <section className="stats" aria-label="Aufgabenübersicht">
            <Stat label="Alle Aufgaben" value={total} hint={`${mine} mir zugewiesen`} />
            <Stat label="Offen" value={stages.open} tone="neutral" />
            <Stat label="In Bearbeitung" value={stages.progress} tone="blue" />
            <Stat label="Erledigt" value={stages.done} tone="green" />
            <Stat label="Überfällig" value={overdue} tone={overdue ? 'red' : undefined} />
          </section>

          <section className="card">
            <div className="card-head">
              <h3>Fortschritt</h3>
              <strong>{percent}%</strong>
            </div>
            <div
              className="progress"
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Projektfortschritt"
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <p className="muted small">
              {stages.done} von {total} Aufgaben in der letzten Spalte („{columns[columns.length - 1]?.name}“).
            </p>
          </section>
        </>
      )}

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h3>Aufgaben nach Status</h3>
          </div>
          <ul className="bars">
            {columns.map((c) => (
              <li key={c.key}>
                <span className="bar-label">{c.name}</span>
                <span className="bar-track">
                  <span
                    className="bar-fill"
                    style={{ width: `${(grouped[c.key].length / maxCol) * 100}%` }}
                  />
                </span>
                <span className="bar-value">{grouped[c.key].length}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Aufgaben nach Priorität</h3>
          </div>
          <ul className="bars">
            {prio.map((p) => (
              <li key={p.value}>
                <span className="bar-label">{p.label}</span>
                <span className="bar-track">
                  <span
                    className={`bar-fill priority-fill-${p.value}`}
                    style={{ width: `${(p.count / maxPrio) * 100}%` }}
                  />
                </span>
                <span className="bar-value">{p.count}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h3>Letzte Aktivitäten</h3>
            <button type="button" className="link" onClick={() => onNavigate('activity')}>
              Alle anzeigen
            </button>
          </div>
          <ActivityFeed state={activity} board={board} limit={6} onOpenTask={onOpenTask} />
        </section>

        <section className="card">
          <div className="card-head">
            <h3>Team</h3>
            <span className="muted small">{members.length} Mitglieder</span>
          </div>
          <ul className="members">
            {members.map((m) => (
              <li key={m.id}>
                <Avatar name={m.name} size={30} />
                <div>
                  <strong>{m.name}</strong>
                  <small>{m.email}</small>
                </div>
                <span className="badge">{m.role === 'owner' ? 'Leitung' : 'Mitglied'}</span>
              </li>
            ))}
          </ul>
          <AddMember board={board} />
        </section>
      </div>
    </div>
  );
}
