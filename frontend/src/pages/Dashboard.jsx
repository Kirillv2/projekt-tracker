import ProjectOverview from '../components/ProjectOverview';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { IconFolder } from '../components/Icons';

// Übersichtsseite: Kennzahlen, Fortschritt, Aktivität, Team
export default function Dashboard({ board, user, hasProjects, onOpenTask, onNavigate, onNewProject }) {
  if (!hasProjects) {
    return (
      <div className="page">
        <section className="card">
          <EmptyState
            icon={<IconFolder size={30} />}
            title="Willkommen bei TaskFlow"
            action={<button type="button" className="btn btn-primary" onClick={onNewProject}>Erstes Projekt anlegen</button>}
          >
            Du bist noch in keinem Projekt. Lege ein Projekt an oder lass dich von der Projektleitung hinzufügen.
          </EmptyState>
        </section>
      </div>
    );
  }
  if (board.status === 'error') return <div className="page"><ErrorState message={board.error} onRetry={board.reload} /></div>;
  if (board.status !== 'ready' || !board.project) return <div className="page"><LoadingState label="Projekt wird geladen …" /></div>;
  return <ProjectOverview board={board} user={user} onOpenTask={onOpenTask} onNavigate={onNavigate} />;
}
