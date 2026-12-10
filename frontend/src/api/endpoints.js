// Alle Aufrufe, die das bestehende Backend tatsächlich anbietet (siehe backend/routes).
import { request } from './client';

const p = (id) => `/projects/${id}`;

export const api = {
  me: () => request('/auth/me'),

  listProjects: () => request('/projects'),
  createProject: (body) => request('/projects', { method: 'POST', body }),
  getProject: (id) => request(p(id)),
  listMembers: (id) => request(`${p(id)}/members`),
  addMember: (id, email) => request(`${p(id)}/members`, { method: 'POST', body: { email } }),
    updateProject: (id, body) => request(p(id), { method: 'PATCH', body }),
  archiveProject: (id) => request(`${p(id)}/archive`, { method: 'POST' }),
  removeMember: (id, userId) => request(`${p(id)}/members/${userId}`, { method: 'DELETE' }),

  // Liefert u. a. byStatus = [{ status, count }] in Spaltenreihenfolge (die einzige Quelle für Spaltennamen)
  getDashboard: (id) => request(`/dashboard/${id}`),

  listTasks: (id) => request(`${p(id)}/tasks`),
  createTask: (id, body) => request(`${p(id)}/tasks`, { method: 'POST', body }),
  updateTask: (id, taskId, body) => request(`${p(id)}/tasks/${taskId}`, { method: 'PATCH', body }),
  deleteTask: (id, taskId) => request(`${p(id)}/tasks/${taskId}`, { method: 'DELETE' }),
  listActivities: (id, taskId) => request(`${p(id)}/tasks/${taskId}/activities`),

  listComments: (id, taskId) => request(`${p(id)}/tasks/${taskId}/comments`),
  addComment: (id, taskId, body) =>
    request(`${p(id)}/tasks/${taskId}/comments`, { method: 'POST', body: { body } }),

  listSubtasks: (id, taskId) => request(`${p(id)}/tasks/${taskId}/subtasks`),
  addSubtask: (id, taskId, title) =>
    request(`${p(id)}/tasks/${taskId}/subtasks`, { method: 'POST', body: { title } }),
  updateSubtask: (id, taskId, subId, body) =>
    request(`${p(id)}/tasks/${taskId}/subtasks/${subId}`, { method: 'PATCH', body }),
  deleteSubtask: (id, taskId, subId) =>
    request(`${p(id)}/tasks/${taskId}/subtasks/${subId}`, { method: 'DELETE' }),

  listLabels: (id) => request(`${p(id)}/labels`),
  createLabel: (id, body) => request(`${p(id)}/labels`, { method: 'POST', body }),
  listLabelTasks: (id, labelId) => request(`${p(id)}/labels/${labelId}/tasks`),
  attachLabel: (id, taskId, labelId) =>
    request(`${p(id)}/tasks/${taskId}/labels`, { method: 'POST', body: { label_id: labelId } }),
  detachLabel: (id, taskId, labelId) =>
    request(`${p(id)}/tasks/${taskId}/labels/${labelId}`, { method: 'DELETE' }),
};

/*
 * NICHT im Backend vorhanden (daher nur lokale Übergangslösung, siehe lib/columns.js):
 *  - Spalten auflisten / anlegen / umbenennen / löschen / sortieren / WIP-Limit setzen
 *  - projektübergreifende Aufgabenliste ("Meine Aufgaben") – wird aus den Projekt-Endpunkten zusammengesetzt
 *  - projektweiter Aktivitäts-Feed – wird aus /tasks/:id/activities zusammengesetzt
 */
