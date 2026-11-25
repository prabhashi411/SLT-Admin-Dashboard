import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { superApi } from '../api/client';
import type { AdminUser } from '../types/api';

interface LoginOutcome {
  ok: boolean;
  error?: string;
}

interface AuthContextType {
  superUser: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (username: string, password: string) => Promise<LoginOutcome>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [superUser, setSuperUser] = useState<AdminUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const checkAuth = async () => {
    try {
      const user = await superApi.getMe();
      if (user && user.role === 'super_admin') {
        setSuperUser(user);
      } else {
        setSuperUser(null);
      }
    } catch {
      setSuperUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkAuth();

    const handleUnauthorized = () => setSuperUser(null);
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const login = async (username: string, password: string): Promise<LoginOutcome> => {
    try {
      const user = await superApi.login(username, password);
      if (user.role !== 'super_admin') {
        await superApi.logout().catch(() => null);
        setSuperUser(null);
        return {
          ok: false,
          error:
            'Access denied: This internal portal is restricted to SLT Platform Super Administrators. Please sign in at the Company Portal instead.',
        };
      }
      setSuperUser(user);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid username or password.' };
    }
  };

  const logout = async () => {
    try {
      await superApi.logout();
    } finally {
      setSuperUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        superUser,
        isAuthenticated: Boolean(superUser),
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
