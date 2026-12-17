// src/context/AuthContext.tsx
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { pendingEmailStorage, planOnboardingStorage, refreshTokenStorage, userStorage } from '../lib/storage';
import { clearSessionTokens, onUnauthorized, saveSessionTokens } from '../lib/apiClient';
import { authService } from '../services/authService';
import { signOutGoogle } from '../lib/googleSignIn';
import { signOutGuideWidget } from '../widget/guide/updateGuideWidget';
import { clearTransferShare } from '../lib/transferShareCache';
import type { AuthResponse, User, LoginRequest } from '../types/auth';
import type { ConsentDecision } from '../types/consent';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (credentials: LoginRequest) => Promise<AuthResponse>;
  /** Ingreso con Google (ID token del selector de cuentas). Si la cuenta es nueva, la API exige los consentimientos. */
  loginWithGoogle: (idToken: string, consents?: ConsentDecision[]) => Promise<AuthResponse>;
  /**
   * A dónde va el usuario al entrar: Inicio, o Planes si es su primer ingreso (recién registrado o cuenta nueva
   * con Google). Lo usa el layout de las pantallas de acceso, que redirige apenas hay sesión.
   */
  homeRoute: HomeRoute;
  logout: () => Promise<void>;
}

export type HomeRoute = '/dashboard' | { pathname: '/planes'; params: { onboarding: '1' } };

const DASHBOARD: HomeRoute = '/dashboard';
const ONBOARDING: HomeRoute = { pathname: '/planes', params: { onboarding: '1' } };

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [homeRoute, setHomeRoute] = useState<HomeRoute>(DASHBOARD);

  /** Antes de marcar la sesión: decide si el primer destino es elegir plan (igual que la web). */
  const startSession = async (response: AuthResponse) => {
    await saveSessionTokens(response);
    pendingEmailStorage.clear();
    const pending = await planOnboardingStorage.isPending(response.user.email).catch(() => false);
    if (response.isNewUser && !pending) await planOnboardingStorage.set(response.user.email).catch(() => undefined);
    setHomeRoute(response.isNewUser || pending ? ONBOARDING : DASHBOARD);
    setUser(response.user);
  };

  // AsyncStorage es asíncrono: hasta leerlo, isLoading queda en true y los
  // layouts muestran un indicador en vez de redirigir.
  useEffect(() => {
    userStorage
      .get()
      .then((storedUser) => {
        if (storedUser) setUser(storedUser);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (credentials: LoginRequest) => {
    // El backend devuelve el JWT (que en móvil se envía como Bearer) y deja también la cookie.
    const response = await authService.login(credentials);
    await startSession(response);
    return response;
  };

  const loginWithGoogle = async (idToken: string, consents?: ConsentDecision[]) => {
    const response = await authService.googleLogin({ idToken, consents });
    await startSession(response);
    return response;
  };

  /** remote=false cuando la sesión ya expiró (401): no tiene sentido llamar al backend. */
  const closeSession = useCallback(async (remote: boolean) => {
    try {
      if (remote) await authService.logout(await refreshTokenStorage.get().catch(() => null));
    } catch {
      // Aunque falle (sin red), cerramos la sesión local igual.
    } finally {
      await Promise.all([userStorage.clear(), clearSessionTokens(), signOutGoogle(), signOutGuideWidget(), clearTransferShare()]).catch(() => undefined);
      setHomeRoute(DASHBOARD);
      setUser(null);
    }
  }, []);

  const logout = useCallback(() => closeSession(true), [closeSession]);

  // Si la API responde 401 en una petición autenticada, se cierra la sesión.
  useEffect(() => onUnauthorized(() => void closeSession(false)), [closeSession]);

  return (
    <AuthContext.Provider value={{ user, isLoading, login, loginWithGoogle, logout, homeRoute }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  return context;
};
