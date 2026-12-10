import { useState } from 'react';
import { LABEL_COLORS, PRIORITIES } from '../lib/constants';
import { toDateInput } from '../lib/dates';
import { readableOn } from '../lib/format';
import Modal from './Modal';

// Aufgabe anlegen oder bearbeiten
export default function TaskModal({ board, task, initialColumnKey, onClose, onSaved }) {
  const editing = Boolean(task);
  const { columns, grouped, members, labels, labelsByTask } = board;

  const currentColumnKey = task ? columns.find((c) => (grouped[c.key] || []).some((t) => t.id === task.id))?.key : null;
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [assignee, setAssignee] = useState(task?.assignee_id ? String(task.assignee_id) : '');
  const [priority, setPriority] = useState(task?.priority ?? 'mittel');
  const [due, setDue] = useState(toDateInput(task?.due_date));
  const [columnKey, setColumnKey] = useState(currentColumnKey ?? initialColumnKey ?? columns[0]?.key ?? '');
  const [labelIds, setLabelIds] = useState((task ? labelsByTask[task.id] || [] : []).map((l) => l.id));
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState(LABEL_COLORS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggleLabel = (id) => setLabelIds((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));

  async function addLabel() {
    const name = newLabel.trim();
    if (!name) return;
    setError('');
    try {
      const existing = labels.find((l) => l.name.toLowerCase() === name.toLowerCase());
      const label = existing || (await board.createLabel(name, newColor));
      setLabelIds((ids) => (ids.includes(label.id) ? ids : [...ids, label.id]));
      setNewLabel('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (!title.trim()) return setError('Bitte einen Titel eingeben.');
    setBusy(true);
    setError('');
    try {
      let saved;
      if (editing) {
        const patch = {};
        if (title.trim() !== task.title) patch.title = title.trim();
        if ((description || null) !== (task.description || null)) patch.description = description || null;
        if ((assignee ? Number(assignee) : null) !== (task.assignee_id ?? null)) patch.assignee_id = assignee ? Number(assignee) : null;
        if (priority !== task.priority) patch.priority = priority;
        if ((due || null) !== (toDateInput(task.due_date) || null)) patch.due_date = due || null;
        saved = Object.keys(patch).length ? await board.updateTask(task.id, patch) : task;
        const before = (labelsByTask[task.id] || []).map((l) => l.id).sort().join();
        if (before !== [...labelIds].sort().join()) await board.setTaskLabels(task.id, labelIds);
        if (columnKey && columnKey !== currentColumnKey) await board.moveTaskToColumn(task.id, columnKey);
      } else {
        saved = await board.createTask(
          { title: title.trim(), description: description || null, assignee_id: assignee ? Number(assignee) : null, priority, due_date: due || null },
          { labelIds, columnKey: columnKey !== columns[0]?.key ? columnKey : undefined }
        );
      }
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={editing ? `${task.key} bearbeiten` : 'Neue Aufgabe'}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        <button type="submit" form="task-form" className="btn btn-primary" disabled={busy}>{editing ? 'Speichern' : 'Aufgabe erstellen'}</button>
      </>}
    >
      <form id="task-form" onSubmit={submit} className="form">
        <label className="field">
          <span>Titel</span>
          <input data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Was ist zu tun?" />
        </label>
        <label className="field">
          <span>Beschreibung</span>
          <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details, Akzeptanzkriterien, Links …" />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Status</span>
            <select value={columnKey} onChange={(e) => setColumnKey(e.target.value)}>
              {columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Priorität</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Zuständig</span>
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Nicht zugewiesen</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Fällig am</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
        </div>
        <fieldset className="field">
          <legend>Labels</legend>
          <div className="label-picker">
            {labels.map((l) => (
              <button
                key={l.id}
                type="button"
                className={`label-toggle ${labelIds.includes(l.id) ? 'is-on' : ''}`}
                style={labelIds.includes(l.id) ? { background: l.color, color: readableOn(l.color), borderColor: l.color } : { '--label': l.color }}
                aria-pressed={labelIds.includes(l.id)}
                onClick={() => toggleLabel(l.id)}
              >{l.name}</button>
            ))}
            {labels.length === 0 && <span className="hint">Noch keine Labels – lege unten das erste an.</span>}
          </div>
          <div className="label-new">
            <input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} maxLength={50} placeholder="Neues Label …"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLabel(); } }} />
            <div className="color-swatches" role="radiogroup" aria-label="Labelfarbe">
              {LABEL_COLORS.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={newColor === c} aria-label={c}
                  className={`swatch ${newColor === c ? 'is-on' : ''}`} style={{ background: c }} onClick={() => setNewColor(c)} />
              ))}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={addLabel} disabled={!newLabel.trim()}>Hinzufügen</button>
          </div>
        </fieldset>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
