const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type ApiError = {
  code: string;
  message: string;
};

function getToken(): string | null {
  return localStorage.getItem('inx_access_token');
}

export function setToken(token: string | null): void {
  if (token) {
    localStorage.setItem('inx_access_token', token);
  } else {
    localStorage.removeItem('inx_access_token');
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const locale = localStorage.getItem('inx_locale');
  if (locale) {
    headers.set('Accept-Language', locale);
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const body: unknown = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = body as Partial<ApiError & { messageKey?: string }>;
    throw new Error(err.message ?? `Request failed (${response.status})`);
  }

  return body as T;
}
