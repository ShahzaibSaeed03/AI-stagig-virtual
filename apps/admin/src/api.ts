const base = import.meta.env.VITE_API_URL || '';

export function apiBase() {
  if (!base) {
    throw new Error('Set VITE_API_URL to the API base, for example http://localhost:5000/api/v1');
  }
  return base;
}

export interface Envelope<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string; details?: unknown } | null;
}

interface Session {
  accessToken: string;
  refreshToken: string;
}

function session(): Session | null {
  const raw = localStorage.getItem('vs-admin-session');
  return raw ? (JSON.parse(raw) as Session) : null;
}

export function saveSession(value: Session | null) {
  if (!value) localStorage.removeItem('vs-admin-session');
  else localStorage.setItem('vs-admin-session', JSON.stringify(value));
}

export function currentSession() {
  return session();
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const auth = session();
  if (auth?.accessToken) headers.set('Authorization', `Bearer ${auth.accessToken}`);
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (response.status === 401 && retry && auth?.refreshToken && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${apiBase()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: auth.refreshToken }),
    });
    const body = (await refreshed.json()) as Envelope<{ tokens: Session }>;
    if (refreshed.ok && body.success) {
      saveSession(body.data.tokens);
      return api<T>(path, init, false);
    }
    saveSession(null);
  }
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as Envelope<T>) : { success: false, data: null as T, error: { code: 'EMPTY', message: 'Empty response' } };
  if (!response.ok || !payload.success) {
    throw new Error(payload.error?.message || `Request failed (${response.status})`);
  }
  return payload.data;
}
