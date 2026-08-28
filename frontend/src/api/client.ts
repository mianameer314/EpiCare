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

// ── In-Memory Token Storage (Finding 2 — OWASP Session Security) ──
// Access tokens are kept in JavaScript memory only (never written to localStorage)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

// Single-flight token refresh: concurrent 401s share one refresh attempt.
let refreshPromise: Promise<string | null> | null = null;

/**
 * Attempt to refresh the access token using the secure HttpOnly cookie.
 *
 * Returns the new access token on success, or null when the refresh could
 * not complete. The in-memory session is wiped when the server definitively
 * rejects the refresh token (401/403). Transient failures (network errors,
 * 5xx, rate limits) keep the in-memory token.
 */
export async function handleTokenRefresh(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      let res: Response;
      try {
        res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
        });
      } catch {
        // Network error (backend cold-start, offline) — keep in-memory state.
        return null;
      }

      if (res.status === 401 || res.status === 403) {
        // Refresh token definitively rejected — session is dead.
        setAccessToken(null);
        localStorage.removeItem('auth_user');
        return null;
      }

      if (!res.ok) {
        // 5xx / rate limited — transient failure
        return null;
      }

      try {
        const data = await res.json();
        if (data.access_token) {
          setAccessToken(data.access_token);
          return data.access_token;
        }
      } catch {
        return null;
      }

      return null;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

async function request<T>(endpoint: string, options: RequestInit = {}, retryCount = 0): Promise<T> {
  let token = getAccessToken();

  // If memory token is not set and endpoint requires auth, attempt refresh from HttpOnly cookie
  const isPublicAuthEndpoint =
    endpoint.startsWith('/auth/login') ||
    endpoint.startsWith('/auth/register') ||
    endpoint.startsWith('/auth/refresh') ||
    endpoint.startsWith('/auth/forgot') ||
    endpoint.startsWith('/auth/verify') ||
    endpoint.startsWith('/auth/resend');

  if (!token && !isPublicAuthEndpoint && retryCount === 0) {
    token = await handleTokenRefresh();
  }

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

    setAccessToken(null);
    localStorage.removeItem('auth_user');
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
  let token = getAccessToken();
  if (!token && !endpoint.includes('/auth/')) {
    token = await handleTokenRefresh();
  }

  const headers = new Headers(options.headers);
  if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      method: 'GET',
      credentials: options.credentials || 'include',
      headers,
    });
  } catch (err: any) {
    throw new ApiError(0, 'Unable to connect to the server. Please ensure the backend is running.', err);
  }

  if (response.status === 401 && retryCount === 0 && !endpoint.includes('/auth/')) {
    const newToken = await handleTokenRefresh();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      return requestBlob(endpoint, { ...options, headers }, retryCount + 1);
    }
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
  upload: <T>(endpoint: string, formData: FormData, onProgress?: (percent: number) => void): Promise<T> => {
    return new Promise(async (resolve, reject) => {
      let token = getAccessToken();
      if (!token) {
        token = await handleTokenRefresh();
      }

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}${endpoint}`);
      xhr.withCredentials = true;
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      const idemKey = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
      xhr.setRequestHeader('X-Idempotency-Key', idemKey);

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.min(99, Math.round((event.loaded / event.total) * 100));
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            resolve({} as T);
          }
        } else {
          let errorData = null;
          let errorMessage = `Upload failed with status ${xhr.status}`;
          try {
            errorData = JSON.parse(xhr.responseText);
            errorMessage = extractErrorMessage(errorData, errorMessage);
          } catch {
            // ignore non-json
          }
          reject(new ApiError(xhr.status, errorMessage, errorData));
        }
      };

      xhr.onerror = () => {
        reject(new ApiError(0, 'Network error during file upload. Please check your connection.'));
      };

      xhr.ontimeout = () => {
        reject(new ApiError(0, 'Upload timed out. Please verify your connection or try again.'));
      };

      xhr.timeout = 180000; // 3 minutes timeout for large EEG files
      xhr.send(formData);
    });
  },
};
