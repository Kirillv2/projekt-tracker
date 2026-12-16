import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/endpoints';
import { PRIORITIES } from '../lib/constants';
import { describeActivity } from '../lib/activityText';
import { dueState, formatDate, formatDateTime, toDateInput } from '../lib/dates';
import { useToast } from '../context/toastContext';
import Avatar from './Avatar';
import { LabelChip } from './Badges';
import { ConfirmModal } from './ColumnDialogs';
import { IconCalendar, IconEdit, IconPlus, IconTrash, IconX } from './Icons';
import Modal from './Modal';
import { LoadingState } from './States';
 
export default function TaskDetail({ taskId, board, onClose, onEdit }) {
  const notify = useToast();
  const { projectId, readOnly, columns, grouped, members, allMembers, labelsByTask } = board;
  const task = board.tasks.find((t) => t.id === taskId);
 
  const [comments, setComments] = useState([]);
  const [subtasks, setSubtasks] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('comments');
  const [commentText, setCommentText] = useState('');
  const [subtaskText, setSubtaskText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
 
  const loadExtras = useCallback(async () => {
    try {
      const [c, s, a] = await Promise.all([
        api.listComments(projectId, taskId),
        api.listSubtasks(projectId, taskId),
        api.listActivities(projectId, taskId),
      ]);
      setComments(c);
      setSubtasks(s);
      setActivities(a);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, taskId]);
 
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadExtras();
  }, [loadExtras]);
 
  const refreshActivities = () => api.listActivities(projectId, taskId).then(setActivities).catch(() => {});
 
  const names = useMemo(() => ({
    columnNameById: Object.fromEntries(columns.filter((c) => c.serverId != null).map((c) => [c.serverId, c.name])),
    memberNameById: Object.fromEntries(allMembers.map((m) => [m.id, m.name])),
  }), [columns, allMembers]);
 
  if (!task) return null;
 
  const columnKey = columns.find((c) => (grouped[c.key] || []).some((t) => t.id === task.id))?.key ?? '';
  const isDone = columns.length > 1 && columnKey === columns[columns.length - 1].key;
  const due = dueState(task.due_date, isDone);
  const labels = labelsByTask[task.id] || [];
  // F-02: in allen Mitgliedern suchen, damit auch entfernte Personen gefunden werden
  const assignee = allMembers.find((m) => m.id === task.assignee_id);
  const assigneeRemoved = assignee?.active === false;
 
  async function run(action, errorText) {
    try {
      await action();
      refreshActivities();
    } catch (err) {
      notify(`${errorText}: ${err.message}`, 'error');
    }
  }
 
  const patch = (data) => run(() => board.updateTask(task.id, data), 'Änderung fehlgeschlagen');
 
  async function addComment(e) {
    e.preventDefault();
    const body = commentText.trim();
    if (!body) return;
    await run(async () => {
      const created = await api.addComment(projectId, task.id, body);
      setComments((c) => [...c, created]);
      setCommentText('');
    }, 'Kommentar nicht gespeichert');
  }
 
  async function addSubtask(e) {
    e.preventDefault();
    const title = subtaskText.trim();
    if (!title) return;
    await run(async () => {
      const created = await api.addSubtask(projectId, task.id, title);
      setSubtasks((s) => [...s, created]);
      setSubtaskText('');
    }, 'Unteraufgabe nicht gespeichert');
  }
 
  const toggleSubtask = (s) => run(async () => {
    const updated = await api.updateSubtask(projectId, task.id, s.id, { done: !s.done });
    setSubtasks((list) => list.map((x) => (x.id === s.id ? updated : x)));
  }, 'Unteraufgabe nicht geändert');
 
  const removeSubtask = (s) => run(async () => {
    await api.deleteSubtask(projectId, task.id, s.id);
    setSubtasks((list) => list.filter((x) => x.id !== s.id));
  }, 'Unteraufgabe nicht gelöscht');
 
  const doneCount = subtasks.filter((s) => s.done).length;
 
  return (
    <Modal
      variant="drawer"
      size="lg"
      title={task.key}
      onClose={onClose}
      labelledBy="task-detail-title"
    >
      <div className="detail">
        <h3 className="detail-title">{task.title}</h3>
        {!readOnly && (
          <div className="detail-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onEdit}><IconEdit size={14} /> Bearbeiten</button>
            <button type="button" className="btn btn-ghost btn-sm btn-danger-text" onClick={() => setConfirmDelete(true)}><IconTrash size={14} /> Löschen</button>
          </div>
        )}
 
        <dl className="detail-grid">
          <dt>Status</dt>
          <dd>
            <select value={columnKey} disabled={readOnly} onChange={(e) => run(() => board.moveTaskToColumn(task.id, e.target.value), 'Verschieben fehlgeschlagen')}>
              {columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </dd>
          <dt>Priorität</dt>
          <dd>
            <select value={task.priority} disabled={readOnly} onChange={(e) => patch({ priority: e.target.value })}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </dd>
          <dt>Zuständig</dt>
          <dd className="detail-assignee">
            {assignee && <Avatar name={assignee.name} size={22} />}
            <select value={task.assignee_id ?? ''} disabled={readOnly} onChange={(e) => patch({ assignee_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Nicht zugewiesen</option>
              {assigneeRemoved && <option value={assignee.id} disabled>{assignee.name} (nicht mehr im Projekt)</option>}
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            {assigneeRemoved && <span className="badge badge-muted">nicht mehr im Projekt</span>}
          </dd>
          <dt>Fällig am</dt>
          <dd>
            <input type="date" value={toDateInput(task.due_date)} disabled={readOnly} onChange={(e) => patch({ due_date: e.target.value || null })} />
            {due === 'overdue' && <span className="due due-overdue"><IconCalendar size={13} /> überfällig ({formatDate(task.due_date)})</span>}
          </dd>
          <dt>Labels</dt>
          <dd className="detail-labels">
            {labels.length ? labels.map((l) => <LabelChip key={l.id} label={l} />) : <span className="muted">Keine Labels</span>}
          </dd>
        </dl>
 
        <section className="detail-section">
          <h4>Beschreibung</h4>
          {task.description ? <p className="detail-description">{task.description}</p> : <p className="muted">Keine Beschreibung vorhanden.</p>}
        </section>
 
        {loading ? <LoadingState /> : loadError ? (
          <p className="form-error" role="alert">Details konnten nicht geladen werden: {loadError} <button type="button" className="link" onClick={loadExtras}>Erneut versuchen</button></p>
        ) : (
          <>
            <section className="detail-section">
              <h4>Unteraufgaben {subtasks.length > 0 && <span className="muted">{doneCount}/{subtasks.length}</span>}</h4>
              {subtasks.length > 0 && <div className="progress progress-sm"><span style={{ width: `${(doneCount / subtasks.length) * 100}%` }} /></div>}
              <ul className="subtasks">
                {subtasks.map((s) => (
                  <li key={s.id}>
                    <label className={s.done ? 'is-done' : ''}>
                      <input type="checkbox" checked={s.done} disabled={readOnly} onChange={() => toggleSubtask(s)} />
                      <span>{s.title}</span>
                    </label>
                    {!readOnly && <button type="button" className="icon-button icon-button-sm" onClick={() => removeSubtask(s)} aria-label={`Unteraufgabe ${s.title} löschen`}><IconX size={13} /></button>}
                  </li>
                ))}
              </ul>
              {!readOnly && (
                <form className="inline-form" onSubmit={addSubtask}>
                  <input value={subtaskText} onChange={(e) => setSubtaskText(e.target.value)} placeholder="Unteraufgabe hinzufügen …" maxLength={200} />
                  <button type="submit" className="btn btn-secondary btn-sm" disabled={!subtaskText.trim()}><IconPlus size={14} /></button>
                </form>
              )}
            </section>
 
            <section className="detail-section">
              <div className="tabs" role="tablist">
                <button type="button" role="tab" aria-selected={tab === 'comments'} className={tab === 'comments' ? 'is-active' : ''} onClick={() => setTab('comments')}>Kommentare ({comments.length})</button>
                <button type="button" role="tab" aria-selected={tab === 'history'} className={tab === 'history' ? 'is-active' : ''} onClick={() => setTab('history')}>Verlauf ({activities.length})</button>
              </div>
              {tab === 'comments' ? (
                <>
                  <ul className="comments">
                    {comments.map((c) => (
                      <li key={c.id}>
                        <Avatar name={c.author_name} size={26} />
                        <div>
                          <p className="comment-head"><strong>{c.author_name}</strong> <span className="muted">{formatDateTime(c.created_at)}</span></p>
                          <p className="comment-body">{c.body}</p>
                        </div>
                      </li>
                    ))}
                    {comments.length === 0 && <li className="muted">Noch keine Kommentare.</li>}
                  </ul>
                  {!readOnly && (
                    <form className="comment-form" onSubmit={addComment}>
                      <textarea rows={2} value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Kommentar schreiben … (mit @Vorname erwähnen)" />
                      <button type="submit" className="btn btn-primary btn-sm" disabled={!commentText.trim()}>Senden</button>
                    </form>
                  )}
                </>
              ) : (
                <ul className="timeline">
                  {[...activities].reverse().map((a) => (
                    <li key={a.id}>
                      <span className="timeline-dot" />
                      <p><strong>{a.user_name}</strong> {describeActivity(a, names)}</p>
                      <span className="muted">{formatDateTime(a.created_at)}</span>
                    </li>
                  ))}
                  {activities.length === 0 && <li className="muted">Noch keine Aktivitäten.</li>}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
 
      {confirmDelete && (
        <ConfirmModal
          title="Aufgabe löschen?"
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => { await board.deleteTask(task.id); notify(`${task.key} wurde gelöscht`, 'success'); onClose(); }}
        >
          <p>„{task.title}“ wird samt Kommentaren und Unteraufgaben endgültig gelöscht.</p>
        </ConfirmModal>
      )}
    </Modal>
  );
}
 