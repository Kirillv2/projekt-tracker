import { IconMenu, IconPlus } from './Icons';

export default function Header({ title, project, onMenu, onNewTask, canCreate }) {
  return (
    <header className="header">
      <button type="button" className="icon-button header-menu" onClick={onMenu} aria-label="Navigation öffnen"><IconMenu /></button>
      <div className="header-title">
        {project && <span className="crumb">{project.name} <span aria-hidden="true">/</span></span>}
        <h1>{title}</h1>
        {project?.archived && <span className="badge badge-muted">Archiviert · schreibgeschützt</span>}
      </div>
      {canCreate && (
        <button type="button" className="btn btn-primary" onClick={onNewTask}><IconPlus size={15} /> <span className="btn-text">Neue Aufgabe</span></button>
      )}
    </header>
  );
}
