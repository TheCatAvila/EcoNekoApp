import type { TransactionEditRules } from './transactionsService';
import { request } from '../lib/apiClient';
import { buildQuery } from '../lib/query';

/*
 * Servicio de egresos (todos los gastos, no solo los fijos). Contratos de EcoNekoApi:
 *   GET  /Transactions/me?type=2&month=M&year=YYYY  → gastos del mes (débito, efectivo, TC, cuotas, suscripciones, cheques)
 *   POST /Transactions                              → gasto puntual (type = 2)
 *
 * Las transferencias y pagos de tarjeta son type = 3 y no se incluyen: así no se cuenta dos veces
 * una compra con tarjeta de crédito y el pago posterior de esa tarjeta.
 */

export const EXPENSE_TYPE = 2 as const; // TransactionType.Expense

export interface ExpenseTransaction extends TransactionEditRules {
  id: number;
  accountId: number;
  accountName: string;
  cardId?: number | null;
  cardName?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  amount: number;
  description: string;
  /** ISO del backend; la fecha "real" es la parte YYYY-MM-DD (se guarda en UTC). */
  transactionDate: string;
  /** Cuota futura aún no facturada: está programada, todavía no es gasto efectivo. */
  isPending: boolean;
  chequeId?: number | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  /** Cuota o suscripción (KPI de rigidez presupuestaria del backend). */
  isCommittedExpense?: boolean;
  /** Generado en el front a partir de una suscripción activa (el backend no crea su movimiento mensual). */
  isProjected?: boolean;
}

export type ExpenseNature = 'installment' | 'subscription' | 'cheque' | 'variable';

/** Tipo de gasto según los campos que entrega TransactionDto. */
export const getExpenseNature = (tx: ExpenseTransaction): ExpenseNature => {
  if ((tx.installmentTotal ?? 0) > 1) return 'installment';
  if (tx.isCommittedExpense) return 'subscription';
  if (tx.chequeId) return 'cheque';
  return 'variable';
};

export async function getMonthlyExpenses(month: number, year: number): Promise<ExpenseTransaction[]> {
  const params = buildQuery({
    type: String(EXPENSE_TYPE),
    month: String(month),
    year: String(year),
  });
  const list = await request<ExpenseTransaction[]>(`/Transactions/me?${params}`, { auth: true });
  return (list ?? []).map((tx) => ({ ...tx, amount: Number(tx.amount ?? 0) }));
}

/** Suma de ingresos efectivos (no pendientes) del mes, para el "% de tus ingresos". */
export async function getMonthlyIncomeTotal(month: number, year: number): Promise<number> {
  const params = buildQuery({ type: '1', month: String(month), year: String(year) });
  const list = await request<{ amount: number; isPending: boolean }[]>(`/Transactions/me?${params}`, {
    auth: true,
  });
  return (list ?? []).filter((t) => !t.isPending).reduce((sum, t) => sum + Number(t.amount ?? 0), 0);
}

export interface NewSingleExpense {
  accountId: number;
  /** null cuando la cuenta no tiene tarjeta (ej: efectivo). */
  cardId: number | null;
  categoryId: number;
  amount: number;
  description: string;
  /** 'YYYY-MM-DD' */
  date: string;
}

export const createSingleExpense = (expense: NewSingleExpense) =>
  request<ExpenseTransaction>('/Transactions', {
    method: 'POST',
    auth: true,
    body: {
      accountId: expense.accountId,
      cardId: expense.cardId,
      categoryId: expense.categoryId,
      type: EXPENSE_TYPE,
      amount: expense.amount,
      description: expense.description.trim(),
      // Mediodía para que la fecha no cambie de día al pasar a UTC (mismo criterio que ingresos)
      transactionDate: `${expense.date}T12:00:00`,
    },
  });
