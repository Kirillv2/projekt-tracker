import { IconAlert } from './Icons';

export function LoadingState({ label = 'Wird geladen …' }) {
  return (
    <div className="state" role="status">
      <span className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="state state-error" role="alert">
      <IconAlert size={28} />
      <h3>Das hat nicht geklappt</h3>
      <p>{message}</p>
      {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Erneut versuchen</button>}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }) {
  return (
    <div className="state">
      {icon}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
