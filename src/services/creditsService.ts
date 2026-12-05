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
}

export const getMyCredits = () => request<CreditBalance>('/credits/me', { auth: true });
