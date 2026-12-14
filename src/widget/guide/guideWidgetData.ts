// Datos del widget "Te quedan hoy": lo justo de la guía de gasto, guardado en el teléfono para que el
// widget se dibuje al tiro (y sin conexión) con lo último que se supo.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getValidAccessToken, request } from '../../lib/apiClient';
import type { SpendingGuide } from '../../services/guideService';

export interface GuideWidgetData {
  remaining: number;
  dailyRecommended: number;
  isInDeficit: boolean;
  daysLeft: number;
  isCalendarMonth: boolean;
  /** Nombre del sueldo principal ("Sueldo", "Pago Inge"). */
  incomeName: string | null;
  /** 'YYYY-MM-DD': fin del período (fin de mes o día del sueldo). */
  periodEnd: string;
  /**
   * Con cuánto quedas cuando llegue tu sueldo (o tus ingresos por recibir), después de pagar todo.
   * null si no hay un ingreso por llegar. Puede faltar en datos guardados por una versión anterior.
   */
  afterNextIncome?: number | null;
  /** 'YYYY-MM-DD': cuándo llega ese ingreso. */
  afterNextIncomeDate?: string | null;
  /** Cuentas con el saldo muy viejo: el número no es confiable hasta actualizarlas. */
  staleAccounts: string[];
  /** ISO: cuándo se pidió a la API. */
  fetchedAt: string;
}

export type GuideWidgetState =
  | { kind: 'ok'; data: GuideWidgetData; offline?: boolean; refreshing?: boolean }
  | { kind: 'signed-out' }
  | { kind: 'error'; refreshing?: boolean };

const DATA_KEY = 'econeko_widget_guide';
const HIDE_KEY = 'econeko_widget_hide_amounts';

export const toWidgetData = (guide: SpendingGuide): GuideWidgetData => ({
  remaining: guide.remaining,
  dailyRecommended: guide.dailyRecommended,
  isInDeficit: guide.isInDeficit,
  daysLeft: guide.period.daysLeft,
  isCalendarMonth: guide.period.isCalendarMonth,
  incomeName: guide.period.primaryIncomeName ?? null,
  periodEnd: guide.period.end,
  afterNextIncome: guide.nextSalaryAmount > 0 || guide.pendingIncomesTotal > 0 ? guide.afterNextIncome : null,
  afterNextIncomeDate: guide.afterNextIncomeDate ?? guide.period.end,
  staleAccounts: guide.accounts.filter((a) => a.freshness.status === 'stale').map((a) => a.name),
  fetchedAt: new Date().toISOString(),
});

export async function loadCachedGuide(): Promise<GuideWidgetData | null> {
  try {
    return JSON.parse((await AsyncStorage.getItem(DATA_KEY)) ?? 'null') as GuideWidgetData | null;
  } catch {
    return null;
  }
}

/** Guarda los datos; devuelve true si cambió algo que se ve en el widget (para no redibujar de más). */
export async function saveCachedGuide(data: GuideWidgetData): Promise<boolean> {
  const previous = await loadCachedGuide();
  await AsyncStorage.setItem(DATA_KEY, JSON.stringify(data)).catch(() => undefined);
  if (!previous) return true;
  const { fetchedAt: _a, ...before } = previous;
  const { fetchedAt: _b, ...after } = data;
  return JSON.stringify(before) !== JSON.stringify(after);
}

export const clearCachedGuide = () => AsyncStorage.removeItem(DATA_KEY).catch(() => undefined);

export async function getHideAmounts(): Promise<boolean> {
  return (await AsyncStorage.getItem(HIDE_KEY).catch(() => null)) === '1';
}

export async function toggleHideAmounts(): Promise<boolean> {
  const next = !(await getHideAmounts());
  await AsyncStorage.setItem(HIDE_KEY, next ? '1' : '0').catch(() => undefined);
  return next;
}

/** Pide la guía a la API (el widget corre por detrás, sin la app abierta). */
export async function fetchGuideState(): Promise<GuideWidgetState> {
  const cached = await loadCachedGuide();
  try {
    const token = await getValidAccessToken();
    if (!token) {
      await clearCachedGuide();
      return { kind: 'signed-out' };
    }
    const data = toWidgetData(await request<SpendingGuide>('/Dashboard/guide', { auth: true }));
    await saveCachedGuide(data);
    return { kind: 'ok', data };
  } catch {
    // Sin conexión o la API falló: se muestra lo último que se supo
    return cached ? { kind: 'ok', data: cached, offline: true } : { kind: 'error' };
  }
}

/** Lo guardado, sin ir a la API (para dibujar al tiro). */
export async function cachedGuideState(): Promise<GuideWidgetState | null> {
  const cached = await loadCachedGuide();
  return cached ? { kind: 'ok', data: cached } : null;
}
