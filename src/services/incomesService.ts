import type { TransactionEditRules } from './transactionsService';
import { request } from '../lib/apiClient';
import { buildQuery } from '../lib/query';

/*
 * Servicio de ingresos (contratos de EcoNekoApi):
 *   GET    /Transactions/me?type=1&month=M&year=YYYY[&isPending=true]
 *   POST   /Transactions                          → ingreso puntual
 *   PATCH  /Transactions/{id}/confirm-income      → "¡Ya lo recibí!" { actualAmount? }
 *   GET    /recurring-incomes/me                  → ingresos fijos
 *   POST   /recurring-incomes                     → nuevo ingreso fijo
 *   DELETE /recurring-incomes/{id}                → desactiva y borra sus pendientes
 *   POST   /recurring-incomes/{id}/amount-changes { effectiveFrom, amount } → "desde tal fecha el monto es X"
 *   DELETE /recurring-incomes/{id}/amount-changes/{changeId}
 *   PATCH  /recurring-incomes/{id}/role { isPrimary?, isVariable? } → v2: ingreso principal / variable
 */

export const INCOME_TYPE = 1 as const; // TransactionType.Income

/** IncomeFrequency del backend (0-based): Daily=0, Weekly=1, BiWeekly=2, Monthly=3, CustomDays=4, Once=5 */
const INCOME_FREQUENCY_MONTHLY = 3;

export interface IncomeTransaction extends TransactionEditRules {
  id: number;
  accountId: number;
  accountName: string;
  categoryId?: number | null;
  categoryName?: string | null;
  amount: number;
  description: string;
  transactionDate: string;
  isPending: boolean;
  typeCode?: number;
  recurringIncomeId?: number | null;
  chequeId?: number | null;
}

/** Cambio de monto programado: desde effectiveFrom el ingreso fijo es amount. */
export interface ScheduledAmount {
  id: number;
  /** 'YYYY-MM-DD...' */
  effectiveFrom: string;
  amount: number;
}

export interface RecurringIncome {
  id: number;
  accountId: number;
  accountName?: string | null;
  categoryName?: string | null;
  /** Monto del próximo pago. */
  amount: number;
  description: string;
  dayOfMonth: number;
  /** 'Monthly' | 'BiWeekly' | 'Weekly' | 'Daily' | 'CustomDays' | 'Once' */
  frequency: string;
  isActive: boolean;
  nextTriggerDate?: string | null;
  /** Ingreso de una sola vez (un bono): aparece en "Por recibir", no en ingresos fijos. */
  isOneTime: boolean;
  scheduledAmounts: ScheduledAmount[];
  /** v2: ingreso principal (el sueldo que marca el periodo del home). */
  isPrimary: boolean;
  /** v2: ingreso variable (boletas, turnos): se proyecta con el promedio de lo recibido. */
  isVariable: boolean;
}

export interface NewSingleIncome {
  accountId: number;
  categoryId: number | null;
  amount: number;
  description: string;
  /** 'YYYY-MM-DD' */
  date: string;
}

export interface NewRecurringIncome {
  accountId: number;
  categoryId: number | null;
  amount: number;
  description: string;
  dayOfMonth: number;
  alreadyReceivedThisMonth: boolean;
}

interface RecurringIncomeDto {
  id: number;
  accountId: number;
  accountName: string;
  categoryName?: string | null;
  amount: number;
  description: string;
  isActive: boolean;
  executionDay?: number | null;
  dayOfMonth?: number | null;
  nextTriggerDate?: string | null;
  frequency?: string | null;
  isOneTime?: boolean | null;
  scheduledAmounts?: ScheduledAmount[] | null;
  isPrimary?: boolean | null;
  isVariable?: boolean | null;
}

const toRecurringIncome = (dto: RecurringIncomeDto): RecurringIncome => ({
  id: dto.id,
  accountId: dto.accountId,
  accountName: dto.accountName ?? null,
  categoryName: dto.categoryName ?? null,
  amount: Number(dto.amount ?? 0),
  description: dto.description || 'Ingreso fijo',
  dayOfMonth: Number(dto.executionDay ?? dto.dayOfMonth ?? 1),
  frequency: dto.frequency ?? 'Monthly',
  isActive: dto.isActive,
  nextTriggerDate: dto.nextTriggerDate ?? null,
  isOneTime: dto.isOneTime ?? dto.frequency === 'Once',
  scheduledAmounts: (dto.scheduledAmounts ?? []).map((s) => ({ ...s, amount: Number(s.amount ?? 0) })),
  isPrimary: dto.isPrimary ?? false,
  isVariable: dto.isVariable ?? false,
});

export async function getMonthlyIncomes(month: number, year: number): Promise<IncomeTransaction[]> {
  const params = buildQuery({
    type: String(INCOME_TYPE),
    month: String(month),
    year: String(year),
  });
  const list = await request<IncomeTransaction[]>(`/Transactions/me?${params}`, { auth: true });
  return list ?? [];
}

/** Ingresos fijos "por recibir" (cualquier mes). */
export async function getPendingIncomes(): Promise<IncomeTransaction[]> {
  const list = await request<IncomeTransaction[]>(
    `/Transactions/me?type=${INCOME_TYPE}&isPending=true`,
    { auth: true }
  );
  return list ?? [];
}

export const createSingleIncome = (income: NewSingleIncome) =>
  request('/Transactions', {
    method: 'POST',
    auth: true,
    body: {
      accountId: income.accountId,
      categoryId: income.categoryId,
      type: INCOME_TYPE,
      amount: income.amount,
      description: income.description,
      transactionDate: `${income.date}T12:00:00`,
    },
  });

export const createRecurringIncome = (income: NewRecurringIncome) =>
  request('/recurring-incomes', {
    method: 'POST',
    auth: true,
    body: {
      accountId: income.accountId,
      categoryId: income.categoryId,
      amount: income.amount,
      description: income.description,
      frequency: INCOME_FREQUENCY_MONTHLY,
      executionDay: income.dayOfMonth,
      alreadyReceivedThisMonth: income.alreadyReceivedThisMonth,
    },
  });

/** Confirma un ingreso pendiente; si llegó otro monto, se envía en actualAmount. */
export const confirmPendingIncome = (transactionId: number, actualAmount?: number) =>
  request(`/Transactions/${transactionId}/confirm-income`, {
    method: 'PATCH',
    auth: true,
    body: { actualAmount: actualAmount ?? null },
  });

/** Ingresos fijos activos (sin los de una sola vez, que se ven en "Por recibir"). */
export async function getRecurringIncomes(): Promise<RecurringIncome[]> {
  const list = await request<RecurringIncomeDto[]>('/recurring-incomes/me', { auth: true });
  return (list ?? []).map(toRecurringIncome).filter((r) => r.isActive && !r.isOneTime);
}

/** "Desde effectiveFrom ('YYYY-MM-DD') el monto es amount". Si ya rige para el próximo pago, cambia el monto actual. */
export const scheduleRecurringAmount = (id: number, effectiveFrom: string, amount: number) =>
  request(`/recurring-incomes/${id}/amount-changes`, {
    method: 'POST',
    auth: true,
    body: { effectiveFrom, amount },
  });

export async function cancelRecurringAmountChange(id: number, changeId: number): Promise<void> {
  await request<null>(`/recurring-incomes/${id}/amount-changes/${changeId}`, { method: 'DELETE', auth: true });
}

export async function deleteRecurringIncome(id: number): Promise<void> {
  await request<null>(`/recurring-incomes/${id}`, { method: 'DELETE', auth: true });
}

/** v2: marca el ingreso como principal y/o variable (lo que no se envía no cambia). */
export const setRecurringIncomeRole = (id: number, role: { isPrimary?: boolean; isVariable?: boolean }) =>
  request<{ id: number; isPrimary: boolean; isVariable: boolean }>(`/recurring-incomes/${id}/role`, {
    method: 'PATCH',
    auth: true,
    body: role,
  });
