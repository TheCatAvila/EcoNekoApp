// src/lib/apiClient.ts
import { refreshTokenStorage, tokenStorage, userStorage } from './storage';
import type { User } from '../types/auth';
import { emitAppEvent } from './events';
import { actionBlockedText, blockedText, resetTimeLabel } from './credits/creditState';

// En Expo las variables públicas deben empezar con EXPO_PUBLIC_ (ver .env.example).
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_ECONEKOAPI_BASE_URL ?? '';

if (!API_BASE_URL) {
  console.warn('Falta EXPO_PUBLIC_API_ECONEKOAPI_BASE_URL en el archivo .env');
} else if (__DEV__) {
  // Aparece en la terminal de Expo: confirma a qué API está llamando el celular.
  console.log(`[EcoNeko] API: ${API_BASE_URL}`);
}

/** Sin límite, un fetch a una IP inalcanzable deja la app cargando para siempre. */
const REQUEST_TIMEOUT_MS = 20_000;
/** Analizar un estado de cuenta con IA puede tardar bastante más. */
const UPLOAD_TIMEOUT_MS = 180_000;

/**
 * Se emite cuando una acción pudo gastar créditos de NekoAI (o el servidor dijo que no alcanzan):
 * CreditsProvider vuelve a pedir el saldo. Las rutas que gastan se detectan aquí, así ningún componente
 * tiene que acordarse de avisar. La llamada de voz lo emite al terminar (useVoiceCall).
 */
export const CREDITS_CHANGED_EVENT = 'econeko:credits-changed';

/** Rutas de la API que gastan créditos (chat, lectura de documentos y estados de cuenta). */
const CREDIT_SPENDING_PATHS = ['/AiChat/ask', '/AiDocuments', '/Statements/analyze'];

/** Rutas que gastan créditos por leer un documento (si no alcanzan, se bloquea solo esa acción). */
const DOCUMENT_PATHS = ['/AiDocuments', '/Statements/analyze'];

/** Datos del 402 que acompañan a CREDITS_CHANGED_EVENT: el saldo se ajusta al tiro, sin esperar a pedirlo. */
export interface CreditsExhaustedDetail {
  remaining: number;
  resetsAt?: string;
}

const spendsCredits = (path: string, method: string) =>
  method !== 'GET' && CREDIT_SPENDING_PATHS.some((p) => path.startsWith(p));

const notifyCreditsIfNeeded = (path: string, method: string, status: number, details?: Record<string, unknown>) => {
  if (status === 402 && typeof details?.remaining === 'number') {
    const detail: CreditsExhaustedDetail = {
      remaining: details.remaining,
      resetsAt: typeof details.resetsAt === 'string' ? details.resetsAt : undefined,
    };
    emitAppEvent(CREDITS_CHANGED_EVENT, detail);
  } else if (spendsCredits(path, method) || status === 402) {
    emitAppEvent(CREDITS_CHANGED_EVENT);
  }
};

/**
 * Texto amable para "sin créditos" (en vez del de la API, que dice "medianoche"): la hora de recarga en la hora
 * del teléfono. Si fue al leer un documento se dice eso; si no, que ya usó los créditos de hoy.
 * El chat afina el texto con los costos (NekoChatContext).
 */
const creditsExhaustedMessage = (path: string, details?: Record<string, unknown>) => {
  const resetTime = resetTimeLabel(typeof details?.resetsAt === 'string' ? details.resetsAt : '');
  return DOCUMENT_PATHS.some((p) => path.startsWith(p)) ? actionBlockedText('DocumentRead', resetTime) : blockedText(resetTime);
};

/** Códigos de error de negocio que envía el backend en `errors.code`. */
export const API_ERROR_CODES = {
  EmailNotVerified: 'EMAIL_NOT_VERIFIED',
  /** Cuenta nueva con Google sin aceptar Términos/Privacidad: mostrar los checks y reintentar. */
  ConsentRequired: 'CONSENT_REQUIRED',
  /** No quedan créditos de NekoAI (HTTP 402). `details` trae required, remaining, resetsAt y planId. */
  CreditsExhausted: 'CREDITS_EXHAUSTED',
  /**
   * Plan Gratis sin cupo para esta acción (HTTP 402). El mensaje ya viene listo para mostrar; `details` trae quota
   * (messages | documents | calls), period (day | week | welcome), limit, used y resetsAt.
   */
  PlanLimitReached: 'PLAN_LIMIT_REACHED',
} as const;

export class ApiError extends Error {
  status: number;
  errors: string[];
  /** Errores por campo cuando el backend responde 400 de validación ({ campo: [mensajes] }). */
  fieldErrors: Record<string, string[]>;
  /** Código de negocio (ej: EMAIL_NOT_VERIFIED). */
  code?: string;
  /** Datos extra que acompañan al código (ej: CREDITS_EXHAUSTED trae resetsAt). */
  details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    errors: string[] = [],
    fieldErrors: Record<string, string[]> = {},
    code?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
    this.fieldErrors = fieldErrors;
    this.code = code;
    this.details = details;
  }
}

/** ¿El error es por falta de créditos de NekoAI? */
export const isCreditsExhausted = (err: unknown): err is ApiError =>
  err instanceof ApiError && err.code === API_ERROR_CODES.CreditsExhausted;

/** ¿El error es porque el plan Gratis llegó al cupo de la acción? (el mensaje ya viene listo para mostrar) */
export const isPlanLimitReached = (err: unknown): err is ApiError =>
  err instanceof ApiError && err.code === API_ERROR_CODES.PlanLimitReached;

/** Código de negocio y sus datos ({ code, ...datos } en `errors`). */
function extractBusinessError(payload: any): { code?: string; details?: Record<string, unknown> } {
  const errors = payload?.errors;
  if (!errors || typeof errors !== 'object' || Array.isArray(errors) || typeof errors.code !== 'string') return {};
  const { code, ...details } = errors as Record<string, unknown>;
  return { code: code as string, details };
}

/** Mensaje legible de cualquier error (ApiError o Error), con un texto por defecto. */
export const getErrorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/* En web se usaba window.dispatchEvent; en móvil, un listener simple. */
type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();

export function onUnauthorized(listener: Listener) {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

/* ---------------------------------------------------------------------------
 * Sesión de la app
 * El JWT dura 2 horas. Con la cabecera X-EcoNeko-Client la API entrega además un token de renovación
 * (60 días desde el último uso): antes de que el JWT venza, o si una petición responde 401,
 * se pide uno nuevo a /auth/refresh y la petición se repite sola. Solo si la renovación falla
 * con 401 (token vencido o anulado) se cierra la sesión.
 * ------------------------------------------------------------------------- */

/** Identifica a la app ante la API (recibe token de renovación en vez de la cookie de la web). */
const CLIENT_HEADERS = { 'X-EcoNeko-Client': 'app' } as const;

/** Se renueva si al JWT le queda menos que esto. */
const REFRESH_MARGIN_MS = 2 * 60_000;

interface SessionTokens {
  token: string;
  refreshToken?: string | null;
  user?: User | null;
}

/** Guarda los tokens que devolvió el login, el login con Google o la renovación. */
export async function saveSessionTokens({ token, refreshToken, user }: SessionTokens) {
  await tokenStorage.set(token);
  if (refreshToken) await refreshTokenStorage.set(refreshToken);
  if (user) await userStorage.set(user);
}

export async function clearSessionTokens() {
  await Promise.all([tokenStorage.clear(), refreshTokenStorage.clear()]).catch(() => undefined);
}

/** Vencimiento del JWT (ms) leyendo su payload. Null si no se puede leer: entonces se confía en el 401. */
function jwtExpiresAt(token: string): number | null {
  try {
    const part = token.split('.')[1];
    const decode = (globalThis as { atob?: (data: string) => string }).atob;
    if (!part || !decode) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(decode(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
    return typeof payload?.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

type RefreshResult = 'refreshed' | 'expired' | 'offline';
let refreshInFlight: Promise<RefreshResult> | null = null;

/**
 * Renueva la sesión. Si varias peticiones lo piden a la vez, comparten la misma renovación
 * (la API anula el token de renovación anterior al entregar uno nuevo).
 */
export function refreshSession(): Promise<RefreshResult> {
  if (!refreshInFlight) {
    refreshInFlight = doRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function doRefresh(): Promise<RefreshResult> {
  const refreshToken = await refreshTokenStorage.get().catch(() => null);
  if (!refreshToken) return 'expired';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...CLIENT_HEADERS },
      body: JSON.stringify({ refreshToken }),
      signal: controller.signal,
    });
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }

  const payload = await response.json().catch(() => null);
  const data = payload?.data as { token?: string; refreshToken?: string; user?: User } | undefined;
  if (response.ok && payload?.success !== false && data?.token) {
    await saveSessionTokens({ token: data.token, refreshToken: data.refreshToken, user: data.user });
    return 'refreshed';
  }
  // 401/400: el token venció o fue anulado. Otro error (ej: 503) no cierra la sesión: se reintenta después.
  return response.status === 401 || response.status === 400 ? 'expired' : 'offline';
}

/** JWT vigente (lo renueva si está por vencer). Lo usa también la llamada de voz (WebSocket). */
export async function getValidAccessToken(): Promise<string | null> {
  const token = await tokenStorage.get().catch(() => null);
  if (!token) return null;

  const expiresAt = jwtExpiresAt(token);
  if (expiresAt !== null && expiresAt - Date.now() < REFRESH_MARGIN_MS) {
    const result = await refreshSession();
    if (result === 'refreshed') return tokenStorage.get().catch(() => null);
  }
  return token;
}

/**
 * La web autentica con la cookie "econeko_auth"; la app manda el JWT como Bearer
 * (si viene la cabecera, la API la prefiere a cualquier cookie que haya guardado el teléfono).
 */
export async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { Accept: 'application/json', ...CLIENT_HEADERS };
  const token = await getValidAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  /** Para subir archivos (multipart). Si se pasa, se ignora `body`. */
  formData?: FormData;
  /**
   * Cuerpo binario ya armado (ej: multipart de una nota de voz, que no es un archivo con uri).
   * Si se pasa, se ignoran `body` y `formData`.
   */
  rawBody?: { data: ArrayBuffer; contentType: string };
  /** Interno: la petición ya se repitió tras renovar la sesión. */
  retried?: boolean;
}

function extractErrors(payload: any): string[] {
  const errors = payload?.errors;
  if (Array.isArray(errors)) return errors.map(String);
  // Error de negocio ({ code, ...datos }): no son mensajes
  if (errors && typeof errors === 'object' && typeof errors.code === 'string') return [];
  if (errors && typeof errors === 'object') {
    return Object.entries(errors)
      .filter(([key]) => key !== 'code')
      .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
      .map(String);
  }
  return [];
}

function extractFieldErrors(payload: any): Record<string, string[]> {
  const errors = payload?.errors;
  if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return {};
  return Object.fromEntries(
    Object.entries(errors)
      .filter(([key, value]) => key !== 'code' && Array.isArray(value))
      .map(([key, value]) => [key, (value as unknown[]).map(String)]),
  );
}

export async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, auth = false, formData, rawBody, retried = false } = options;
  const headers = await getAuthHeaders();
  if (rawBody) headers['Content-Type'] = rawBody.contentType;
  else if (!formData) headers['Content-Type'] = 'application/json';

  const controller = new AbortController();
  const timeoutMs = formData || rawBody ? UPLOAD_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: rawBody ? rawBody.data : formData ?? (body === undefined ? undefined : JSON.stringify(body)),
      credentials: 'include',
      signal: controller.signal,
    });
  } catch (err) {
    const timedOut = controller.signal.aborted;
    if (__DEV__) {
      console.warn(
        `[EcoNeko] ${method} ${API_BASE_URL}${path} ${timedOut ? 'sin respuesta (timeout)' : 'falló'}:`,
        err,
      );
    }
    throw new ApiError(
      timedOut
        ? 'El servidor no respondió a tiempo. Revisa tu conexión o que la API esté disponible.'
        : 'No se pudo conectar con el servidor. Inténtalo en unos minutos.',
      0,
    );
  } finally {
    clearTimeout(timer);
  }

  const payload = await response.json().catch(() => null);
  notifyCreditsIfNeeded(path, method, response.status, extractBusinessError(payload).details);

  if (!response.ok || payload?.success === false) {
    if (response.status === 401 && (auth || formData || rawBody)) {
      // El JWT venció (ej: el teléfono estuvo dormido): se renueva y se repite la petición una vez
      if (!retried) {
        const result = await refreshSession();
        if (result === 'refreshed') return request<T>(path, { ...options, retried: true });
        if (result === 'offline') {
          throw new ApiError('No pudimos renovar tu sesión. Revisa tu conexión e inténtalo de nuevo.', 0);
        }
      }
      unauthorizedListeners.forEach((listener) => listener());
    }

    const errors = extractErrors(payload);
    const { code, details } = extractBusinessError(payload);
    const message =
      code === API_ERROR_CODES.CreditsExhausted
        ? creditsExhaustedMessage(path, details)
        : payload?.message ??
          payload?.title ??
          errors[0] ??
          (response.status === 413 ? 'El archivo es demasiado grande (máximo 15 MB).' : 'Ocurrió un error inesperado.');
    throw new ApiError(message, response.status, errors, extractFieldErrors(payload), code, details);
  }

  return payload?.data as T;
}

/** Archivo elegido en el teléfono (expo-document-picker / cámara). */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string | null;
  size?: number | null;
}

/** En React Native un archivo de FormData se manda como { uri, name, type }. */
export function appendFile(form: FormData, field: string, file: PickedFile) {
  form.append(field, {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || 'application/octet-stream',
  } as unknown as Blob);
}

/**
 * Envía un formulario multipart (ej: PDF del estado de cuenta). Igual que requestForm de la web.
 * No se fija Content-Type para que se agregue el boundary.
 */
export const requestForm = <T,>(path: string, formData: FormData) =>
  request<T>(path, { method: 'POST', formData, auth: true });
