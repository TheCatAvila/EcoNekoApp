import { request } from '../lib/apiClient';
import { notifyDraftsChanged, type AiDraft } from './aiDraftsService';

/*
 * Cuadrador (EcoNekoApi):
 *   POST /Reconciliation              → cuadra todas las cuentas activas
 *   POST /Reconciliation/{accountId}  → cuadra una (para un crédito, el id de su cuenta = loan.id)
 * La API calcula lo esperado (estados de cuenta, punto de partida y movimientos), NekoAI lo explica y los arreglos
 * vuelven como borradores para confirmar. Gasta créditos de IA como un mensaje; sin créditos, explicación básica.
 */

export type ReconciliationStatus = 'ok' | 'minor' | 'mismatch' | 'no_baseline';

export interface ReconciliationFinding {
  kind: string;
  title: string;
  detail: string;
  amount?: number | null;
}

export interface AccountReconciliation {
  accountId: number;
  accountName: string;
  kind: 'credit' | 'liquid' | 'loan';
  kindLabel: string;
  /** "Cupo utilizado", "Saldo" o "Deuda". */
  balanceLabel: string;
  status: ReconciliationStatus;
  currentBalance: number;
  expectedBalance?: number | null;
  difference?: number | null;
  /** Cómo se calculó lo esperado. */
  basis: string;
  findings: ReconciliationFinding[];
  explanation?: string | null;
}

export interface ReconciliationResult {
  summary: string;
  aiExplained: boolean;
  accounts: AccountReconciliation[];
  drafts: AiDraft[];
  checkedAt: string;
}

export async function reconcile(accountId?: number): Promise<ReconciliationResult> {
  const result = await request<ReconciliationResult>(accountId ? `/Reconciliation/${accountId}` : '/Reconciliation', {
    method: 'POST',
    auth: true,
  });
  if (result.drafts?.length) notifyDraftsChanged();
  return { ...result, accounts: result.accounts ?? [], drafts: result.drafts ?? [] };
}
