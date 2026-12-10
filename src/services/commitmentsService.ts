import { request } from '../lib/apiClient';

/*
 * EcoNeko v2 · Compromisos (etapa 3):
 *   GET    /commitments                         → todos (suscripciones, cuentas, arriendo, otros, cuotas y cheques)
 *   POST   /commitments                         → nuevo (suscripción, cuenta básica, arriendo u otro)
 *   PUT    /commitments/{id}                    → editar
 *   DELETE /commitments/{id}                    → eliminar
 *   POST   /commitments/{source}/{id}/paid      → "Ya lo pagué" / "Ya se cobró" / "Ya lo recibí"
 */

export type CommitmentSource = 'subscription' | 'loan' | 'cheque';
export type CommitmentKind = 'subscription' | 'bill' | 'rent' | 'other' | 'loan' | 'chequeIssued' | 'chequeReceived';
export type CommitmentStatus = 'upcoming' | 'due' | 'overdue';
export type CommitmentGroup = 'thisWeek' | 'beforePayday' | 'later';
export type CommitmentFrequency = 'weekly' | 'monthly' | 'yearly' | 'once';

export interface Commitment {
  source: CommitmentSource;
  id: number;
  kind: CommitmentKind;
  kindLabel: string;
  name: string;
  amount: number;
  dueDate?: string | null;
  daysUntilDue?: number | null;
  status: CommitmentStatus;
  statusLabel: string;
  paidThisCycle: boolean;
  lastPaidOn?: string | null;
  group: CommitmentGroup;
  frequency?: CommitmentFrequency | null;
  interval: number;
  executionDay?: number | null;
  accountId?: number | null;
  accountName?: string | null;
  accountTypeName?: string | null;
  cardId?: number | null;
  cardName?: string | null;
  isCardCharged: boolean;
  isIncome: boolean;
  deductsThisPeriod: boolean;
  categoryId?: number | null;
  categoryName?: string | null;
  categoryIcon?: string | null;
  annualizedCost?: number | null;
  paidInstallments?: number | null;
  totalInstallments?: number | null;
  chequeNumber?: string | null;
  counterpart?: string | null;
  explanation: string;
}

export interface CommitmentsOverview {
  items: Commitment[];
  periodEnd: string;
  periodIsCalendarMonth: boolean;
  deductedThisPeriod: number;
  chargedToCardsThisPeriod: number;
  toReceiveThisPeriod: number;
  monthlyTotal: number;
  overdueCount: number;
}

/** Códigos del backend (CommitmentKind y SubscriptionFrequency). */
export const KIND_CODES = { subscription: 1, bill: 2, rent: 3, other: 4 } as const;
export const FREQUENCY_CODES = { weekly: 1, monthly: 2, yearly: 3, once: 4 } as const;

export type EditableKind = keyof typeof KIND_CODES;

export interface SaveCommitmentInput {
  name: string;
  amount: number;
  kind: EditableKind;
  frequency: CommitmentFrequency;
  interval?: number;
  /** 'YYYY-MM-DD' (obligatorio si es "una vez") */
  nextBillingDate?: string | null;
  executionDay: number;
  accountId: number;
  cardId?: number | null;
  categoryId?: number | null;
}

const toBody = (input: SaveCommitmentInput) => ({
  name: input.name.trim(),
  amount: input.amount,
  kind: KIND_CODES[input.kind],
  frequency: FREQUENCY_CODES[input.frequency],
  interval: input.interval ?? 1,
  nextBillingDate: input.nextBillingDate || null,
  executionDay: input.executionDay,
  accountId: input.accountId,
  cardId: input.cardId ?? null,
  categoryId: input.categoryId ?? null,
});

export const getCommitments = () => request<CommitmentsOverview>('/commitments', { auth: true });

export const createCommitment = (input: SaveCommitmentInput) =>
  request<number>('/commitments', { method: 'POST', auth: true, body: toBody(input) });

export const updateCommitment = (id: number, input: SaveCommitmentInput) =>
  request<number>(`/commitments/${id}`, { method: 'PUT', auth: true, body: toBody(input) });

export const deleteCommitment = (id: number) =>
  request<boolean>(`/commitments/${id}`, { method: 'DELETE', auth: true });

export interface MarkPaidInput {
  sourceAccountId?: number | null;
  amount?: number | null;
  /** 'YYYY-MM-DD' (por defecto hoy) */
  paidOn?: string | null;
}

export const markCommitmentPaid = (source: CommitmentSource, id: number, input: MarkPaidInput = {}) =>
  request<{ message: string }>(`/commitments/${source}/${id}/paid`, {
    method: 'POST',
    auth: true,
    body: { ...input, paidOn: input.paidOn ? `${input.paidOn}T12:00:00` : null },
  });

/** Texto del botón principal según el compromiso. */
export const paidActionLabel = (c: Commitment) => {
  if (c.kind === 'chequeReceived') return 'Ya lo recibí';
  if (c.kind === 'chequeIssued' || c.isCardCharged) return 'Ya se cobró';
  return 'Ya lo pagué';
};
