
import Avatar from './Avatar';
import {
  IconActivity,
  IconBoard,
  IconCheckCircle,
  IconLogout,
  IconOverview,
  IconPlus,
  IconX,
} from './Icons';

const NAV = [
  { id: 'overview', label: 'Übersicht', icon: IconOverview },
  { id: 'board', label: 'Kanban-Board', icon: IconBoard },
  { id: 'mytasks', label: 'Meine Aufgaben', icon: IconCheckCircle },
  { id: 'activity', label: 'Aktivität', icon: IconActivity },
  { id: 'notifications', label: 'Benachrichtigungen', icon: IconActivity },
];

export default function Sidebar({
  user,
  projects,
  projectsStatus,
  selectedId,
  view,
  onNavigate,
  onSelectProject,
  onNewProject,
  onLogout,
  open,
  onClose,
}) {
  return (
    <>
      {open && <div className="sidebar-backdrop" onClick={onClose} />}

      <aside
        className={`sidebar ${open ? 'is-open' : ''}`}
        aria-label="Hauptnavigation"
      >
        <div className="sidebar-top">
          <div className="brand">
            <span className="brand-mark">T</span> TaskFlow
          </div>
          <button
            type="button"
            className="icon-button sidebar-close"
            onClick={onClose}
            aria-label="Navigation schließen"
          >
            <IconX />
          </button>
        </div>

        <nav className="nav" aria-label="Bereiche">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`nav-item ${view === id ? 'is-active' : ''}`}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => onNavigate(id)}
            >
              <Icon size={17} /> {label}
            </button>
          ))}

          <button
            type="button"
            className="nav-item is-disabled"
            disabled
            title="Noch nicht verfügbar"
          >
            Einstellungen <span className="soon">Bald</span>
          </button>
        </nav>

        <div className="sidebar-section">
          <div className="sidebar-heading">
            <span>Projekte</span>
            <button
              type="button"
              className="icon-button icon-button-sm"
              onClick={onNewProject}
              aria-label="Neues Projekt"
            >
              <IconPlus size={14} />
            </button>
          </div>

          <div className="project-list">
            {projectsStatus === 'loading' && (
              <p className="sidebar-note">Projekte werden geladen …</p>
            )}

            {projectsStatus === 'ready' && projects.length === 0 && (
              <p className="sidebar-note">Noch keine Projekte.</p>
            )}

            {projects.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`project-item ${p.id === selectedId ? 'is-active' : ''}`}
                onClick={() => onSelectProject(p.id)}
              >
                <span className="project-key">{p.key}</span>
                <span className="project-name">{p.name}</span>
                {p.archived && <span className="soon">Archiv</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="sidebar-user">
          <Avatar name={user.name} size={32} />
          <div className="sidebar-user-text">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={onLogout}
            aria-label="Ausloggen"
            title="Ausloggen"
          >
            <IconLogout />
          </button>
        </div>
      </aside>
    </>
  );
}
