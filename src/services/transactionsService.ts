import { request } from '../lib/apiClient';
import { emitAppEvent } from '../lib/events';

/*
 * Etapa 5 (#13): corregir y eliminar movimientos ya registrados.
 *   PATCH  /Transactions/{id}  { description?, categoryId?, transactionDate?, amount?, accountId?, cardId? }
 *   DELETE /Transactions/{id}  → deshace el efecto en saldos, estados de cuenta y créditos
 * Qué se puede cambiar lo dice cada movimiento de GET /Transactions/me (canEdit*, canDelete, editNote).
 */

/** Reglas que vienen en cada movimiento (TransactionEditPolicy en la API). */
export interface TransactionEditRules {
  canEditDetails?: boolean;
  canEditDate?: boolean;
  canEditAmount?: boolean;
  canMove?: boolean;
  canDelete?: boolean;
  /** Por qué algo no se puede (o cómo se corrige una compra en cuotas). */
  editNote?: string | null;
  installmentPlanId?: number | null;
  subscriptionId?: number | null;
}

export interface UpdateTransactionPatch {
  description?: string;
  categoryId?: number;
  /** 'YYYY-MM-DD' */
  transactionDate?: string;
  amount?: number;
  accountId?: number;
  cardId?: number;
}

export interface DeleteTransactionResult {
  removedCount: number;
  message: string;
}

/** Se emite al editar o eliminar un movimiento (las pantallas que lo muestran se recargan). */
export const TRANSACTIONS_CHANGED_EVENT = 'econeko:transactions-changed';
export const notifyTransactionsChanged = () => emitAppEvent(TRANSACTIONS_CHANGED_EVENT);

export const canOpenTransaction = (tx: { id: number } & TransactionEditRules) =>
  tx.id > 0 && !!(tx.canEditDetails || tx.canDelete || tx.editNote);

export async function updateTransaction(id: number, patch: UpdateTransactionPatch) {
  const result = await request<unknown>(`/Transactions/${id}`, { method: 'PATCH', body: patch, auth: true });
  notifyTransactionsChanged();
  return result;
}

export async function deleteTransaction(id: number): Promise<DeleteTransactionResult> {
  const result = await request<DeleteTransactionResult>(`/Transactions/${id}`, { method: 'DELETE', auth: true });
  notifyTransactionsChanged();
  return result;
}
