// pg liefert DATE-Spalten je nach Server-Zeitzone als "YYYY-MM-DD" oder als ISO-Zeitstempel.
// Wir normalisieren immer auf lokales "YYYY-MM-DD", damit sich der Tag nicht verschiebt.
export function toDateInput(value) {
  if (!value) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayInput() {
  return toDateInput(new Date());
}

export function formatDate(value) {
  const iso = toDateInput(value);
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: y === new Date().getFullYear() ? undefined : 'numeric' });
}

// 'overdue' | 'soon' | 'ok' | null
export function dueState(value, done = false) {
  const iso = toDateInput(value);
  if (!iso || done) return null;
  const today = todayInput();
  if (iso < today) return 'overdue';
  const [y, m, d] = iso.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const diff = (new Date(y, m - 1, d) - new Date(ty, tm - 1, td)) / 86400000;
  return diff <= 2 ? 'soon' : 'ok';
}

export function formatDateTime(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('de-DE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'gerade eben';
  if (s < 3600) return `vor ${Math.floor(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.floor(s / 3600)} Std.`;
  if (s < 86400 * 7) return `vor ${Math.floor(s / 86400)} Tg.`;
  return formatDateTime(value);
}
