import ActivityFeed from '../components/ActivityFeed';
import { ErrorState, LoadingState } from '../components/States';
import { useProjectActivity } from '../hooks/useProjectActivity';

function Feed({ board, onOpenTask }) {
  const activity = useProjectActivity(board.projectId, board.tasks, 25);
  return (
    <section className="card">
      <div className="card-head"><h3>Letzte Änderungen</h3></div>
      <p className="muted small">Zusammengestellt aus den Verläufen der zuletzt bearbeiteten Aufgaben.</p>
      <ActivityFeed state={activity} board={board} onOpenTask={onOpenTask} />
    </section>
  );
}

export default function ActivityPage({ board, hasProjects, onOpenTask }) {
  if (!hasProjects) return <div className="page"><p className="muted">Lege zuerst ein Projekt an.</p></div>;
  if (board.status === 'error') return <div className="page"><ErrorState message={board.error} onRetry={board.reload} /></div>;
  if (board.status !== 'ready') return <div className="page"><LoadingState /></div>;
  return <div className="page"><Feed board={board} onOpenTask={onOpenTask} /></div>;
}
