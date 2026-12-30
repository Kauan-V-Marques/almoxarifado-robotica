import { can, type Permission, type User } from '@almox/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

import { clearSession, post, refreshSession, type Session, setSessionListener, startSession } from '../api/client';

interface AuthState {
  user: User | null;
  loading: boolean;
  /** A API confere de novo: aqui é só para não mostrar botões que ela recusaria */
  can: (permission: Permission) => boolean;
  /** Rotas que devolvem uma sessão: login, confirmação de e-mail e senha nova */
  signIn: (path: string, body: unknown) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();

  useEffect(() => {
    setSessionListener(setUser);
    // Recupera a sessão pelo cookie de refresh (ex.: depois de recarregar a página)
    refreshSession().finally(() => setLoading(false));
  }, []);

  const value: AuthState = {
    user,
    loading,
    can: (permission) => can(user, permission),
    signIn: async (path, body) => {
      const session = await post<Session>(path, body);
      queryClient.clear(); // nada de quem estava logado antes neste navegador
      startSession(session);
    },
    logout: async () => {
      await post('/api/auth/logout').catch(() => undefined);
      clearSession();
      queryClient.clear();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return context;
}
