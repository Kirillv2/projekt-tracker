import { useMemo, useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, closestCorners, pointerWithin,
  rectIntersection, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, horizontalListSortingStrategy, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { matchesFilters, hasActiveFilters } from '../lib/filters';
import { useToast } from '../context/toastContext';
import KanbanColumn from './KanbanColumn';
import { TaskCardView } from './TaskCard';
import { IconPlus } from './Icons';
 
function collisionDetection(args) {
  const type = args.active.data.current?.type;
  const containers = args.droppableContainers;
  if (type === 'column') {
    return closestCenter({ ...args, droppableContainers: containers.filter((c) => c.data.current?.type === 'column') });
  }
  const hits = pointerWithin(args);
  const pool = hits.length ? hits : rectIntersection(args);
  const byId = new Map(containers.map((c) => [c.id, c]));
  const colHit = pool.find((h) => byId.get(h.id)?.data.current?.type === 'column');
  if (!colHit) return pool.length ? pool : closestCorners(args);
  const colKey = byId.get(colHit.id).data.current.columnKey;
  const inColumn = containers.filter((c) => c.data.current?.type === 'task' && c.data.current.columnKey === colKey);
  if (inColumn.length === 0) return [colHit];
  return closestCenter({ ...args, droppableContainers: inColumn }).slice(0, 1);
}
 
export default function KanbanBoard({ board, filters, userId, onOpenTask, onCreateTask, onEditColumn, onDeleteColumn, onAddColumn }) {
  const notify = useToast();
  const { columns, grouped, tasks, labelsByTask, allMembers, readOnly, canManageColumns } = board;
  const [dragItems, setDragItems] = useState(null);
  const [activeTask, setActiveTask] = useState(null);
  const [activeColumn, setActiveColumn] = useState(null);
 
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Auf Touch-Geräten erst nach kurzem Halten ziehen, damit Scrollen weiter möglich bleibt
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    })
  );
 
  const tasksById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  // F-02: alle Mitglieder (auch entfernte), damit deren Aufgaben nicht als "Nicht zugewiesen" erscheinen
  const memberById = useMemo(() => new Map(allMembers.map((m) => [m.id, m])), [allMembers]);
  const base = useMemo(
    () => Object.fromEntries(columns.map((c) => [c.key, (grouped[c.key] || []).map((t) => t.id)])),
    [columns, grouped]
  );
  const items = dragItems ?? base;
 
  const filtersActive = hasActiveFilters(filters);
  const visible = useMemo(() => {
    const set = new Set();
    for (const t of tasks) if (matchesFilters(t, filters, { userId, labelsByTask })) set.add(t.id);
    return set;
  }, [tasks, filters, userId, labelsByTask]);
 
  const containerOf = (list, id) => Object.keys(list).find((k) => list[k].includes(id));
 
  function onDragStart({ active }) {
    if (active.data.current?.type === 'column') {
      setActiveColumn(columns.find((c) => c.key === active.id));
    } else {
      setDragItems(base);
      setActiveTask(tasksById.get(active.id));
    }
  }
 
  function onDragOver({ active, over }) {
    if (active.data.current?.type !== 'task' || !over || !dragItems) return;
    const from = containerOf(dragItems, active.id);
    const overType = over.data.current?.type;
    const to = overType === 'column' ? over.id : containerOf(dragItems, over.id);
    if (!from || !to || from === to) return;
 
    setDragItems((cur) => {
      const target = cur[to];
      let index = target.length;
      if (overType === 'task') {
        const overIndex = target.indexOf(over.id);
        const translated = active.rect.current.translated;
        const below = translated && translated.top > over.rect.top + over.rect.height / 2;
        index = overIndex + (below ? 1 : 0);
      }
      return {
        ...cur,
        [from]: cur[from].filter((id) => id !== active.id),
        [to]: [...target.slice(0, index), active.id, ...target.slice(index)],
      };
    });
  }
 
  async function onDragEnd({ active, over }) {
    const type = active.data.current?.type;
    setActiveTask(null);
    setActiveColumn(null);
 
    if (type === 'column') {
      if (over && over.id !== active.id) {
        const keys = columns.map((c) => c.key);
        board.reorderColumns(arrayMove(keys, keys.indexOf(active.id), keys.indexOf(over.id)))
          .catch((err) => notify(err.message, 'error'));
      }
      return;
    }
 
    let final = dragItems;
    setDragItems(null);
    if (!final) return;
    if (over && over.data.current?.type === 'task') {
      const c = containerOf(final, active.id);
      if (c && c === containerOf(final, over.id)) {
        const list = final[c];
        final = { ...final, [c]: arrayMove(list, list.indexOf(active.id), list.indexOf(over.id)) };
      }
    }
    if (columns.every((c) => final[c.key].join() === base[c.key].join())) return;
    try {
      await board.applyOrder(final);
    } catch (err) {
      notify(`Verschieben fehlgeschlagen: ${err.message}`, 'error');
    }
  }
 
  function onDragCancel() {
    setDragItems(null);
    setActiveTask(null);
    setActiveColumn(null);
  }
 
  const lastKey = columns[columns.length - 1]?.key;
 
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div className="board" role="list" aria-label="Kanban-Board">
        <SortableContext items={columns.map((c) => c.key)} strategy={horizontalListSortingStrategy}>
          {columns.map((c) => (
            <KanbanColumn
              key={c.key}
              column={c}
              taskIds={items[c.key].filter((id) => visible.has(id))}
              totalCount={items[c.key].length}
              tasksById={tasksById}
              labelsByTask={labelsByTask}
              memberById={memberById}
              filtersActive={filtersActive}
              readOnly={readOnly}
              canManage={canManageColumns}
              isLast={c.key === lastKey && columns.length > 1}
              onOpenTask={onOpenTask}
              onAddTask={() => onCreateTask(c.key)}
              onEditColumn={() => onEditColumn(c)}
              onDeleteColumn={() => onDeleteColumn(c)}
            />
          ))}
        </SortableContext>
        {canManageColumns && (
          <button type="button" className="add-column" onClick={onAddColumn}><IconPlus size={15} /> Spalte hinzufügen</button>
        )}
      </div>
      <DragOverlay dropAnimation={{ duration: 180 }}>
        {activeTask && (
          <TaskCardView
            task={activeTask}
            labels={labelsByTask[activeTask.id] || []}
            assigneeName={memberById.get(activeTask.assignee_id)?.name}
            assigneeRemoved={memberById.get(activeTask.assignee_id)?.active === false}
            className="is-overlay"
          />
        )}
        {activeColumn && <div className="column column-overlay"><header className="column-header"><h2 className="column-title">{activeColumn.name}</h2></header></div>}
      </DragOverlay>
    </DndContext>
  );
}
 