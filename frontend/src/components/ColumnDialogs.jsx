import { useState } from 'react';
import Modal from './Modal';

// Spalte anlegen oder bearbeiten (Name + WIP-Limit)
export function ColumnModal({ column, onSubmit, onClose }) {
  const [name, setName] = useState(column?.name ?? '');
  const [wip, setWip] = useState(column?.wipLimit ?? '');
  const [error, setError] = useState('');

  function submit(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return setError('Bitte einen Namen eingeben.');
    if (trimmed.length > 50) return setError('Der Name darf höchstens 50 Zeichen lang sein.');
    const limit = wip === '' ? null : Number(wip);
    if (limit != null && (!Number.isInteger(limit) || limit < 1)) return setError('Das WIP-Limit muss eine ganze Zahl ab 1 sein.');
    onSubmit({ name: trimmed, wipLimit: limit });
    onClose();
  }

  return (
    <Modal
      title={column ? 'Spalte bearbeiten' : 'Neue Spalte'}
      onClose={onClose}
      size="sm"
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        <button type="submit" form="column-form" className="btn btn-primary">{column ? 'Speichern' : 'Spalte anlegen'}</button>
      </>}
    >
      <form id="column-form" onSubmit={submit} className="form">
        <label className="field">
          <span>Name</span>
          <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={50} placeholder="z. B. Review" />
        </label>
        <label className="field">
          <span>WIP-Limit <small>(optional)</small></span>
          <input type="number" min="1" value={wip} onChange={(e) => setWip(e.target.value)} placeholder="Kein Limit" />
          <small className="hint">Maximale Anzahl gleichzeitiger Aufgaben. Wird überschritten, wird die Spalte markiert.</small>
        </label>
        <p className="notice">Spaltenverwaltung wird derzeit nur in diesem Browser gespeichert – das Backend bietet dafür noch keine Schnittstelle.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

// Löschen mit Sicherheitsnetz: Aufgaben müssen in eine andere Spalte verschoben werden
export function DeleteColumnModal({ column, count, others, onConfirm, onClose }) {
  const [target, setTarget] = useState(others[0]?.key ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const blocked = others.length === 0;

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await onConfirm(count > 0 ? target : null);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Spalte „${column.name}“ löschen`}
      onClose={onClose}
      size="sm"
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy || blocked}>
          {count > 0 ? 'Verschieben & löschen' : 'Spalte löschen'}
        </button>
      </>}
    >
      {blocked ? (
        <p>Die letzte Spalte eines Boards kann nicht gelöscht werden.</p>
      ) : count > 0 ? (
        <div className="form">
          <p>Diese Spalte enthält <strong>{count} {count === 1 ? 'Aufgabe' : 'Aufgaben'}</strong>. Damit nichts verloren geht, werden sie vor dem Löschen verschoben nach:</p>
          <label className="field">
            <span>Zielspalte</span>
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              {others.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
            </select>
          </label>
        </div>
      ) : (
        <p>Die Spalte ist leer und kann sicher gelöscht werden.</p>
      )}
      {!blocked && !column.local && <p className="notice">Das Backend kann Spalten noch nicht löschen: Die Spalte wird nur in diesem Browser ausgeblendet.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  );
}

export function ConfirmModal({ title, children, confirmLabel = 'Löschen', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      size="sm"
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>{confirmLabel}</button>
      </>}
    >
      {children}
      {error && <p className="form-error" role="alert">{error}</p>}
    </Modal>
  );
}
