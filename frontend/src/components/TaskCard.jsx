import { forwardRef } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { dueState, formatDate } from '../lib/dates';
import Avatar from './Avatar';
import { LabelChip, PriorityBadge } from './Badges';
import { IconCalendar } from './Icons';
 
// Reine Darstellung der Karte (wird auch im DragOverlay verwendet)
export const TaskCardView = forwardRef(function TaskCardView(
  { task, labels = [], assigneeName, assigneeRemoved = false, done, onOpen, style, className = '', ...rest },
  ref
) {
  const due = dueState(task.due_date, done);
  return (
    <article
      ref={ref}
      style={style}
      className={`task-card ${className}`}
      onClick={onOpen}
      aria-label={`${task.key}: ${task.title}`}
      {...rest}
    >
      <div className="task-card-top">
        <span className="task-key">{task.key}</span>
        <PriorityBadge priority={task.priority} />
      </div>
      <h3 className="task-title">{task.title}</h3>
      {labels.length > 0 && (
        <div className="task-labels">
          {labels.map((l) => <LabelChip key={l.id} label={l} />)}
        </div>
      )}
      <div className="task-card-bottom">
        {task.due_date ? (
          <span className={`due due-${due || 'done'}`} title="Fälligkeitsdatum">
            <IconCalendar size={13} /> {formatDate(task.due_date)}
          </span>
        ) : <span />}
        {assigneeName ? (
          <span className="task-assignee">
            {/* F-02: Zuweisung an ein entferntes Mitglied bleibt sichtbar, aber markiert */}
            {assigneeRemoved && <span className="badge badge-muted">nicht mehr im Projekt</span>}
            <Avatar name={assigneeName} size={22} title={assigneeRemoved ? `${assigneeName} (nicht mehr im Projekt)` : assigneeName} />
          </span>
        ) : <span className="unassigned" title="Nicht zugewiesen" />}
      </div>
    </article>
  );
});
 
export default function SortableTaskCard({ task, columnKey, disabled, onOpen, ...props }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { type: 'task', columnKey },
    disabled,
  });
 
  const onKeyDown = (e) => {
    if (e.key === 'Enter' && e.target === e.currentTarget) {
      e.preventDefault();
      onOpen();
    } else {
      listeners?.onKeyDown?.(e);
    }
  };
 
  return (
    <TaskCardView
      ref={setNodeRef}
      task={task}
      onOpen={onOpen}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={isDragging ? 'is-dragging' : ''}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      {...props}
    />
  );
}
 