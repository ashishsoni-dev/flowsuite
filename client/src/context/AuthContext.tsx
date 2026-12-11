import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getStoredTokens, setStoredTokens, USER_STORAGE_KEY } from '../lib/api';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'MEMBER';

export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  role: WorkspaceRole;
  organizationId: string;
  organizationName: string;
  planCode: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setSession: (payload: { accessToken: string; refreshToken: string; user: AuthUser }) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const setSession = useCallback(
    (payload: { accessToken: string; refreshToken: string; user: AuthUser }) => {
      setStoredTokens({
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken,
      });
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(payload.user));
      setUser(payload.user);
    },
    []
  );

  const refreshUser = useCallback(async () => {
    const tokens = getStoredTokens();
    if (!tokens?.accessToken) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await api.get('/auth/me');
      const freshUser = res.data.data as AuthUser;
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(freshUser));
      setUser(freshUser);
    } catch {
      setStoredTokens(null);
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors during logout cleanup
    } finally {
      setStoredTokens(null);
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
    };
    window.addEventListener('flowsuite:session-expired', handleExpired);
    return () => window.removeEventListener('flowsuite:session-expired', handleExpired);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        setSession,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
