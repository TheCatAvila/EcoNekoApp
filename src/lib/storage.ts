// src/lib/storage.ts
// Web: localStorage / sessionStorage (síncronos).
// Móvil: AsyncStorage para el usuario, SecureStore para el token y memoria para
// el correo pendiente (equivalente a sessionStorage: se pierde al cerrar la app).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { User } from '../types/auth';

const USER_KEY = 'econeko_user';
const TOKEN_KEY = 'econeko_token';
const REFRESH_TOKEN_KEY = 'econeko_refresh_token';

function safeParse<T>(value: string | null): T | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export const userStorage = {
  get: async () => safeParse<User>(await AsyncStorage.getItem(USER_KEY)),
  set: (user: User) => AsyncStorage.setItem(USER_KEY, JSON.stringify(user)),
  clear: () => AsyncStorage.removeItem(USER_KEY),
};

export const tokenStorage = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};

/**
 * Token de renovación (la API lo entrega solo a la app): con él se pide un JWT nuevo cuando vence,
 * sin volver a pedir la contraseña. Dura 60 días desde el último uso.
 */
export const refreshTokenStorage = {
  get: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
};

let pendingEmail: string | null = null;

export const pendingEmailStorage = {
  get: () => pendingEmail,
  set: (email: string) => {
    pendingEmail = email;
  },
  clear: () => {
    pendingEmail = null;
  },
};

const PLAN_ONBOARDING_KEY = 'econeko_plan_onboarding';

/**
 * Marca que un usuario recién registrado aún no elige plan (igual que la web).
 * Se guarda al registrarse (aún no hay sesión) y se usa en el primer login para llevarlo a Planes.
 * Se limpia cuando elige un plan (Gratis o de pago).
 */
export const planOnboardingStorage = {
  isPending: async (email: string) =>
    (await AsyncStorage.getItem(PLAN_ONBOARDING_KEY))?.toLowerCase() === email.trim().toLowerCase(),
  set: (email: string) => AsyncStorage.setItem(PLAN_ONBOARDING_KEY, email.trim().toLowerCase()),
  clear: () => AsyncStorage.removeItem(PLAN_ONBOARDING_KEY),
};

const PLAN_CATALOG_KEY = 'econeko_plan_catalog';

/**
 * Última copia del catálogo de planes (GET /Plans/catalog): se usa al abrir la app mientras llega el vigente,
 * para no mostrar los precios del respaldo si ya cambiaron. Lo valida PlanCatalogProvider (normalizeCatalog).
 */
export const planCatalogStorage = {
  get: async () => safeParse<unknown>(await AsyncStorage.getItem(PLAN_CATALOG_KEY)),
  set: (catalog: unknown) => AsyncStorage.setItem(PLAN_CATALOG_KEY, JSON.stringify(catalog)).catch(() => undefined),
};
