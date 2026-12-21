import { request } from '../lib/apiClient';
import type { DetectedSubscription } from './subscriptionDetectionService';
import type { TransferAccountKind } from './transferInfoService';
import { emitAppEvent, onAppEvent } from '../lib/events';
import { notifyNekoOk } from '../lib/nekoEvents';

/*
 * Borradores de NekoAI (etapa 2). NekoAI solo los PROPONE; el usuario los confirma aquí.
 *   GET  /AiDrafts?status=pending|all
 *   GET  /AiDrafts/pending-count
 *   POST /AiDrafts/{id}/confirm   { payload? }  (payload = contenido editado; sin él, tal cual)
 *   POST /AiDrafts/{id}/reject
 */

export type AiDraftType =
  | 'expense'
  | 'income'
  | 'cardPayment'
  | 'transfer'
  | 'account'
  | 'statement'
  | 'movementBatch'
  | 'cheques'
  | 'subscription'
  | 'installmentPlan'
  | 'loan'
  | 'loanPayment'
  | 'transactionEdit'
  | 'transactionDelete'
  | 'chequeStatus'
  | 'recurringIncome'
  | 'expectedIncome'
  | 'recurringIncomeChange'
  | 'entityDelete'
  | 'balanceSnapshot'
  | 'commitmentPaid'
  | 'transferInfo';
export type AiDraftStatus = 'pending' | 'confirmed' | 'rejected';

export interface ExpenseDraftPayload {
  accountId: number;
  accountName: string;
  cardId?: number | null;
  cardName?: string | null;
  amount: number;
  description: string;
  categoryId?: number | null;
  categoryName?: string | null;
  /** 'YYYY-MM-DD' */
  date: string;
  installments: number;
}

export interface IncomeDraftPayload {
  accountId: number;
  accountName: string;
  amount: number;
  description: string;
  categoryId?: number | null;
  categoryName?: string | null;
  date: string;
}

export interface CardPaymentDraftPayload {
  sourceAccountId: number;
  sourceAccountName: string;
  creditAccountId: number;
  creditAccountName: string;
  amount: number;
  date: string;
}

export interface TransferDraftPayload {
  sourceAccountId: number;
  sourceAccountName: string;
  destinationAccountId: number;
  destinationAccountName: string;
  amount: number;
  description: string;
  date: string;
}

export interface AccountDraftPayload {
  name: string;
  /** 1 Corriente/Vista, 2 Prepago, 3 Efectivo, 4 Tarjeta de crédito, 5 Línea de crédito */
  accountType: number;
  bankId?: number | null;
  bankName?: string | null;
  currency: string;
  /** Saldo (débito/prepago/efectivo) o cupo utilizado (crédito) */
  initialBalance: number;
  creditLimit?: number | null;
  billingDay?: number | null;
  dueDay?: number | null;
  createCard: boolean;
  /** 0 Desconocida, 1 Visa, 2 Mastercard, 3 Amex */
  cardBrand: number;
  cardLastFourDigits?: string | null;
}

/** Movimiento de un estado de cuenta. Monto negativo = devolución o reverso. */
export interface StatementDraftItem {
  date: string;
  description: string;
  amount: number;
  categoryId?: number | null;
  categoryName?: string | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
  /** Compra ya registrada con la que se concilió (no se duplica). */
  matchedTransactionId?: number | null;
}

/** Estado de cuenta leído de un documento (etapa 3). Si la tarjeta no existe, newAccount la crea. */
export interface StatementDraftPayload {
  accountId?: number | null;
  accountName?: string | null;
  cardId?: number | null;
  newAccount?: AccountDraftPayload | null;
  periodMonth: number;
  periodYear: number;
  emissionDate: string;
  dueDate: string;
  officialTotalBilled: number;
  /** v2: pago mínimo (solo para avisar de los intereses). */
  minimumDue?: number | null;
  /** v2: cupo total leído del estado de cuenta. */
  creditLimit?: number | null;
  /** v2: cuotas de los próximos meses (sin el mes del estado de cuenta). */
  futureInstallments?: { year: number; month: number; amount: number }[] | null;
  transactions: StatementDraftItem[];
  sourceFileName?: string | null;
  /** Cobros que parecen suscripciones: las marcadas se crean como egreso fijo al confirmar. */
  detectedSubscriptions?: DetectedSubscription[];
}

/**
 * v2: ownTransfer = traspaso entre tus cuentas (no es gasto ni ingreso);
 * confirmIncome = el abono es un ingreso que esperabas (se marca "Ya lo recibí").
 */
export type BatchItemKind = 'expense' | 'income' | 'refund' | 'cardPayment' | 'ownTransfer' | 'confirmIncome';

export interface BatchDraftItem {
  include: boolean;
  kind: BatchItemKind;
  date: string;
  description: string;
  amount: number;
  categoryId?: number | null;
  categoryName?: string | null;
  /** Solo pagos de tarjeta */
  creditAccountId?: number | null;
  creditAccountName?: string | null;
  possibleDuplicate: boolean;
  note?: string | null;
  /** v2: 'in' = entra dinero a la cuenta de la cartola; 'out' = sale. */
  direction?: 'in' | 'out' | null;
  /** v2 (ownTransfer): la otra cuenta tuya. */
  ownAccountId?: number | null;
  ownAccountName?: string | null;
  /** v2 (ownTransfer): el otro lado ya registrado, que se reclasifica como traspaso. */
  matchedTransactionId?: number | null;
  /** v2 (confirmIncome): el ingreso por recibir que se marca como recibido. */
  pendingIncomeTransactionId?: number | null;
}

/** Movimientos de una cartola (etapa 3). */
export interface MovementBatchDraftPayload {
  accountId?: number | null;
  accountName?: string | null;
  newAccount?: AccountDraftPayload | null;
  closingBalance?: number | null;
  /** v2: día del saldo final. */
  closingDate?: string | null;
  setBalanceToClosing: boolean;
  items: BatchDraftItem[];
  sourceFileName?: string | null;
  /** Cargos que parecen suscripciones (PAC, cargos automáticos): las marcadas se crean como egreso fijo. */
  detectedSubscriptions?: DetectedSubscription[];
}

// ---------------------------------------------------------------- Etapa 4: compromisos

/** direction: 1 = emitido (sale de tu cuenta corriente), 2 = recibido (lo depositas). */
export interface ChequeDraftItem {
  include: boolean;
  direction: 1 | 2;
  number: string;
  counterpartName: string;
  drawerBankName?: string | null;
  amount: number;
  issueDate: string;
  cashDate: string;
  description?: string | null;
  possibleDuplicate: boolean;
  /** Etapa 6b: ya se cobró o depositó; al confirmar mueve el saldo en cashedDate. */
  cashed?: boolean;
  /** Fecha real del cobro o depósito (por defecto cashDate). */
  cashedDate?: string | null;
}

export interface ChequesDraftPayload {
  accountId: number;
  accountName: string;
  items: ChequeDraftItem[];
  sourceFileName?: string | null;
}

/** frequency: 1 = semanal, 2 = mensual, 3 = anual. */
export interface SubscriptionDraftPayload {
  accountId: number;
  accountName: string;
  cardId?: number | null;
  cardName?: string | null;
  name: string;
  amount: number;
  frequency: number;
  interval: number;
  executionDay: number;
  firstBillingDate: string;
  categoryId?: number | null;
  categoryName?: string | null;
  /** Si se detectó en el historial: por qué (ej: "Se repite cada mes · se cobra desde agosto"). */
  detectedReason?: string | null;
  /** v2 (etapa 6): 1 = suscripción, 2 = cuenta básica, 3 = arriendo, 4 = otro. */
  kind?: number;
}

/** Compra en cuotas que ya se venía pagando. */
export interface InstallmentPlanDraftPayload {
  accountId: number;
  accountName: string;
  cardId?: number | null;
  cardName?: string | null;
  description: string;
  monthlyAmount: number;
  currentInstallment: number;
  totalInstallments: number;
  nextInstallmentDate?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  impactAccountBalance: boolean;
}

/** loanType: 1 = consumo, 2 = hipotecario, 3 = automotriz, 4 = otro. */
export interface LoanDraftPayload {
  name: string;
  bankId?: number | null;
  bankName?: string | null;
  loanType: number;
  originalAmount: number;
  outstandingBalance?: number | null;
  monthlyPayment: number;
  totalInstallments: number;
  paidInstallments: number;
  paymentDay: number;
  interestRate?: number | null;
  startDate?: string | null;
  payFromAccountId?: number | null;
  payFromAccountName?: string | null;
}

export interface LoanPaymentDraftPayload {
  loanId: number;
  loanName: string;
  sourceAccountId: number;
  sourceAccountName: string;
  amount: number;
  date: string;
  installmentNumber?: number | null;
  totalInstallments?: number | null;
}

// ---------------------------------------------------------------- Etapa 5: corregir y eliminar

/** Corrección de un movimiento: original* es cómo está hoy; los demás campos en null no cambian. */
export interface TransactionEditDraftPayload {
  transactionId: number;
  transactionTypeLabel: string;
  originalDescription: string;
  originalAmount: number;
  originalDate: string;
  originalAccountName: string;
  originalCategoryName?: string | null;
  description?: string | null;
  amount?: number | null;
  date?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  accountId?: number | null;
  accountName?: string | null;
  cardId?: number | null;
  cardName?: string | null;
}

export interface TransactionDeleteDraftPayload {
  transactionId: number;
  transactionTypeLabel: string;
  description: string;
  amount: number;
  date: string;
  accountName: string;
  installmentCount?: number | null;
  note?: string | null;
}

/**
 * Etapa 6b: cambio de estado de un cheque ya registrado.
 * newStatus: 1 = volver a pendiente, 2 = cobrado/depositado, 3 = anulado, 4 = protestado.
 * Si el cheque ya está en newStatus, solo se corrige la fecha.
 */
export interface ChequeStatusDraftPayload {
  chequeId: number;
  direction: 1 | 2;
  number: string;
  counterpartName: string;
  amount: number;
  accountName: string;
  currentStatus: number;
  currentStatusDate?: string | null;
  newStatus: number;
  statusDate?: string | null;
}

// ---------------------------------------------------------------- Ingresos por recibir

/** Desde esa fecha el ingreso fijo pasa a ser amount (ej: el sueldo sube en enero). */
export interface RecurringIncomeAmountStep {
  /** 'YYYY-MM-DD' */
  effectiveFrom: string;
  amount: number;
}

/**
 * Ingreso fijo nuevo. frequency (IncomeFrequency): 1 semanal, 2 quincenal, 3 mensual.
 * amount es el monto del PRIMER pago; los siguientes cambios van en amountChanges.
 */
export interface RecurringIncomeDraftPayload {
  accountId: number;
  accountName: string;
  amount: number;
  description: string;
  categoryId?: number | null;
  categoryName?: string | null;
  frequency: number;
  /** Día del mes (1-31), solo mensual. */
  executionDay?: number | null;
  firstPaymentDate: string;
  amountChanges: RecurringIncomeAmountStep[];
}

/** Ingreso de una sola vez que llegará en expectedDate (queda "por recibir"). */
export interface ExpectedIncomeDraftPayload {
  accountId: number;
  accountName: string;
  amount: number;
  description: string;
  categoryId?: number | null;
  categoryName?: string | null;
  expectedDate: string;
}

/**
 * Cambio en un ingreso fijo ya configurado. action: 1 = modificar, 2 = pausar, 3 = reactivar.
 * current* es cómo estaba al preparar el borrador; los new* en null no cambian.
 */
export interface RecurringIncomeChangeDraftPayload {
  recurringIncomeId: number;
  description: string;
  accountName: string;
  isOneTime: boolean;
  currentAmount: number;
  currentExecutionDay?: number | null;
  currentNextPaymentDate?: string | null;
  action: number;
  newAmount?: number | null;
  /** Desde cuándo rige newAmount; null = desde el próximo pago. */
  amountEffectiveFrom?: string | null;
  newExecutionDay?: number | null;
  newDescription?: string | null;
  /** Solo ingresos de una sola vez. */
  newDate?: string | null;
}

// ---------------------------------------------------------------- Eliminar por NekoAI

/** Qué se elimina en un borrador 'entityDelete' (cada uno usa el mismo DELETE que el botón de la app). */
export type DeleteTarget =
  | 'account'
  | 'card'
  | 'statement'
  | 'subscription'
  | 'installmentPlan'
  | 'loan'
  | 'recurringIncome'
  | 'cheque';

/**
 * Eliminar una cuenta, tarjeta, estado de cuenta, egreso fijo, compra en cuotas, crédito, ingreso fijo o cheque.
 * name, detail y note son cómo estaba al preparar el borrador (solo para mostrar).
 */
export interface EntityDeleteDraftPayload {
  target: DeleteTarget;
  targetLabel: string;
  entityId: number;
  name: string;
  detail?: string | null;
  amount?: number | null;
  /** true = tiene historial y se archiva en vez de borrarse (cuentas, tarjetas, créditos con pagos). */
  willArchive?: boolean;
  /** Qué pasa al eliminarlo. */
  note?: string | null;
}

interface DraftBase {
  id: number;
  typeLabel: string;
  status: AiDraftStatus;
  source: 'chat' | 'voice' | 'document';
  summary: string;
  result?: { message?: string; transactionId?: number; accountId?: number } | null;
  errorMessage?: string | null;
  conversationId?: number | null;
  messageId?: number | null;
  /** Documento del que salió (etapa 3): permite elegir otra cuenta sin volver a leerlo. */
  documentId?: number | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export type AiDraft =
  | (DraftBase & { type: 'expense'; payload: ExpenseDraftPayload })
  | (DraftBase & { type: 'income'; payload: IncomeDraftPayload })
  | (DraftBase & { type: 'cardPayment'; payload: CardPaymentDraftPayload })
  | (DraftBase & { type: 'transfer'; payload: TransferDraftPayload })
  | (DraftBase & { type: 'account'; payload: AccountDraftPayload })
  | (DraftBase & { type: 'statement'; payload: StatementDraftPayload })
  | (DraftBase & { type: 'movementBatch'; payload: MovementBatchDraftPayload })
  | (DraftBase & { type: 'cheques'; payload: ChequesDraftPayload })
  | (DraftBase & { type: 'subscription'; payload: SubscriptionDraftPayload })
  | (DraftBase & { type: 'installmentPlan'; payload: InstallmentPlanDraftPayload })
  | (DraftBase & { type: 'loan'; payload: LoanDraftPayload })
  | (DraftBase & { type: 'loanPayment'; payload: LoanPaymentDraftPayload })
  | (DraftBase & { type: 'transactionEdit'; payload: TransactionEditDraftPayload })
  | (DraftBase & { type: 'transactionDelete'; payload: TransactionDeleteDraftPayload })
  | (DraftBase & { type: 'chequeStatus'; payload: ChequeStatusDraftPayload })
  | (DraftBase & { type: 'recurringIncome'; payload: RecurringIncomeDraftPayload })
  | (DraftBase & { type: 'expectedIncome'; payload: ExpectedIncomeDraftPayload })
  | (DraftBase & { type: 'recurringIncomeChange'; payload: RecurringIncomeChangeDraftPayload })
  | (DraftBase & { type: 'entityDelete'; payload: EntityDeleteDraftPayload })
  | (DraftBase & { type: 'balanceSnapshot'; payload: BalanceSnapshotDraftPayload })
  | (DraftBase & { type: 'commitmentPaid'; payload: CommitmentPaidDraftPayload })
  | (DraftBase & { type: 'transferInfo'; payload: TransferInfoDraftPayload });

/** v2: foto del saldo o cupo leída de una captura de la app del banco. */
export interface BalanceSnapshotDraftPayload {
  accountId: number;
  accountName: string;
  accountKind: 'credit' | 'money' | 'savings';
  currentBalance: number;
  balance: number;
  creditLimit?: number | null;
  amountDue?: number | null;
  minimumDue?: number | null;
  dueDate?: string | null;
  effectiveDate: string;
  sourceFileName?: string | null;
  /** v2 (etapa 6): el usuario se lo dijo a NekoAI (no viene de una captura). */
  fromChat?: boolean;
}

/** Datos de transferencia que el usuario le dio a NekoAI (al confirmar se guardan en su cuenta). */
export interface TransferInfoDraftPayload {
  accountId: number;
  accountName: string;
  holderName: string;
  holderRut: string;
  bankName?: string | null;
  accountKind: TransferAccountKind;
  accountNumber: string;
  email?: string | null;
  isDefault: boolean;
  /** La cuenta ya tenía datos: se reemplazan al confirmar. */
  replacesExisting?: boolean;
}

/** v2 (etapa 6): "Ya lo pagué" por chat o voz (lo mismo que el botón de Compromisos). */
export interface CommitmentPaidDraftPayload {
  source: 'subscription' | 'loan' | 'cheque';
  commitmentId: number;
  name: string;
  kindLabel: string;
  amount: number;
  paidOn: string;
  dueDate?: string | null;
  sourceAccountId?: number | null;
  sourceAccountName?: string | null;
  isCardCharged: boolean;
}

/**
 * Corregir o eliminar un movimiento, eliminar otra cosa (cuenta, tarjeta, estado de cuenta...), cambiar el estado de
 * un cheque o cambiar un ingreso fijo: se confirman tal cual (para otro cambio, se le pide a NekoAI o se edita en la app).
 */
export const isChangeDraft = (
  draft: AiDraft,
): draft is Extract<
  AiDraft,
  {
    type:
      | 'transactionEdit'
      | 'transactionDelete'
      | 'entityDelete'
      | 'chequeStatus'
      | 'recurringIncomeChange'
      | 'balanceSnapshot'
      | 'commitmentPaid';
  }
> =>
  draft.type === 'balanceSnapshot' ||
  draft.type === 'commitmentPaid' ||
  draft.type === 'transactionEdit' ||
  draft.type === 'transactionDelete' ||
  draft.type === 'entityDelete' ||
  draft.type === 'chequeStatus' ||
  draft.type === 'recurringIncomeChange';

/** Borradores que eliminan algo (movimientos u otras cosas): se confirman con "Confirmar y eliminar". */
export const isDeleteDraft = (draft: AiDraft): boolean =>
  draft.type === 'transactionDelete' || draft.type === 'entityDelete';

/** Etiqueta del tipo para mostrar: en las eliminaciones dice qué se elimina ("Eliminar cuenta"). */
export const draftTypeLabel = (draft: AiDraft): string =>
  draft.type === 'entityDelete' && draft.payload.targetLabel
    ? `Eliminar ${draft.payload.targetLabel.toLowerCase()}`
    : draft.typeLabel;

/** Ingreso fijo nuevo o ingreso por recibir: se editan con IncomeDraftEditor. */
export type IncomePlanDraft = Extract<AiDraft, { type: 'recurringIncome' | 'expectedIncome' }>;
export const isIncomePlanDraft = (draft: AiDraft): draft is IncomePlanDraft =>
  draft.type === 'recurringIncome' || draft.type === 'expectedIncome';

/** IncomeFrequency → "semanal", "quincenal", "mensual", "una vez" (igual que el resumen del servidor). */
export function incomeFrequencyText(frequency: number): string {
  switch (frequency) {
    case 0:
      return 'diario';
    case 1:
      return 'semanal';
    case 2:
      return 'quincenal';
    case 3:
      return 'mensual';
    case 5:
      return 'una vez';
    default:
      return 'periódico';
  }
}

/** Qué cambia en un ingreso fijo, ej: "$1.500.000 → $1.700.000 desde 1 ene 2027 · día 30 → 29" o "pausar". */
export function recurringIncomeChangeText(p: RecurringIncomeChangeDraftPayload, formatMoney: (n: number) => string): string {
  const fmt = (iso?: string | null) =>
    iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  if (p.action === 2) return p.isOneTime ? 'Cancelar (ya no se espera)' : 'Pausar (deja de proyectarse)';
  if (p.action === 3) return 'Reactivar';
  const parts: string[] = [];
  if (p.newAmount != null)
    parts.push(
      `${formatMoney(p.currentAmount)} → ${formatMoney(p.newAmount)} ${p.amountEffectiveFrom ? `desde el ${fmt(p.amountEffectiveFrom)}` : 'desde el próximo pago'}`,
    );
  if (p.newExecutionDay != null)
    parts.push(`día ${p.currentExecutionDay != null ? `${p.currentExecutionDay} → ` : ''}${p.newExecutionDay}`);
  if (p.newDate) parts.push(`fecha ${p.currentNextPaymentDate ? `${fmt(p.currentNextPaymentDate)} → ` : ''}${fmt(p.newDate)}`);
  if (p.newDescription) parts.push(`nombre «${p.newDescription}»`);
  return parts.length > 0 ? parts.join(' · ') : 'Sin cambios';
}

/** Texto del cambio de un cheque, ej: "cobrado el 30 may 2026" o "fecha 29 nov → 30 may 2026". */
export function chequeStatusChangeText(p: ChequeStatusDraftPayload): string {
  const fmt = (iso?: string | null) =>
    iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const received = p.direction === 2;
  if (p.newStatus === p.currentStatus && p.newStatus !== 1)
    return `fecha ${p.currentStatusDate ? `${fmt(p.currentStatusDate)} → ` : ''}${fmt(p.statusDate)}`;
  const on = p.statusDate ? ` el ${fmt(p.statusDate)}` : '';
  switch (p.newStatus) {
    case 1:
      return received ? 'deshacer el depósito (vuelve a pendiente)' : 'deshacer el cobro (vuelve a pendiente)';
    case 2:
      return (received ? 'depositado' : 'cobrado') + on;
    case 3:
      return `anulado${on}`;
    default:
      return `protestado${on}`;
  }
}

/** Borradores de la etapa 4 que se editan con CommitmentDraftEditor. */
export type CommitmentDraft = Extract<AiDraft, { type: 'subscription' | 'installmentPlan' | 'loan' | 'loanPayment' }>;
export const isCommitmentDraft = (draft: AiDraft): draft is CommitmentDraft =>
  draft.type === 'subscription' || draft.type === 'installmentPlan' || draft.type === 'loan' || draft.type === 'loanPayment';

/** Los de la etapa 2 (gasto, ingreso, pago, transferencia, cuenta): DraftEditorModal. */
export type BasicDraft = Extract<AiDraft, { type: 'expense' | 'income' | 'cardPayment' | 'transfer' | 'account' }>;

/** Borradores que salen de un documento y se editan con su propio editor. */
export const isDocumentDraft = (
  draft: AiDraft,
): draft is Extract<AiDraft, { type: 'statement' | 'movementBatch' }> =>
  draft.type === 'statement' || draft.type === 'movementBatch';

export type AnyDraftPayload = AiDraft['payload'];

/** Se emite al confirmar o descartar: el aviso del menú y el dashboard se actualizan solos. */
export const DRAFTS_CHANGED_EVENT = 'econeko:drafts-changed';
export const notifyDraftsChanged = () => emitAppEvent(DRAFTS_CHANGED_EVENT);
/** Escucha los cambios de borradores. Devuelve la función para dejar de escuchar. */
export const onDraftsChanged = (listener: () => void) => onAppEvent(DRAFTS_CHANGED_EVENT, listener);

export const FREQUENCY_LABELS: Record<number, string> = { 1: 'Semanal', 2: 'Mensual', 3: 'Anual', 4: 'Una sola vez' };

/** v2 (etapa 6): tipo de compromiso (CommitmentKind). */
export const COMMITMENT_KIND_LABELS: Record<number, string> = {
  1: 'Suscripción',
  2: 'Cuenta básica',
  3: 'Arriendo',
  4: 'Otro',
};

export const LOAN_TYPE_LABELS: Record<number, string> = {
  1: 'Consumo',
  2: 'Hipotecario',
  3: 'Automotriz',
  4: 'Otro',
};

/** "mensual", "cada 3 meses", "anual"... (igual que el resumen del servidor) */
export function frequencyText(frequency: number, interval: number): string {
  if (frequency === 4) return 'una sola vez';
  if (frequency === 1) return interval === 1 ? 'semanal' : `cada ${interval} semanas`;
  if (frequency === 3) return interval === 1 ? 'anual' : `cada ${interval} años`;
  if (interval === 1) return 'mensual';
  if (interval === 3) return 'trimestral';
  if (interval === 6) return 'semestral';
  return `cada ${interval} meses`;
}

export const BATCH_KIND_LABELS: Record<BatchItemKind, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  refund: 'Devolución',
  cardPayment: 'Pago de tarjeta',
  ownTransfer: 'Entre tus cuentas',
  confirmIncome: 'Ingreso esperado',
};

export const getDrafts = async (status: 'pending' | 'all' = 'pending'): Promise<AiDraft[]> =>
  (await request<AiDraft[]>(`/AiDrafts?status=${status}`, { auth: true })) ?? [];

export const getPendingDraftsCount = async (): Promise<number> =>
  (await request<number>('/AiDrafts/pending-count', { auth: true })) ?? 0;

export async function confirmDraft(id: number, payload?: AnyDraftPayload): Promise<AiDraft> {
  const updated = await request<AiDraft>(`/AiDrafts/${id}/confirm`, {
    method: 'POST',
    body: payload ? { payload } : {},
    auth: true,
  });
  notifyDraftsChanged();
  notifyNekoOk();
  return updated;
}

export async function rejectDraft(id: number): Promise<AiDraft> {
  const updated = await request<AiDraft>(`/AiDrafts/${id}/reject`, { method: 'POST', auth: true });
  notifyDraftsChanged();
  return updated;
}

export const ACCOUNT_TYPE_LABELS: Record<number, string> = {
  1: 'Cuenta corriente / vista',
  2: 'Prepago',
  3: 'Efectivo',
  4: 'Tarjeta de crédito',
  5: 'Línea de crédito',
};

export const CARD_BRAND_LABELS: Record<number, string> = {
  0: 'Sin especificar',
  1: 'Visa',
  2: 'Mastercard',
  3: 'Amex',
};
