import { request } from '../lib/apiClient';
import type { BillingCycle, PlanId } from '../config/plans';

/*
 * Plan del usuario (EcoNekoApi → PlansController). En la web el cobro es una suscripción de Mercado Pago;
 * en la app, de Google Play (ver lib/playBilling.ts):
 *   GET  /Plans/google-play/config     → GooglePlayConfig (ids de productos y el id ofuscado de la cuenta)
 *   POST /Plans/google-play/purchases  { productId, purchaseToken } → UserPlan (la API verifica con Google)
 * Y los de la web:
 *   GET  /Plans/me        → UserPlan
 *   POST /Plans/free      → UserPlan            (elegir Gratis / cancelar el plan pagado)
 *   POST /Plans/checkout  { planId, cycle }     → { redirectUrl }  (link de pago de Mercado Pago)
 *   POST /Plans/sync      → UserPlan            (al volver de Mercado Pago a /planes/retorno)
 *   GET  /Plans/catalog   → precios y límites vigentes de cada plan (público, sin sesión)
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
  /** Dónde se paga el plan vigente (se administra ahí). null si es Gratis. */
  provider?: 'mercadopago' | 'googleplay' | null;
}

export interface GooglePlayConfig {
  /** false si este ambiente no tiene Google Play configurado en la API. */
  enabled: boolean;
  /** Se manda al comprar (obfuscatedAccountId): ata la compra a esta cuenta de EcoNeko. */
  accountId: string;
  /** { plus: 'econeko_plus', premium: 'econeko_premium' } */
  products: Partial<Record<Exclude<PlanId, 'free'>, string>>;
  /** { monthly: 'mensual', yearly: 'anual' } */
  basePlans: Partial<Record<BillingCycle, string>>;
  /** Oferta con la prueba gratis. */
  trialOfferId: string;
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

export const getGooglePlayConfig = () => request<GooglePlayConfig>('/Plans/google-play/config', { auth: true });

export const registerGooglePlayPurchase = (productId: string, purchaseToken: string) =>
  request<UserPlan>('/Plans/google-play/purchases', { method: 'POST', body: { productId, purchaseToken }, auth: true });

/**
 * Precios, créditos diarios, correos al mes, días de prueba y costo de cada acción vigentes (sin sesión).
 * Se devuelve sin tipar: PlanCatalogProvider lo valida con normalizeCatalog (lo que falte sale del respaldo).
 */
export const getPlanCatalog = () => request<unknown>('/Plans/catalog');
