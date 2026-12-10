import { request } from '../lib/apiClient';
import { syncGuideWidget } from '../widget/guide/updateGuideWidget';

/*
 * EcoNeko v2 · Guía de gasto y fotos de saldo (EcoNekoApi):
 *   GET  /Dashboard/guide            → "Te quedan $X" y "Te recomendamos no gastar más de $Y al día"
 *   POST /Accounts/{id}/snapshot     → "Actualizar saldo" (foto de lo que dice el banco)
 *   POST /Accounts/{id}/pay          → "Ya pagué" la tarjeta o línea
 *   GET  /Dashboard/period-summary   → "Ganaste, gastaste y en qué" (etapa 4)
 */

export interface MonthAmount {
  year: number;
  month: number;
  amount: number;
}

export type FreshnessStatus = 'fresh' | 'aging' | 'stale';

export interface AccountFreshness {
  status: FreshnessStatus;
  /** 'YYYY-MM-DD' */
  lastUpdate: string;
  daysSinceUpdate: number;
  /** Ej: "Actualizada hace 3 días" */
  label: string;
  message?: string | null;
  missingStatement: boolean;
}

export interface BalanceSnapshot {
  id: number;
  source: 'initial' | 'manual' | 'statement' | 'cartola' | 'screenshot' | 'assistant';
  effectiveDate: string;
  balance: number;
  creditLimit?: number | null;
  amountDue?: number | null;
  minimumDue?: number | null;
  dueDate?: string | null;
  billingDate?: string | null;
  futureInstallments: MonthAmount[];
  paidAmount: number;
  pendingDue: number;
  statementCarriedOver: boolean;
  createdAt: string;
}

export interface GuidePeriod {
  start: string;
  end: string;
  daysLeft: number;
  isCalendarMonth: boolean;
  primaryIncomeId?: number | null;
  primaryIncomeName?: string | null;
  primaryIncomeAmount?: number | null;
  primaryIncomeIsVariable: boolean;
  primaryIncomeOverdue: boolean;
  primaryIncomePendingTransactionId?: number | null;
}

export interface GuideMoneyAccount {
  accountId: number;
  name: string;
  balance: number;
  isEstimate: boolean;
}

export type DeductionKind =
  | 'cardDue'
  | 'cardUnbilled'
  | 'cardNoStatement'
  | 'nextInstallments'
  | 'creditLine'
  | 'subscription'
  | 'cardCommitment'
  | 'loanPayment'
  | 'cheque';

export interface GuideDeduction {
  kind: DeductionKind;
  label: string;
  amount: number;
  dueDate?: string | null;
  isOverdue: boolean;
  accountId?: number | null;
  accountName?: string | null;
  explanation: string;
}

export interface GuidePendingIncome {
  kind: 'income' | 'cheque';
  transactionId?: number | null;
  recurringIncomeId?: number | null;
  chequeId?: number | null;
  description: string;
  amount: number;
  expectedDate: string;
  isOverdue: boolean;
}

export interface GuideInstallments {
  nextStatementTotal: number;
  upcoming: MonthAmount[];
  upcomingTotal: number;
  monthsCommitted: number;
  alert?: string | null;
}

export interface GuideAccountStatus {
  accountId: number;
  name: string;
  typeName: string;
  freshness: AccountFreshness;
}

export interface SpendingGuide {
  period: GuidePeriod;
  availableMoney: number;
  moneyAccounts: GuideMoneyAccount[];
  deductions: GuideDeduction[];
  totalDeductions: number;
  /** Te quedan: lo que tienes hoy − lo que debes pagar (liquidez real, sin plata que no ha llegado). */
  remaining: number;
  /** Igual a remaining (compatibilidad). */
  remainingWithoutIncomes: number;
  /** v2.1: tu próximo sueldo principal (0 si no hay). */
  nextSalaryAmount: number;
  /** v2.1 "Cuando llegue tu sueldo": remaining + por recibir + próximo sueldo = con cuánto partes el periodo siguiente. */
  afterNextIncome: number;
  afterNextIncomeDate?: string | null;
  /** v2.1: lo que tendrías en el peor momento del periodo (pagos en su fecha, ingresos en la suya). */
  lowestCash: number;
  lowestCashDate: string;
  /** v2.1: día en que un ingreso te deja otra vez sobre cero. */
  cashRecoversOn?: string | null;
  dailyRecommended: number;
  isInDeficit: boolean;
  pendingIncomes: GuidePendingIncome[];
  pendingIncomesTotal: number;
  installments: GuideInstallments;
  accounts: GuideAccountStatus[];
  staleAccountsCount: number;
  agingAccountsCount: number;
  oldestDataDate?: string | null;
  savingsTotal: number;
  credit: {
    totalLimit: number;
    used: number;
    available: number;
    utilizationPct: number;
    status: 'Healthy' | 'Warning' | 'Danger';
  };
  loanDebt: number;
  netWorth: number;
}

/** Cada vez que la app obtiene la guía, también se actualiza el widget "Te quedan hoy". */
export const getSpendingGuide = async () => {
  const guide = await request<SpendingGuide>('/Dashboard/guide', { auth: true });
  void syncGuideWidget(guide);
  return guide;
};

/* ───────────── Resumen del periodo (etapa 4) ───────────── */

export interface PeriodCategory {
  categoryId?: number | null;
  name: string;
  icon: string;
  amount: number;
  /** 0-100, sobre lo gastado. */
  percent: number;
  /** Lo gastado en la categoría el periodo anterior (solo en el periodo en curso). */
  previousAmount?: number | null;
}

export interface PeriodSummary {
  /** 'YYYY-MM-DD' */
  start: string;
  /** Último día incluido ('YYYY-MM-DD'). */
  end: string;
  isCurrent: boolean;
  isCalendarMonth: boolean;
  earned: number;
  /** Ingresos − cambio del patrimonio (según las fotos de las cuentas). */
  spent: number;
  saved: number;
  categorized: number;
  /** Gasto que muestran los saldos pero no está anotado. */
  unclassified: number;
  /** Anotado de más respecto de lo que muestran los saldos. */
  unexplainedIncome: number;
  netWorthStart: number;
  netWorthEnd: number;
  categories: PeriodCategory[];
  accountsWithoutPhoto: number;
  lessons: string[];
}

export const getPeriodSummary = (previous = false) =>
  request<PeriodSummary>(`/Dashboard/period-summary?previous=${previous}`, { auth: true });

export interface SnapshotInput {
  /** Saldo (dinero, ahorro) o cupo utilizado (tarjetas y líneas). */
  balance: number;
  creditLimit?: number | null;
  /** 'YYYY-MM-DD' (por defecto hoy) */
  effectiveDate?: string | null;
  amountDue?: number | null;
  minimumDue?: number | null;
  /** 'YYYY-MM-DD' */
  dueDate?: string | null;
  billingDate?: string | null;
  futureInstallments?: MonthAmount[] | null;
  source?: 'manual' | 'screenshot';
  note?: string | null;
}

const asCalendar = (date?: string | null) => (date ? `${date}T12:00:00` : null);

export const recordSnapshot = <T = unknown>(accountId: number, input: SnapshotInput) =>
  request<T>(`/Accounts/${accountId}/snapshot`, {
    method: 'POST',
    auth: true,
    body: {
      ...input,
      effectiveDate: asCalendar(input.effectiveDate),
      dueDate: asCalendar(input.dueDate),
      billingDate: asCalendar(input.billingDate),
    },
  });

export interface PayCardInput {
  amount: number;
  sourceAccountId: number;
  kind: 'total' | 'minimum' | 'other';
  /** 'YYYY-MM-DD' (por defecto hoy) */
  paymentDate?: string | null;
}

export const payCard = <T = unknown>(accountId: number, input: PayCardInput) =>
  request<T>(`/Accounts/${accountId}/pay`, {
    method: 'POST',
    auth: true,
    body: { ...input, paymentDate: asCalendar(input.paymentDate) },
  });

/* ───────────── Helpers de texto ───────────── */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const monthLabel = (month: number) => MONTHS[(month - 1 + 12) % 12];

/** 'YYYY-MM-DD' → "8 de diciembre" (sin desfase de zona horaria). */
export const formatGuideDate = (iso?: string | null) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  return `${d} de ${monthLabel(m)}`;
};
