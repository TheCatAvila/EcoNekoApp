import { request } from '../lib/apiClient';
import { notifyDraftsChanged, type AiDraft } from './aiDraftsService';

/*
 * Suscripciones detectadas (EcoNekoApi):
 *   - Al leer un estado de cuenta o cartola (Subir estado de cuenta o documento a NekoAI), el borrador trae
 *     detectedSubscriptions: cada una con su casilla; las marcadas se crean como egreso fijo al confirmar.
 *   - POST /Subscriptions/detect → revisa los movimientos ya registrados y devuelve un borrador de egreso fijo
 *     por cada suscripción encontrada (los pendientes del mismo servicio no se duplican).
 * El cobro del documento queda como gasto normal: la suscripción parte en el próximo ciclo.
 */

export interface DetectedSubscription {
  /** Marcada para crearla al confirmar. */
  include: boolean;
  /** Nombre limpio del servicio, ej: "Smart Fit" (editable). */
  name: string;
  /** Glosa tal como venía en el documento. */
  description: string;
  amount: number;
  /** 'YYYY-MM-DD' */
  lastChargeDate: string;
  executionDay: number;
  /** Primer cobro que hará EcoNeko ('YYYY-MM-DD'): el próximo ciclo. */
  firstBillingDate: string;
  categoryId?: number | null;
  categoryName?: string | null;
  /** Por qué se detectó: "Servicio de cobro recurrente", "Se repite cada mes · también en octubre"... */
  reason: string;
  monthsSeen: number;
}

/** Revisa el historial y deja borradores de egreso fijo. Devuelve los borradores (nuevos o ya pendientes). */
export async function detectSubscriptionsInHistory(): Promise<AiDraft[]> {
  const drafts = await request<AiDraft[]>('/Subscriptions/detect', { method: 'POST', auth: true });
  notifyDraftsChanged();
  return drafts ?? [];
}
