
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/endpoints';
import Header from '../components/Header';
import MyTasks from '../components/MyTasks';
import ProjectModal from '../components/ProjectModal';
import Sidebar from '../components/Sidebar';
import TaskDetail from '../components/TaskDetail';
import TaskModal from '../components/TaskModal';
import { useToast } from '../context/toastContext';
import { useProjectBoard } from '../hooks/useProjectBoard';
import { emptyFilters } from '../lib/filters';
import ActivityPage from './ActivityPage';
import BoardPage from './BoardPage';
import Dashboard from './Dashboard';
import NotificationsPage from './NotificationsPage';
import SettingsPage from './SettingsPage';
const TITLES = {
  
overview: 'Übersicht',
  
board: 'Kanban-Board',
  
mytasks: 'Meine Aufgaben',
  
activity: 'Aktivität',
  
notifications: 'Benachrichtigungen',
  
settings: 'Einstellungen',
};
const read = (k) => {
  
try {
    
return localStorage.getItem(k);
  
} catch {
    
return null;
  
}
};

// Rahmen der angemeldeten Anwendung: Navigation, Projektwahl, gemeinsame Dialoge
export default function Workspace({ user, onLogout }) {
  const notify = useToast();
  const [projects, setProjects] = useState([]);
  const [projectsState, setProjectsState] = useState({
    status: 'loading',
    error: null,
  });
  const [selectedId, setSelectedId] = useState(
    () => Number(read('pt-project')) || null
  );
  const [view, setView] = useState(() => read('pt-view') || 'board');
  const [navOpen, setNavOpen] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [taskModal, setTaskModal] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [projectModal, setProjectModal] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(null);

  const board = useProjectBoard(selectedId);

  const loadProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
      setProjectsState({ status: 'ready', error: null });
      setSelectedId((cur) =>
        list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null
      );
    } catch (err) {
      setProjectsState({ status: 'error', error: err.message });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    try {
      if (selectedId) {
        localStorage.setItem('pt-project', String(selectedId));
      }
      localStorage.setItem('pt-view', view);
    } catch {
      // ignorieren
    }
  }, [selectedId, view]);

  // "Meine Aufgaben" öffnet eine Aufgabe eines anderen Projekts
  useEffect(() => {
    if (
      pendingOpen &&
      board.status === 'ready' &&
      board.projectId === pendingOpen.projectId
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDetailId(pendingOpen.taskId);
      setPendingOpen(null);
    }
  }, [pendingOpen, board.status, board.projectId]);

  function selectProject(id) {
    if (id === selectedId) return;

    setSelectedId(id);
    setFilters(emptyFilters);
    setDetailId(null);
    setTaskModal(null);
  }

  function navigate(next) {
    setView(next);
    setNavOpen(false);
  }

  const openFromMyTasks = (task) => {
    selectProject(task.project.id);
    setView('board');
    setPendingOpen({
      projectId: task.project.id,
      taskId: task.id,
    });
  };

  const hasProjects = projects.length > 0;
  const boardReady = board.status === 'ready' && board.project;
  const canCreate = view !== 'mytasks' && view !== 'notifications' && boardReady && !board.readOnly;

  const selectedProject =
    view === 'mytasks' || view === 'notifications'
      ? null
      : boardReady
        ? board.project
        : projects.find((p) => p.id === selectedId);

  let page;

  if (projectsState.status === 'error') {
    page = (
      <div className="page">
        <div className="state state-error" role="alert">
          <h3>Projekte konnten nicht geladen werden</h3>
          <p>{projectsState.error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadProjects}
          >
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  } else if (projectsState.status === 'loading') {
    page = (
      <div className="page">
        <div className="state" role="status">
          <span className="spinner" />
          <p>Wird geladen …</p>
        </div>
      </div>
    );
  } else if (view === 'overview') {
    page = (
      <Dashboard
        board={board}
        user={user}
        hasProjects={hasProjects}
        onOpenTask={setDetailId}
        onNavigate={navigate}
        onNewProject={() => setProjectModal(true)}
      />
    );
  } else if (view === 'mytasks') {
    page = (
      <MyTasks
        key={projects.map((p) => p.id).join()}
        projects={projects}
        user={user}
        onOpenTask={openFromMyTasks}
      />
    );
  } else if (view === 'activity') {
  
page = (
      
<ActivityPage
        
board={board}
        
hasProjects={hasProjects}
        
onOpenTask={setDetailId}
      
/>
    
);
  
} else if (view === 'notifications') {
    
page = <NotificationsPage />;
  
} else if (view === 'settings') {
    
page = (
      
<SettingsPage
        
board={board}
        
user={user}
        
hasProjects={hasProjects}
        
onChanged={async () => {
          
await loadProjects();
          
board.reload?.();
        
}}
      
/>
    
);
  } else {
    page = (
      <BoardPage
        board={board}
        user={user}
        filters={filters}
        onFilters={setFilters}
        hasProjects={hasProjects}
        onOpenTask={setDetailId}
        onCreateTask={(columnKey) => setTaskModal({ columnKey })}
        onNewProject={() => setProjectModal(true)}
      />
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        projects={projects}
        projectsStatus={projectsState.status}
        selectedId={selectedId}
        view={view}
        onNavigate={navigate}
        onSelectProject={(id) => {
          selectProject(id);
          if (view === 'mytasks' || view === 'notifications') {
            setView('board');
          }
          setNavOpen(false);
        }}
        onNewProject={() => {
          setProjectModal(true);
          setNavOpen(false);
        }}
        onLogout={onLogout}
        open={navOpen}
        onClose={() => setNavOpen(false)}
      />

      <div className="main">
        <Header
          title={TITLES[view] || 'TaskFlow'}
          project={selectedProject}
          onMenu={() => setNavOpen(true)}
          canCreate={canCreate}
          onNewTask={() => setTaskModal({})}
        />

        <main className={`content content-${view}`}>
          {page}
        </main>
      </div>

      {taskModal && boardReady && (
        <TaskModal
          board={board}
          task={taskModal.task}
          initialColumnKey={taskModal.columnKey}
          onClose={() => setTaskModal(null)}
          onSaved={(t) =>
            notify(
              taskModal.task
                ? 'Änderungen gespeichert'
                : `${t.key} wurde erstellt`,
              'success'
            )
          }
        />
      )}

      {detailId &&
        boardReady &&
        board.tasks.some((t) => t.id === detailId) && (
          <TaskDetail
            key={detailId}
            taskId={detailId}
            board={board}
            onClose={() => setDetailId(null)}
            onEdit={() =>
              setTaskModal({
                task: board.tasks.find((t) => t.id === detailId),
              })
            }
          />
        )}

      {projectModal && (
        <ProjectModal
          onClose={() => setProjectModal(false)}
          onCreated={async (project) => {
            await loadProjects();
            selectProject(project.id);
            setView('board');
            notify(`Projekt „${project.name}“ angelegt`, 'success');
          }}
        />
      )}
    </div>
  );
}
