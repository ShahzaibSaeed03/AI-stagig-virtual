import { useAuth } from './store';

export function apiBase() {
  const base = process.env.EXPO_PUBLIC_API_URL;
  if (!base) {
    throw new Error('Set EXPO_PUBLIC_API_URL to the API, for example http://localhost:5000/api/v1');
  }
  return base.replace(/\/$/, '');
}

interface Envelope<T> {
  success: boolean;
  data: T;
  error: { code: string; message: string } | null;
}

export class ApiError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const isForm = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !isForm && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const { accessToken, refreshToken, setSession, logout } = useAuth.getState();
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (response.status === 401 && retry && refreshToken && !path.startsWith('/auth/')) {
    const refreshed = await fetch(`${apiBase()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    const body = (await refreshed.json()) as Envelope<{ tokens: { accessToken: string; refreshToken: string }; user: unknown }>;
    if (refreshed.ok && body.success) {
      setSession({
        accessToken: body.data.tokens.accessToken,
        refreshToken: body.data.tokens.refreshToken,
        user: useAuth.getState().user,
      });
      return api<T>(path, init, false);
    }
    logout();
  }
  const text = await response.text();
  const payload = text
    ? (JSON.parse(text) as Envelope<T>)
    : ({ success: false, data: null as T, error: { code: 'EMPTY', message: 'Empty response' } } satisfies Envelope<T>);
  if (!response.ok || !payload.success) {
    throw new ApiError(payload.error?.message || `Request failed (${response.status})`, payload.error?.code, response.status);
  }
  return payload.data;
}
