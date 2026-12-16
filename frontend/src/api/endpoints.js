 
import { request, downloadFile } from './client';
 
const p = (id) => `/projects/${id}`;
 
export const api = {
  // Authentifizierung
  me: () => request('/auth/me'),
 
  // Projekte und Mitglieder
  listProjects: () => request('/projects'),
  createProject: (body) => request('/projects', { method: 'POST', body }),
  getProject: (id) => request(p(id)),
  listMembers: (id) => request(`${p(id)}/members`),
  addMember: (id, email) =>
    request(`${p(id)}/members`, { method: 'POST', body: { email } }),
  updateProject: (id, body) => request(p(id), { method: 'PATCH', body }),
  archiveProject: (id) => request(`${p(id)}/archive`, { method: 'POST' }),
  removeMember: (id, userId) =>
    request(`${p(id)}/members/${userId}`, { method: 'DELETE' }),
  // F-05: Board-Spalten (Backend statt localStorage)
  listColumns: (id) => request(`${p(id)}/columns`),
  createColumn: (id, body) =>
    request(`${p(id)}/columns`, { method: 'POST', body }),
  updateColumn: (id, columnId, body) =>
    request(`${p(id)}/columns/${columnId}`, { method: 'PATCH', body }),
  deleteColumn: (id, columnId) =>
    request(`${p(id)}/columns/${columnId}`, { method: 'DELETE' }),
 
  // Dashboard
  getDashboard: (id) => request(`/dashboard/${id}`),
 
  // E08-US01-FR03: CSV-Export
  exportTasksCsv: (id) =>
    downloadFile(
      `/dashboard/${id}/export.csv`,
      `projekt-${id}-aufgaben.csv`
    ),
 
  // E06-US01: Benachrichtigungen
  listNotifications: () => request('/notifications'),
  updateNotification: (id, is_read) =>
    request(`/notifications/${id}`, {
      method: 'PATCH',
      body: { is_read },
    }),
 
  // Aufgaben
  listTasks: (id) => request(`${p(id)}/tasks`),
  createTask: (id, body) =>
    request(`${p(id)}/tasks`, { method: 'POST', body }),
  updateTask: (id, taskId, body) =>
    request(`${p(id)}/tasks/${taskId}`, { method: 'PATCH', body }),
  deleteTask: (id, taskId) =>
    request(`${p(id)}/tasks/${taskId}`, { method: 'DELETE' }),
  listActivities: (id, taskId) =>
    request(`${p(id)}/tasks/${taskId}/activities`),
 
  // Kommentare
  listComments: (id, taskId) =>
    request(`${p(id)}/tasks/${taskId}/comments`),
  addComment: (id, taskId, body) =>
    request(`${p(id)}/tasks/${taskId}/comments`, {
      method: 'POST',
      body: { body },
    }),
 
  // Unteraufgaben
  listSubtasks: (id, taskId) =>
    request(`${p(id)}/tasks/${taskId}/subtasks`),
  addSubtask: (id, taskId, title) =>
    request(`${p(id)}/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: { title },
    }),
  updateSubtask: (id, taskId, subId, body) =>
    request(`${p(id)}/tasks/${taskId}/subtasks/${subId}`, {
      method: 'PATCH',
      body,
    }),
  deleteSubtask: (id, taskId, subId) =>
    request(`${p(id)}/tasks/${taskId}/subtasks/${subId}`, {
      method: 'DELETE',
    }),
 
  // Labels
  listLabels: (id) => request(`${p(id)}/labels`),
  createLabel: (id, body) =>
    request(`${p(id)}/labels`, { method: 'POST', body }),
  listLabelTasks: (id, labelId) =>
    request(`${p(id)}/labels/${labelId}/tasks`),
  attachLabel: (id, taskId, labelId) =>
    request(`${p(id)}/tasks/${taskId}/labels`, {
      method: 'POST',
      body: { label_id: labelId },
    }),
  detachLabel: (id, taskId, labelId) =>
    request(`${p(id)}/tasks/${taskId}/labels/${labelId}`, {
      method: 'DELETE',
    }),
};
 