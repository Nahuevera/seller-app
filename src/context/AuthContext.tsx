import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter, useSegments } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { authService } from '../api/services';
import { User } from '../types';

const SESSION_HOURS = 8;
const SESSION_KEY   = 'session_timestamp';

interface LoginResult {
  success: boolean;
  error?: string;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

function isSessionExpired(timestamp: string | null): boolean {
  if (!timestamp) return true;
  const elapsed = Date.now() - parseInt(timestamp, 10);
  return elapsed > SESSION_HOURS * 60 * 60 * 1000;
}

function useProtectedRoute(user: User | null, loading: boolean) {
  const segments = useSegments();
  const router   = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    }
  }, [user, segments, loading]);
}

const clearStorage = async () => {
  await Promise.all([
    SecureStore.deleteItemAsync('token').catch(() => {}),
    SecureStore.deleteItemAsync('user').catch(() => {}),
    SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {}),
  ]);
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user,    setUser]    = useState<User | null>(null);
  const [token,   setToken]   = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useProtectedRoute(user, loading);

  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser, timestamp] = await Promise.all([
          SecureStore.getItemAsync('token'),
          SecureStore.getItemAsync('user'),
          SecureStore.getItemAsync(SESSION_KEY),
        ]);

        if (storedToken && storedUser && !isSessionExpired(timestamp)) {
          // Sesión válida — restaurar
          setToken(storedToken);
          setUser(JSON.parse(storedUser) as User);
        } else if (storedToken || storedUser) {
          // Sesión expirada — limpiar sin bloquear
          clearStorage();
        }
        // En ambos casos loading=false activa useProtectedRoute
      } catch (_) {}
      finally {
        setLoading(false);
      }
    })();
  }, []);

  const login = async (email: string, password: string): Promise<LoginResult> => {
    try {
      const response    = await authService.login(email, password);
      const userData    = response?.data?.user;
      const accessToken = response?.data?.accessToken;

      if (!userData || !accessToken) {
        return { success: false, error: 'Respuesta inesperada del servidor' };
      }
      if (userData.role !== 'SELLER' && userData.role !== 'ADMIN') {
        return { success: false, error: 'Esta app es solo para vendedores' };
      }

      await Promise.all([
        SecureStore.setItemAsync('token', accessToken),
        SecureStore.setItemAsync('user', JSON.stringify(userData)),
        SecureStore.setItemAsync(SESSION_KEY, Date.now().toString()),
      ]);

      setToken(accessToken);
      setUser(userData);
      return { success: true };
    } catch (error: any) {
      const msg = error?.response?.data?.error?.message ?? error?.message ?? 'Error de conexión';
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    try { await authService.logout(); } catch (_) {}
    await clearStorage();
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, isAuthenticated: !!user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};