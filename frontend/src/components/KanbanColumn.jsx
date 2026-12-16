import { useEffect, useRef, useState } from 'react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import SortableTaskCard from './TaskCard';
import { IconDots, IconEdit, IconGrip, IconPlus, IconTrash } from './Icons';
 
function ColumnMenu({ onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button type="button" className="icon-button icon-button-sm" onClick={() => setOpen((o) => !o)} aria-label="Spaltenmenü" aria-expanded={open}><IconDots size={16} /></button>
      {open && (
        <div className="popover popover-right" role="menu">
          <button type="button" role="menuitem" className="menu-item" onClick={() => { setOpen(false); onEdit(); }}><IconEdit size={14} /> Umbenennen &amp; WIP-Limit</button>
          <button type="button" role="menuitem" className="menu-item menu-item-danger" onClick={() => { setOpen(false); onDelete(); }}><IconTrash size={14} /> Spalte löschen</button>
        </div>
      )}
    </div>
  );
}
 
export default function KanbanColumn({
  column, taskIds, totalCount, tasksById, labelsByTask, memberById, filtersActive, readOnly, canManage,
  isLast, onOpenTask, onAddTask, onEditColumn, onDeleteColumn,
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } = useSortable({
    id: column.key,
    data: { type: 'column', columnKey: column.key },
    disabled: !canManage,
  });
 
  const wip = column.wipLimit;
  const overLimit = wip != null && totalCount > wip;
  const atLimit = wip != null && totalCount === wip;
 
  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`column ${isDragging ? 'is-dragging' : ''} ${isOver ? 'is-over' : ''} ${overLimit ? 'is-over-limit' : ''}`}
      aria-label={`Spalte ${column.name}`}
    >
      <header className="column-header">
        {canManage && (
          <button type="button" ref={setActivatorNodeRef} className="column-grip" {...attributes} {...listeners} aria-label={`Spalte ${column.name} verschieben`} title="Spalte verschieben">
            <IconGrip size={14} />
          </button>
        )}
        <h2 className="column-title" title={column.local ? 'Lokale Spalte (noch nicht im Backend gespeichert)' : undefined}>{column.name}</h2>
        <span className="count" aria-label={`${taskIds.length} Aufgaben`}>{filtersActive ? `${taskIds.length}/${totalCount}` : totalCount}</span>
        {wip != null && (
          <span className={`wip ${overLimit ? 'wip-over' : atLimit ? 'wip-full' : ''}`} title={`WIP-Limit: höchstens ${wip} Aufgaben gleichzeitig`}>
            WIP {totalCount}/{wip}
          </span>
        )}
        {canManage && <ColumnMenu onEdit={onEditColumn} onDelete={onDeleteColumn} />}
      </header>
      {overLimit && <p className="wip-warning">WIP-Limit überschritten</p>}
 
      <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
        <div className="column-body">
          {taskIds.map((id) => {
            const task = tasksById.get(id);
            if (!task) return null;
            return (
              <SortableTaskCard
                key={id}
                task={task}
                columnKey={column.key}
                disabled={readOnly}
                labels={labelsByTask[id] || []}
                assigneeName={memberById.get(task.assignee_id)?.name}
                assigneeRemoved={memberById.get(task.assignee_id)?.active === false}
                done={isLast}
                onOpen={() => onOpenTask(id)}
              />
            );
          })}
          {taskIds.length === 0 && (
            <div className="column-empty">{filtersActive && totalCount > 0 ? 'Keine Treffer' : 'Aufgaben hierher ziehen'}</div>
          )}
        </div>
      </SortableContext>
 
      {!readOnly && (
        <button type="button" className="add-task" onClick={onAddTask}><IconPlus size={14} /> Aufgabe hinzufügen</button>
      )}
    </section>
  );
}
 