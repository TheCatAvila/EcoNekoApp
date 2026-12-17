import { request } from '../lib/apiClient';
import { buildQuery } from '../lib/query';

/*
 * Eliminar cuentas y tarjetas (EcoNekoApi):
 *   DELETE /Accounts/{id}  → sin historial se borra; con movimientos se ARCHIVA (se oculta y no suma,
 *                            pero sus movimientos pasados se conservan). Sus tarjetas, egresos e ingresos
 *                            fijos se desactivan.
 *   DELETE /Cards/{id}     → sin movimientos se borra; con movimientos se archiva.
 * Los créditos (Loan) se eliminan con DELETE /Loans/{id} (loansService).
 */

export interface DeleteResult {
  /** true = tenía historial: se archivó en vez de borrarse. */
  archived: boolean;
  /** Mensaje listo para mostrar. */
  message: string;
}

export const deleteAccount = (id: number) =>
  request<DeleteResult>(`/Accounts/${id}`, { method: 'DELETE', auth: true });

export const deleteCard = (id: number) =>
  request<DeleteResult>(`/Cards/${id}`, { method: 'DELETE', auth: true });

/* ───────────── Tarjetas: catálogo de diseños, crear y editar ───────────── */

export interface CardProduct {
  id: number;
  bankId: number;
  name: string;
  /** Credit | Debit | Prepaid, o null si sirve para cualquiera. */
  cardTypeName?: string | null;
  brandCode: number;
  brandName: string;
  imageUrl?: string | null;
}

export interface SaveCardPayload {
  name: string;
  brand: number;
  lastFourDigits: string | null;
  /** null = diseño generado con el color y logo del banco. */
  cardProductId: number | null;
}

/** Diseños del catálogo para un banco (y tipo de tarjeta). Sin catálogo en el servidor, lista vacía. */
export const getCardProducts = async (bankId: number, cardType?: string | null) => {
  try {
    return await request<CardProduct[]>(`/Cards/products?${buildQuery({ bankId, cardType: cardType ?? undefined })}`, {
      auth: true,
    });
  } catch {
    return [] as CardProduct[];
  }
};

export const createCard = (accountId: number, payload: SaveCardPayload) =>
  request('/Cards', { method: 'POST', auth: true, body: { accountId, ...payload } });

export const updateCard = (cardId: number, payload: SaveCardPayload) =>
  request(`/Cards/${cardId}`, { method: 'PATCH', auth: true, body: payload });
