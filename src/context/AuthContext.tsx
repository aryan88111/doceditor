import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getMe, login as apiLogin, register as apiRegister } from '../api/generated/sdk.gen';
import type { UserProfileDto } from '../api/generated/types.gen';
import {
  configureApiClient,
  extractApiError,
  getStoredToken,
  setStoredToken,
} from '../lib/api-client';

configureApiClient();

interface AuthContextValue {
  user: UserProfileDto | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    getMe()
      .then((res) => {
        if (res.data) {
          setUser(res.data);
        } else {
          setStoredToken(null);
        }
      })
      .catch(() => {
        setStoredToken(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiLogin({ body: { email, password } });
    if (res.error || !res.data) {
      throw new Error(extractApiError(res.error, 'Invalid email or password'));
    }
    setStoredToken(res.data.accessToken);
    setUser(res.data.user);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const res = await apiRegister({ body: { name, email, password } });
    if (res.error || !res.data) {
      throw new Error(extractApiError(res.error, 'Could not create account'));
    }
    setStoredToken(res.data.accessToken);
    setUser(res.data.user);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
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
