import { useState } from 'react';
import FilterBar from '../components/FilterBar';
import KanbanBoard from '../components/KanbanBoard';
import { ColumnModal, DeleteColumnModal } from '../components/ColumnDialogs';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { IconBoard } from '../components/Icons';
import { matchesFilters } from '../lib/filters';
import { useToast } from '../context/toastContext';
 
export default function BoardPage({ board, user, filters, onFilters, hasProjects, onOpenTask, onCreateTask, onNewProject }) {
  const notify = useToast();
  const [columnModal, setColumnModal] = useState(null); // { column? } | null
  const [deleting, setDeleting] = useState(null);
 
  if (!hasProjects) {
    return <div className="page"><section className="card"><EmptyState icon={<IconBoard size={30} />} title="Noch kein Projekt"
      action={<button type="button" className="btn btn-primary" onClick={onNewProject}>Projekt anlegen</button>}>Ein Kanban-Board gehört immer zu einem Projekt.</EmptyState></section></div>;
  }
  if (board.status === 'error') return <div className="page"><ErrorState message={board.error} onRetry={board.reload} /></div>;
  if (board.status !== 'ready' || !board.project) return <div className="page"><LoadingState label="Board wird geladen …" /></div>;
 
  const labelsByTask = board.labelsByTask;
  const visibleCount = board.tasks.filter((t) => matchesFilters(t, filters, { userId: user.id, labelsByTask })).length;
 
  return (
    <div className="board-page">
      <div className="board-toolbar">
        <FilterBar filters={filters} onChange={onFilters} members={board.members} labels={board.labels} resultCount={visibleCount} totalCount={board.tasks.length} />
      </div>
      {board.tasks.length === 0 && (
        <p className="notice">Dieses Board ist noch leer. Lege mit „Aufgabe hinzufügen“ die erste Aufgabe an.</p>
      )}
      <KanbanBoard
        board={board}
        filters={filters}
        userId={user.id}
        onOpenTask={onOpenTask}
        onCreateTask={onCreateTask}
        onAddColumn={() => setColumnModal({})}
        onEditColumn={(column) => setColumnModal({ column })}
        onDeleteColumn={(column) => setDeleting(column)}
      />
 
      {columnModal && (
        <ColumnModal
          column={columnModal.column}
          onClose={() => setColumnModal(null)}
          onSubmit={async (values) => {
            // F-05: wird im Backend gespeichert, Fehler zeigt das Formular an
            if (columnModal.column) await board.editColumn(columnModal.column.key, values);
            else {
              await board.addColumn(values);
              notify('Spalte angelegt', 'success');
            }
          }}
        />
      )}
      {deleting && (
        <DeleteColumnModal
          column={deleting}
          count={(board.grouped[deleting.key] || []).length}
          others={board.columns.filter((c) => c.key !== deleting.key)}
          onClose={() => setDeleting(null)}
          onConfirm={async (targetKey) => {
            if (targetKey) {
              const ids = board.grouped[deleting.key].map((t) => t.id);
              const next = Object.fromEntries(board.columns.map((c) => [c.key, board.grouped[c.key].map((t) => t.id)]));
              next[deleting.key] = [];
              next[targetKey] = [...next[targetKey], ...ids];
              await board.applyOrder(next);
            }
            await board.removeColumn(deleting.key);
            notify(`Spalte „${deleting.name}“ gelöscht`, 'success');
          }}
        />
      )}
    </div>
  );
}
 
 