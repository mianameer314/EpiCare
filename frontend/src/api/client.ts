const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

export class ApiError extends Error {
  status: number;
  data?: any;

  constructor(status: number, message: string, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

function extractErrorMessage(errorData: any, defaultMessage: string): string {
  if (!errorData) return defaultMessage;

  // 1. EpiCare custom envelope: { error: { message: "...", code: "..." } }
  if (errorData.error?.message && typeof errorData.error.message === 'string') {
    return errorData.error.message;
  }

  // 2. Standard FastAPI detail as string
  if (typeof errorData.detail === 'string') {
    return errorData.detail;
  }

  // 3. FastAPI Pydantic validation error list: { detail: [{ msg: "...", loc: [...] }] }
  if (Array.isArray(errorData.detail) && errorData.detail.length > 0) {
    const firstErr = errorData.detail[0];
    if (firstErr?.msg) {
      const field = firstErr.loc?.[firstErr.loc.length - 1];
      return field ? `${field}: ${firstErr.msg}` : firstErr.msg;
    }
  }

  // 4. Generic message field
  if (typeof errorData.message === 'string') {
    return errorData.message;
  }

  return defaultMessage;
}

// Single-flight token refresh: concurrent 401s share one refresh attempt.
let refreshPromise: Promise<string | null> | null = null;

/**
 * Attempt to refresh the access token using the stored refresh token.
 *
 * Returns the new access token on success, or null when the refresh could
 * not complete. The session is ONLY wiped when the server definitively
 * rejects the refresh token (401/403). Transient failures — network errors,
 * 5xx, rate limits — keep the stored tokens so a cold-starting backend or a
 * mobile network blip never silently logs the user out.
 */
async function handleTokenRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      let res: Response;
      const refreshToken = localStorage.getItem('refresh_token');
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (refreshToken) {
        headers['Authorization'] = `Bearer ${refreshToken}`;
      }

      try {
        res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers,
        });
      } catch {
        // Network error (backend cold-start, offline) — keep the session.
        return null;
      }

      if (res.status === 401 || res.status === 403) {
        // Refresh token definitively rejected — session is dead.
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('auth_user');
        return null;
      }

      if (!res.ok) {
        // 5xx / rate limited — transient, keep the session.
        return null;
      }

      const data = await res.json();
      if (data.access_token) {
        localStorage.setItem('access_token', data.access_token);
        return data.access_token;
      }
      return null;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

async function request<T>(endpoint: string, options: RequestInit = {}, retryCount = 0): Promise<T> {
  const token = localStorage.getItem('access_token');

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  // Project-wide automatic Idempotency Key for all mutating operations
  if (isMutating && !headers.has('X-Idempotency-Key')) {
    const idemKey = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    headers.set('X-Idempotency-Key', idemKey);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: options.credentials || 'include',
      headers,
    });
  } catch (err: any) {
    throw new ApiError(
      0,
      'Unable to connect to the server. Please ensure the backend is running.',
      err
    );
  }

  // Handle 401 Unauthorized & Token Refresh
  if (response.status === 401 && retryCount === 0 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
    const newToken = await handleTokenRefresh();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      headers.delete('X-Idempotency-Key');
      return request<T>(endpoint, { ...options, headers }, retryCount + 1);
    }

    // Wipe the session ONLY when the refresh token was definitively
    // rejected (it was removed from storage). On transient failures the
    // tokens stay, so the user is not force-logged-out.
    if (!localStorage.getItem('refresh_token')) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('auth_user');
    }
  }

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    let errorData = null;
    try {
      errorData = await response.json();
      errorMessage = extractErrorMessage(errorData, errorMessage);
    } catch {
      // Ignore parsing errors for non-JSON responses
    }

    throw new ApiError(response.status, errorMessage, errorData);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

async function requestBlob(endpoint: string, options: RequestInit = {}, retryCount = 0): Promise<Blob> {
  const token = localStorage.getItem('access_token');
  const headers = new Headers(options.headers);
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, method: 'GET', headers });
  } catch (err: any) {
    throw new ApiError(0, 'Unable to connect to the server. Please ensure the backend is running.', err);
  }

  if (response.status === 401 && retryCount === 0 && !endpoint.includes('/auth/')) {
    const newToken = await handleTokenRefresh();
    if (newToken) return requestBlob(endpoint, options, retryCount + 1);
  }
  if (!response.ok) {
    let errorData = null;
    try { errorData = await response.json(); } catch { /* non-JSON error */ }
    throw new ApiError(response.status, extractErrorMessage(errorData, `Request failed with status ${response.status}`), errorData);
  }
  return response.blob();
}

export const apiClient = {
  get: <T>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, data?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'POST',
      body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    }),
  put: <T>(endpoint: string, data?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    }),
  patch: <T>(endpoint: string, data?: any, options?: RequestInit) =>
    request<T>(endpoint, {
      ...options,
      method: 'PATCH',
      body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined,
    }),
  delete: <T>(endpoint: string, options?: RequestInit) => request<T>(endpoint, { ...options, method: 'DELETE' }),
  getBlob: (endpoint: string, options?: RequestInit) => requestBlob(endpoint, options),
};
