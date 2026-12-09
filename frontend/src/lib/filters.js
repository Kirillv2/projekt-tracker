export const emptyFilters = { search: '', assignees: [], priorities: [], labels: [] };

// assignees: Mitglieds-ids als String, plus 'me' und 'none'
export function matchesFilters(task, filters, { userId, labelsByTask }) {
  const q = filters.search.trim().toLowerCase();
  if (q && !task.title.toLowerCase().includes(q) && !(task.key || '').toLowerCase().includes(q)) return false;

  if (filters.assignees.length > 0) {
    const ok = filters.assignees.some((a) => {
      if (a === 'none') return task.assignee_id == null;
      if (a === 'me') return task.assignee_id === userId;
      return String(task.assignee_id) === a;
    });
    if (!ok) return false;
  }
  if (filters.priorities.length > 0 && !filters.priorities.includes(task.priority)) return false;
  if (filters.labels.length > 0) {
    const ids = (labelsByTask[task.id] || []).map((l) => String(l.id));
    if (!filters.labels.some((l) => ids.includes(l))) return false;
  }
  return true;
}

export function hasActiveFilters(f) {
  return Boolean(f.search.trim()) || f.assignees.length > 0 || f.priorities.length > 0 || f.labels.length > 0;
}
