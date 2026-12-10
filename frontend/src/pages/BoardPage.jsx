import { useState } from 'react';
import FilterBar from '../components/FilterBar';
import KanbanBoard from '../components/KanbanBoard';
import { ColumnModal, DeleteColumnModal } from '../components/ColumnDialogs';
import { EmptyState, ErrorState, LoadingState } from '../components/States';
import { IconBoard, IconRefresh } from '../components/Icons';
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
        {board.canManageColumns && board.hiddenCount > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={board.restoreColumns} title="Lokal ausgeblendete Spalten wieder anzeigen"><IconRefresh size={14} /> {board.hiddenCount} ausgeblendete Spalte(n) anzeigen</button>
        )}
      </div>
      {board.uncertain && (
        <p className="notice notice-warn">Die Spaltenzuordnung konnte nicht eindeutig aus den Backend-Daten bestimmt werden. Bitte prüfe, ob Aufgaben in der richtigen Spalte stehen.</p>
      )}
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
          onSubmit={(values) => {
            if (columnModal.column) board.editColumn(columnModal.column.key, values);
            else {
              board.addColumn(values.name);
              notify('Spalte angelegt (lokal gespeichert)', 'success');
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
            board.removeColumn(deleting.key);
            notify(`Spalte „${deleting.name}“ gelöscht`, 'success');
          }}
        />
      )}
    </div>
  );
}

