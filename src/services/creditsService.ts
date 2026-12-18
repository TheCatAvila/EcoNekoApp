import { request } from '../lib/apiClient';
import type { CreditAction, PlanId } from '../config/plans';

/** GET /credits/me (CreditBalanceDto de la API). */
export interface CreditBalance {
  planId: PlanId;
  /** Créditos que da el plan cada día. */
  dailyCredits: number;
  /** Usados hoy (puede pasar un poco de dailyCredits si dos acciones coinciden). */
  used: number;
  /** Quedan hoy (nunca negativo). */
  remaining: number;
  /** Próxima recarga (medianoche en Chile), ISO en UTC. */
  resetsAt: string;
  /** Costo de cada acción según la API. */
  costs: Partial<Record<CreditAction, number>>;
  /** Plan siguiente y sus créditos diarios (null si ya tiene el más alto). */
  nextPlan: { planId: PlanId; dailyCredits: number } | null;
  /**
   * Solo en el plan Gratis: sus cupos por acción (Gratis no usa créditos; dailyCredits/used/remaining quedan solo
   * como referencia). null o ausente en los planes pagados.
   */
  free?: FreeUsage | null;
}

/** Cupo de una acción del plan Gratis. */
export interface FreeQuota {
  /** day = hoy · week = esta semana (lunes a domingo) · welcome = primera semana de la cuenta. */
  period: 'day' | 'week' | 'welcome';
  limit: number;
  used: number;
  remaining: number;
  /** Cuándo se renueva (ISO UTC). */
  resetsAt: string;
}

/** Cupos del plan Gratis y cuánto lleva usado. */
export interface FreeUsage {
  /** Primera semana de la cuenta: más documentos y una llamada más larga. */
  welcome: boolean;
  welcomeEndsAt: string | null;
  /** Mensajes y notas de voz de hoy. */
  messages: FreeQuota;
  documents: FreeQuota;
  calls: FreeQuota;
  /** Duración máxima de cada llamada, en segundos. */
  callSeconds: number;
}

export const getMyCredits = () => request<CreditBalance>('/credits/me', { auth: true });

/** Rangos del historial de uso (días, contando hoy). */
export type UsageRange = 7 | 30 | 90;

/** GET /credits/usage?days=N (CreditUsageHistoryDto de la API): en qué gastó sus créditos en los últimos días. */
export interface CreditUsageHistory {
  days: UsageRange;
  /** Primer día del rango y hoy, "yyyy-MM-dd" (hora de Chile). */
  from: string;
  to: string;
  planId: PlanId;
  /** Créditos diarios del plan actual (la línea de referencia del gráfico). */
  dailyCredits: number;
  totalCredits: number;
  /** Días del rango en que usó NekoAI. */
  activeDays: number;
  /** Total por acción, de la que más gastó a la que menos (incluye las que no usó, con 0). */
  byAction: { action: CreditAction; credits: number; quantity: number }[];
  /** Un elemento por día del rango, del más antiguo a hoy (los días sin uso vienen con 0). */
  daily: { day: string; credits: number; byAction: Partial<Record<CreditAction, number>> }[];
}

export const getCreditUsage = (days: UsageRange) =>
  request<CreditUsageHistory>(`/credits/usage?days=${days}`, { auth: true });

