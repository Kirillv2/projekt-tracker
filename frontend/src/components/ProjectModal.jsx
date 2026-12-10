import { useState } from 'react';
import { api } from '../api/endpoints';
import Modal from './Modal';

export default function ProjectModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function onName(v) {
    setName(v);
    if (!key || key === suggest(name)) setKey(suggest(v));
  }
  function suggest(v) {
    return v.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
  }

  async function submit(e) {
    e.preventDefault();
    if (!name.trim() || !key.trim()) return setError('Name und Kürzel sind Pflichtfelder.');
    setBusy(true);
    setError('');
    try {
      const project = await api.createProject({ name: name.trim(), key: key.trim(), description: description.trim() || null });
      onCreated(project);
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Neues Projekt"
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-secondary" onClick={onClose}>Abbrechen</button>
        <button type="submit" form="project-form" className="btn btn-primary" disabled={busy}>Projekt anlegen</button>
      </>}
    >
      <form id="project-form" onSubmit={submit} className="form">
        <label className="field"><span>Projektname</span>
          <input data-autofocus value={name} onChange={(e) => onName(e.target.value)} maxLength={100} placeholder="z. B. Website-Relaunch" />
        </label>
        <label className="field"><span>Kürzel</span>
          <input value={key} onChange={(e) => setKey(e.target.value.toUpperCase())} maxLength={10} placeholder="WEB" />
          <small className="hint">Wird für Aufgaben-Kennungen verwendet (z. B. WEB-12) und kann nicht geändert werden.</small>
        </label>
        <label className="field"><span>Beschreibung <small>(optional)</small></span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}
