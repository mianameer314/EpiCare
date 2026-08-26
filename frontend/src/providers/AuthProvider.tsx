import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, setAccessToken } from '../api/client';
import type { User } from '../types/auth';
import { requestPushNotificationPermission } from '../services/firebase';

/* ────────────────────────────────────────────────────
   Auth Context — in-memory token lifecycle, user state & RBAC (Finding 2)
   Tokens are NEVER stored in localStorage.
   ──────────────────────────────────────────────────── */

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User) => void;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

const USER_KEY = 'auth_user';

function getInitialUser(): User | null {
  try {
    const cached = localStorage.getItem(USER_KEY);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const initialUser = getInitialUser();

  const [state, setState] = useState<AuthState>({
    user: initialUser,
    isAuthenticated: Boolean(initialUser),
    isLoading: Boolean(initialUser),
  });

  /* ── Bootstrap & Sync: Validate existing session via HttpOnly cookie ── */
  const refreshUser = useCallback(async () => {
    try {
      // apiClient.get('/auth/me') automatically triggers cookie-based refresh if memory token is empty
      const user = await apiClient.get<User>('/auth/me');
      localStorage.setItem(USER_KEY, JSON.stringify(user));
      setState({ user, isAuthenticated: true, isLoading: false });
      requestPushNotificationPermission().catch(() => {});
    } catch {
      setAccessToken(null);
      localStorage.removeItem(USER_KEY);
      setState({ user: null, isAuthenticated: false, isLoading: false });
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  /* ── Login ── */
  const login = useCallback(async (email: string, password: string) => {
    const res = await apiClient.post<{ access_token: string; token_type: string }>('/auth/login', { email, password });
    // In-memory token storage (Finding 2)
    setAccessToken(res.access_token);

    // Clean up any legacy localStorage tokens from previous sessions
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');

    const user = await apiClient.get<User>('/auth/me');
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setState({ user, isAuthenticated: true, isLoading: false });
    requestPushNotificationPermission().catch(() => {});
  }, []);

  /* ── Logout ── */
  const logout = useCallback(() => {
    apiClient.post('/auth/logout').catch(() => {});
    setAccessToken(null);
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem(USER_KEY);
    setState({ user: null, isAuthenticated: false, isLoading: false });
  }, []);

  /* ── Manual user update (e.g. after profile edit) ── */
  const setUser = useCallback((user: User) => {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setState((prev) => ({ ...prev, user }));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, login, logout, setUser, refreshUser }),
    [state, login, logout, setUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
