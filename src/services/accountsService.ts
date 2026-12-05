import { request } from '../lib/apiClient';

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
