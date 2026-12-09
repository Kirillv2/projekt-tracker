// Wandelt einen Eintrag aus GET /tasks/:id/activities in einen lesbaren Satz um.
export function describeActivity(a, { columnNameById = {}, memberNameById = {} } = {}) {
  const col = (v) => columnNameById[v] || (v ? `Spalte #${v}` : '–');
  const person = (v) => memberNameById[v] || (v ? `Nutzer #${v}` : 'niemandem');
  switch (a.type) {
    case 'created':
      return 'hat die Aufgabe erstellt';
    case 'status_changed':
      return `hat den Status von „${col(a.old_value)}“ auf „${col(a.new_value)}“ geändert`;
    case 'assigned':
      return a.new_value ? `hat die Aufgabe ${person(a.new_value)} zugewiesen` : 'hat die Zuweisung entfernt';
    case 'label_added':
      return `hat das Label „${a.new_value}“ hinzugefügt`;
    case 'label_removed':
      return `hat das Label „${a.old_value}“ entfernt`;
    case 'subtask_added':
      return `hat die Unteraufgabe „${a.new_value}“ hinzugefügt`;
    case 'subtask_deleted':
      return `hat die Unteraufgabe „${a.old_value}“ gelöscht`;
    case 'subtask_toggled':
      return `hat „${a.field}“ als ${String(a.new_value) === 'true' ? 'erledigt' : 'offen'} markiert`;
    case 'comment_added':
      return 'hat kommentiert';
    case 'field_updated': {
      const names = { title: 'Titel', description: 'Beschreibung', priority: 'Priorität', due_date: 'Fälligkeitsdatum' };
      return `hat ${names[a.field] || a.field} geändert`;
    }
    default:
      return 'hat die Aufgabe aktualisiert';
  }
}
