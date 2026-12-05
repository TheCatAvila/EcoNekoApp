import { request } from '../lib/apiClient';
import type { BillingCycle, PlanId } from '../config/plans';

/*
 * Plan del usuario (EcoNekoApi → PlansController). El cobro es una suscripción de Mercado Pago:
 *   GET  /Plans/me        → UserPlan
 *   POST /Plans/free      → UserPlan            (elegir Gratis / cancelar el plan pagado)
 *   POST /Plans/checkout  { planId, cycle }     → { redirectUrl }  (link de pago de Mercado Pago)
 *   POST /Plans/sync      → UserPlan            (al volver de Mercado Pago a /planes/retorno)
 *
 * Ojo: no usar /Subscriptions, que ya son las suscripciones de egresos fijos del usuario.
 */

export type PlanStatus = 'free' | 'trial' | 'active' | 'past_due' | 'paused' | 'cancelled';

export interface UserPlan {
  planId: PlanId;
  cycle: BillingCycle | null;
  /** ISO: próximo cobro. null si es Gratis o si ya no se renueva. */
  renewsAt: string | null;
  /** true si el usuario ya eligió plan alguna vez (onboarding completo) */
  hasChosenPlan: boolean;
  status: PlanStatus;
  /** ISO: término de la prueba gratis (si está en prueba). */
  trialEndsAt: string | null;
  /** ISO: hasta cuándo sigue el plan si ya no se renueva (cancelado o pausado). */
  endsAt: string | null;
  /** true si al contratar tendría prueba gratis (solo la primera suscripción). */
  isTrialEligible: boolean;
  trialDays: number;
  /** true si hay un pago iniciado hace poco que Mercado Pago aún no confirma. */
  hasPendingCheckout: boolean;
}

export interface CheckoutResult {
  /** Link de pago de Mercado Pago. */
  redirectUrl: string;
}

export const getMyPlan = () => request<UserPlan>('/Plans/me', { auth: true });

export const chooseFreePlan = () => request<UserPlan>('/Plans/free', { method: 'POST', auth: true });

export const startCheckout = (planId: Exclude<PlanId, 'free'>, cycle: BillingCycle) =>
  request<CheckoutResult>('/Plans/checkout', { method: 'POST', body: { planId, cycle }, auth: true });

export const syncMyPlan = () => request<UserPlan>('/Plans/sync', { method: 'POST', auth: true });
