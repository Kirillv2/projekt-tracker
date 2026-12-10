
// Zentraler HTTP-Client: setzt den Token, normalisiert Fehler und meldet 401 an die App.
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

export async function request(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('token');
  const headers = {};

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;

  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Der Server ist nicht erreichbar. Läuft das Backend?', 0);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(data?.error || `Anfrage fehlgeschlagen (${res.status})`, res.status);
  }

  return data;
}

// E08-US01-FR03: CSV-Datei herunterladen
export async function downloadFile(path, filename) {
  const token = localStorage.getItem('token');
  const headers = {};

  if (token) headers.Authorization = `Bearer ${token}`;

  let res;

  try {
    res = await fetch(`${API_URL}${path}`, { headers });
  } catch {
    throw new ApiError('Der Server ist nicht erreichbar.', 0);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => null);

    if (res.status === 401 && unauthorizedHandler) unauthorizedHandler();

    throw new ApiError(
      data?.error || `Download fehlgeschlagen (${res.status})`,
      res.status
    );
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}
