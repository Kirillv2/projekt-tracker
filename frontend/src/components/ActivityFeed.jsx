import { describeActivity } from '../lib/activityText';
import { timeAgo } from '../lib/dates';
import Avatar from './Avatar';
import { EmptyState, ErrorState, LoadingState } from './States';
import { IconActivity } from './Icons';

export default function ActivityFeed({ state, board, limit, onOpenTask }) {
  const names = {
    columnNameById: Object.fromEntries(board.columns.filter((c) => c.serverId != null).map((c) => [c.serverId, c.name])),
    memberNameById: Object.fromEntries(board.members.map((m) => [m.id, m.name])),
  };
  if (state.status === 'loading' && state.items.length === 0) return <LoadingState label="Aktivitäten werden geladen …" />;
  if (state.status === 'error') return <ErrorState message={state.error} />;
  const items = limit ? state.items.slice(0, limit) : state.items;
  if (items.length === 0) {
    return <EmptyState icon={<IconActivity size={26} />} title="Noch keine Aktivitäten">Sobald Aufgaben erstellt oder geändert werden, erscheint hier der Verlauf.</EmptyState>;
  }
  return (
    <ul className="feed">
      {items.map((a) => (
        <li key={`${a.task.id}-${a.id}`}>
          <Avatar name={a.user_name} size={28} />
          <div>
            <p>
              <strong>{a.user_name}</strong> {describeActivity(a, names)}{' '}
              <button type="button" className="link" onClick={() => onOpenTask(a.task.id)}>{a.task.key} · {a.task.title}</button>
            </p>
            <span className="muted">{timeAgo(a.created_at)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
