// Einstellungen eines Projekts (E01-US01-FR03, E01-US02-FR01, E01-US02-FR03)
// Ablage: frontend/src/pages/SettingsPage.jsx
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import { useToast } from '../context/toastContext';

export default function SettingsPage({ board, user, hasProjects, onChanged }) {
  const notify = useToast();
  const project = board.project;
  const projectId = board.projectId;

  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [members, setMembers] = useState([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  // Ist der angemeldete Nutzer Projektleitung?
  const isOwner =
    project?.role === 'owner' || project?.owner_id === user.id || project?.ownerId === user.id;
  const archived = Boolean(project?.archived || project?.archived_at);
  const darfAendern = isOwner && !archived;

  const loadMembers = useCallback(async () => {
    if (!projectId) return;
    try {
      setMembers(await api.listMembers(projectId));
    } catch (err) {
      notify(err.message, 'error');
    }
  }, [projectId, notify]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMembers();
  }, [loadMembers]);

  // Wenn ein anderes Projekt gewählt wird: Felder neu befüllen
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(project?.name ?? '');
    setDescription(project?.description ?? '');
  }, [project?.id, project?.name, project?.description]);

  if (!hasProjects || !project) {
    return <div className="page"><div className="state"><p>Kein Projekt ausgewählt.</p></div></div>;
  }

  // ---------- 1. Umbenennen ----------
  async function speichern(e) {
    e.preventDefault();
    if (!name.trim()) return notify('Name darf nicht leer sein', 'error');
    setBusy(true);
    try {
      await api.updateProject(projectId, { name: name.trim(), description });
      notify('Projekt gespeichert', 'success');
      await onChanged();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- 2. Mitglieder ----------
  async function hinzufuegen(e) {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      await api.addMember(projectId, email.trim());
      setEmail('');
      notify('Mitglied hinzugefügt', 'success');
      loadMembers();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function entfernen(m) {
    if (!confirm(`${m.name ?? m.email} wirklich aus dem Projekt entfernen?`)) return;
    try {
      await api.removeMember(projectId, m.user_id ?? m.id);
      notify('Mitglied entfernt', 'success');
      loadMembers();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  // ---------- 3. Archivieren ----------
  async function archivieren() {
    if (!confirm('Projekt archivieren? Danach ist es schreibgeschützt.')) return;
    try {
      await api.archiveProject(projectId);
      notify('Projekt archiviert', 'success');
      await onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const aktive = members.filter((m) => m.active !== false);
  const ehemalige = members.filter((m) => m.active === false);

  return (
    <div className="page">
      {!isOwner && (
        <div className="state" role="note"><p>Nur die Projektleitung kann Einstellungen ändern.</p></div>
      )}
      {archived && (
        <div className="state" role="note"><p>Dieses Projekt ist archiviert und schreibgeschützt.</p></div>
      )}

      {/* Projekt bearbeiten */}
      <section className="card">
        <h3>Projekt</h3>
        <form onSubmit={speichern}>
          <label>
            Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)}
              disabled={!darfAendern} required />
          </label>
          <label>
            Beschreibung
            <textarea className="input" value={description ?? ''} onChange={(e) => setDescription(e.target.value)}
              disabled={!darfAendern} rows={3} />
          </label>
          {darfAendern && (
            <button type="submit" className="btn btn-primary" disabled={busy}>Speichern</button>
          )}
        </form>
      </section>

      {/* Mitglieder */}
      <section className="card">
        <h3>Mitglieder ({aktive.length})</h3>
        <ul className="member-list">
          {aktive.map((m) => (
            <li key={m.user_id ?? m.id}>
              <strong>{m.name}</strong> <span className="muted">{m.email}</span>{' '}
              {m.role === 'owner' ? (
                <span className="badge">Leitung</span>
              ) : (
                darfAendern && (
                  <button type="button" className="btn btn-secondary" onClick={() => entfernen(m)}>Entfernen</button>
                )
              )}
            </li>
          ))}
        </ul>
        {darfAendern && (
          <form onSubmit={hinzufuegen}>
            <input className="input" type="email" placeholder="E-Mail des neuen Mitglieds"
              value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn btn-primary">Hinzufügen</button>
          </form>
        )}

        {ehemalige.length > 0 && (
          <>
            <h4>Nicht mehr im Projekt</h4>
            <ul className="member-list">
              {ehemalige.map((m) => (
                <li key={m.user_id ?? m.id} className="muted">
                  {m.name} <span>{m.email}</span> <span className="badge">nicht mehr im Projekt</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* Archivieren */}
      {darfAendern && (
        <section className="card">
          <h3>Projekt archivieren</h3>
          <p className="muted">Ein archiviertes Projekt kann nicht mehr bearbeitet werden.</p>
          <button type="button" className="btn btn-danger" onClick={archivieren}>Archivieren</button>
        </section>
      )}
    </div>
  );
}
