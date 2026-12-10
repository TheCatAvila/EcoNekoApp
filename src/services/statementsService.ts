import * as DocumentPicker from 'expo-document-picker';
import { appendFile, request, requestForm, type PickedFile } from '../lib/apiClient';
import type { DetectedSubscription } from './subscriptionDetectionService';

/*
 * Estados de cuenta (EcoNekoApi):
 *   POST /Statements/analyze            (multipart: accountId, file) → borrador, no guarda nada
 *   POST /Statements/confirm            → guarda el borrador revisado
 *   GET  /Statements/me?accountId={id}  → historial de estados de cuenta de la cuenta   [NUEVO]
 *   GET  /Statements/{id}               → detalle con movimientos (para editar)          [NUEVO]
 *   PUT  /Statements/{id}               → reemplaza datos y movimientos del estado        [NUEVO]
 *   DELETE /Statements/{id}             → borra el estado, sus movimientos y revierte el cupo
 * Todas las respuestas vienen envueltas en ApiResponse (request() devuelve `data`).
 */

export interface StatementTransaction {
  /** Id del movimiento ya guardado; null/undefined = movimiento nuevo. */
  id?: number | null;
  date: string;
  description: string;
  amount: number;
  categoryId?: number | null;
  categoryName?: string | null;
  /** Quién eligió la categoría en el análisis: modelo propio, Gemini o "Otros Gastos" por defecto. */
  categorySource?: 'MlModel' | 'Gemini' | 'Fallback' | null;
  /** Confianza del modelo (0-1) cuando categorySource = 'MlModel'. */
  categoryConfidence?: number | null;
  installmentCurrent?: number | null;
  installmentTotal?: number | null;
}

/** Forma común del formulario: sirve para el borrador nuevo y para editar uno guardado. */
export interface StatementDraft {
  accountId: number;
  cardId?: number | null;
  detectedMonth: number;
  detectedYear: number;
  emissionDate: string;
  dueDate: string;
  officialTotalBilled: number;
  transactionsSum: number;
  discrepancyAmount: number;
  requiresManualReview: boolean;
  message: string;
  transactions: StatementTransaction[];
  /** Solo al analizar: cobros que parecen suscripciones; las marcadas se crean como egreso fijo al confirmar. */
  detectedSubscriptions?: DetectedSubscription[];
  /** v2: pago mínimo, cupo total y cuotas de los próximos meses (van a la foto de la tarjeta). */
  minimumDue?: number | null;
  creditLimit?: number | null;
  futureInstallments?: { year: number; month: number; amount: number }[] | null;
}

/** Resumen de un estado de cuenta guardado (respuesta de confirm/PUT y cada ítem del historial). */
export interface StatementSummary {
  id: number;
  accountId: number;
  cardId?: number | null;
  detectedMonth: number;
  detectedYear: number;
  emissionDate?: string | null;
  dueDate?: string | null;
  totalBilled: number;
  transactionsSum?: number | null;
  transactionCount: number;
  requiresManualReview: boolean;
  message?: string | null;
  /** Opcional: si el backend sabe si ya se pagó (por transferencia a la tarjeta). */
  isPaid?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

/** Detalle para editar: los mismos campos del borrador + id. */
export interface StatementDetail extends StatementDraft {
  id: number;
}

const toPayload = (draft: StatementDraft) => {
  const transactions = draft.transactions.map((t) => ({
    ...t,
    id: t.id ?? null,
    date: String(t.date).slice(0, 10),
    description: t.description.trim(),
    amount: Number(t.amount),
  }));

  return {
    accountId: draft.accountId,
    cardId: draft.cardId ?? null,
    detectedMonth: Number(draft.detectedMonth),
    detectedYear: Number(draft.detectedYear),
    emissionDate: String(draft.emissionDate).slice(0, 10),
    dueDate: String(draft.dueDate).slice(0, 10),
    officialTotalBilled: Number(draft.officialTotalBilled),
    transactionsSum: transactions.reduce((sum, t) => sum + t.amount, 0),
    requiresManualReview: draft.requiresManualReview,
    message: draft.message,
    transactions,
    detectedSubscriptions: (draft.detectedSubscriptions ?? []).map((s) => ({
      ...s,
      name: s.name.trim(),
      amount: Number(s.amount),
    })),
    minimumDue: draft.minimumDue != null ? Number(draft.minimumDue) : null,
    creditLimit: draft.creditLimit != null ? Number(draft.creditLimit) : null,
    futureInstallments: draft.futureInstallments
      ? draft.futureInstallments.map((f) => ({ ...f, amount: Number(f.amount) })).filter((f) => f.amount > 0)
      : null,
  };
};

/**
 * Abre el selector de archivos del teléfono (solo PDF: el backend lo lee con Gemini).
 * Devuelve null si el usuario cancela.
 */
export async function pickStatementFile(): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf', size: asset.size };
}

/** Paso 1: el backend analiza el archivo y devuelve un borrador (no guarda nada). */
export async function analyzeStatement(accountId: number, file: PickedFile): Promise<StatementDraft> {
  if (file.mimeType && file.mimeType !== 'application/pdf') {
    throw new Error('Por ahora solo se aceptan estados de cuenta en PDF.');
  }
  const formData = new FormData();
  formData.append('accountId', accountId.toString());
  appendFile(formData, 'file', { ...file, mimeType: file.mimeType ?? 'application/pdf' });
  const draft = await requestForm<StatementDraft>('/Statements/analyze', formData);
  return { ...draft, transactions: draft.transactions ?? [], detectedSubscriptions: draft.detectedSubscriptions ?? [] };
}

export const confirmStatement = (draft: StatementDraft) =>
  request<StatementSummary>('/Statements/confirm', {
    method: 'POST',
    body: toPayload(draft),
    auth: true,
  });

/** Historial de la cuenta, del más reciente al más antiguo. */
export async function getAccountStatements(accountId: number): Promise<StatementSummary[]> {
  const list = await request<StatementSummary[]>(`/Statements/me?accountId=${accountId}`, {
    auth: true,
  });
  return [...(list ?? [])].sort(
    (a, b) => b.detectedYear - a.detectedYear || b.detectedMonth - a.detectedMonth
  );
}

export async function getStatementDetail(id: number): Promise<StatementDetail> {
  const detail = await request<StatementDetail>(`/Statements/${id}`, { auth: true });
  return { ...detail, message: detail.message ?? '', transactions: detail.transactions ?? [] };
}

export const updateStatement = (id: number, draft: StatementDraft) =>
  request<StatementSummary>(`/Statements/${id}`, {
    method: 'PUT',
    body: toPayload(draft),
    auth: true,
  });

/** Respuesta de DELETE /Statements/{id}. */
export interface DeleteStatementResult {
  accountId: number;
  /** Movimientos borrados (incluye las cuotas por venir de sus compras en cuotas). */
  deletedTransactions: number;
  /** Pagos y compras que ya existían: se conservan, solo se desvinculan. */
  keptTransactions: number;
  /** Cuánto bajó el cupo utilizado. */
  balanceReverted: number;
  /** true si el ajuste del cupo es estimado (estados de cuenta subidos antes de esta versión). */
  isEstimated: boolean;
  message: string;
}

export const deleteStatement = (id: number) =>
  request<DeleteStatementResult>(`/Statements/${id}`, { method: 'DELETE', auth: true });

const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** "Octubre 2026" */
export const statementPeriodLabel = (month: number, year: number) =>
  `${MONTHS[(Number(month) || 1) - 1] ?? month} ${year}`;
