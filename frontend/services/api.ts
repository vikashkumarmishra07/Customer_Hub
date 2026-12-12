const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 400, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

let cachedCsrfToken: string | null = null;

async function ensureCsrfToken(): Promise<string> {
  const fromCookie = getCookie('ch_csrf');
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) return cachedCsrfToken;

  const res = await fetch(`${API_BASE_URL}/auth/csrf-token`, {
    method: 'GET',
    credentials: 'include',
  });
  const json = await res.json();
  cachedCsrfToken = json?.data?.csrfToken || '';
  return cachedCsrfToken || '';
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});

  if (!options.isFormData && !headers.has('Content-Type') && method !== 'GET') {
    headers.set('Content-Type', 'application/json');
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const payload = await res.json().catch(() => ({}));

  // If CSRF token was rotated or missing, retry once cleanly
  if (res.status === 403 && payload?.error?.code === 'CSRF_INVALID') {
    cachedCsrfToken = null;
    const freshCsrf = await ensureCsrfToken();
    if (freshCsrf) {
      headers.set('X-CSRF-Token', freshCsrf);
      const retryRes = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        method,
        headers,
        credentials: 'include',
        cache: 'no-store',
      });
      const retryPayload = await retryRes.json().catch(() => ({}));
      if (!retryRes.ok) {
        throw new ApiError(
          retryPayload?.error?.message || 'Request failed',
          retryRes.status,
          retryPayload?.error?.code || 'API_ERROR',
          retryPayload?.error?.details
        );
      }
      return retryPayload.data as T;
    }
  }

  if (!res.ok) {
    let msg = payload?.error?.message || payload?.message || 'Something went wrong';
    const details = payload?.error?.details as Record<string, string[]> | undefined;
    if (msg === 'Validation failed' && details && typeof details === 'object') {
      const firstErrors = Object.entries(details)
        .flatMap(([k, v]) => (Array.isArray(v) && v.length > 0 ? [`${k}: ${v[0]}`] : []));
      if (firstErrors.length > 0) msg = firstErrors.join('. ');
    }
    throw new ApiError(
      msg,
      res.status,
      payload?.error?.code || 'API_ERROR',
      payload?.error?.details
    );
  }

  return (payload.data !== undefined ? payload.data : payload) as T;
}

export function formatINR(value: number | string): string {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}
