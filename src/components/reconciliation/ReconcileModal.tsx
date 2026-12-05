import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, CircleDashed, Info, Scale, Sparkles } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { ErrorNote } from '../ui/form';
import { colors } from '../ui/theme';
import DraftCard from '../ai/DraftCard';
import ConfirmAllDrafts from '../ai/ConfirmAllDrafts';
import { formatCLP } from '../../lib/currency';
import { getErrorMessage } from '../../lib/apiClient';
import type { AiDraft, BalanceAdjustmentDraftPayload, TransactionDeleteDraftPayload } from '../../services/aiDraftsService';
import {
  reconcile,
  type AccountReconciliation,
  type ReconciliationResult,
  type ReconciliationStatus,
} from '../../services/reconciliationService';

interface Props {
  open: boolean;
  /** Sin cuenta: cuadra todas. */
  accountId?: number;
  accountName?: string;
  /** changed = se confirmó algún arreglo (para recargar saldos y cupos). */
  onClose: (changed: boolean) => void;
}

type IconComponent = (props: { size?: number; color?: string }) => any;

const STATUS: Record<ReconciliationStatus, { label: string; box: string; text: string; color: string; Icon: IconComponent }> = {
  ok: { label: 'Cuadra', box: 'bg-green-100', text: 'text-green-700', color: colors.green700, Icon: CheckCircle2 },
  minor: { label: 'Diferencia menor', box: 'bg-amber-100', text: 'text-amber-800', color: colors.amber800, Icon: Info },
  mismatch: { label: 'Descuadrada', box: 'bg-red-100', text: 'text-red-700', color: colors.red700, Icon: AlertTriangle },
  no_baseline: { label: 'Sin punto de partida', box: 'bg-neutral-100', text: 'text-neutral-600', color: colors.neutral600, Icon: CircleDashed },
};

/** Hallazgos que son contexto, no causas: se muestran más tenues. */
const CONTEXT_KINDS = new Set(['baseline', 'recent_payments']);

const signed = (amount: number) => (amount > 0 ? `+${formatCLP(amount)}` : amount < 0 ? `-${formatCLP(-amount)}` : formatCLP(0));

/** Borradores de una cuenta: ajustes de esa cuenta y duplicados cuya cuenta coincide por nombre. */
function draftsFor(account: AccountReconciliation, drafts: AiDraft[]): AiDraft[] {
  return drafts.filter((d) => {
    if (d.type === 'balanceAdjustment') return (d.payload as BalanceAdjustmentDraftPayload).accountId === account.accountId;
    if (d.type === 'transactionDelete') return (d.payload as TransactionDeleteDraftPayload).accountName === account.accountName;
    return false;
  });
}

function Stat({ label, value, valueClass = 'text-neutral-800' }: { label: string; value: string; valueClass?: string }) {
  return (
    <View className="flex-1 rounded-xl bg-neutral-50 px-3 py-2">
      <Text numberOfLines={2} className="text-[11px] text-neutral-400">
        {label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit className={`text-xs font-bold ${valueClass}`}>
        {value}
      </Text>
    </View>
  );
}

function AccountSection({
  account,
  drafts,
  onDraftChange,
}: {
  account: AccountReconciliation;
  drafts: AiDraft[];
  onDraftChange: (d: AiDraft) => void;
}) {
  const [showDetail, setShowDetail] = useState(false);
  const status = STATUS[account.status] ?? STATUS.ok;
  const Chevron = showDetail ? ChevronUp : ChevronDown;
  const diffOk = account.difference == null || Math.abs(account.difference) <= 1000;

  return (
    <View className="gap-3 rounded-2xl border border-neutral-100 p-4">
      <View className="flex-row flex-wrap items-start justify-between gap-2">
        <View className="flex-1">
          <Text numberOfLines={1} className="font-bold text-neutral-900">
            {account.accountName}
          </Text>
          <Text className="text-xs text-neutral-500">{account.kindLabel}</Text>
        </View>
        <View className={`flex-row items-center gap-1 rounded-lg px-2.5 py-1 ${status.box}`}>
          <status.Icon size={14} color={status.color} />
          <Text className={`text-[11px] font-bold ${status.text}`}>{status.label}</Text>
        </View>
      </View>

      <View className="flex-row gap-2">
        <Stat label={`${account.balanceLabel} en EcoNeko`} value={formatCLP(account.currentBalance)} />
        <Stat label="Esperado" value={account.expectedBalance != null ? formatCLP(account.expectedBalance) : '—'} />
        <Stat
          label="Diferencia"
          value={account.difference != null ? signed(account.difference) : '—'}
          valueClass={diffOk ? 'text-green-700' : 'text-red-600'}
        />
      </View>

      {!!account.explanation && <Text className="text-sm leading-relaxed text-neutral-700">{account.explanation}</Text>}

      {account.findings.length > 0 && account.status !== 'ok' && (
        <View>
          <Pressable onPress={() => setShowDetail((v) => !v)} hitSlop={6} className="flex-row items-center gap-1 self-start">
            <Text className="text-xs font-bold text-neutral-500">Ver el detalle ({account.findings.length})</Text>
            <Chevron size={14} color={colors.neutral500} />
          </Pressable>
          {showDetail && (
            <View className="mt-2 gap-1.5">
              {account.findings.map((f, i) => (
                <View
                  key={`${f.kind}-${i}`}
                  className={`rounded-xl border border-neutral-100 px-3 py-2 ${CONTEXT_KINDS.has(f.kind) ? 'bg-white' : 'bg-neutral-50'}`}
                >
                  <Text className={`text-xs ${CONTEXT_KINDS.has(f.kind) ? 'text-neutral-500' : 'text-neutral-700'}`}>
                    <Text className="font-bold">{f.title}</Text>
                    {f.amount != null && <Text className="font-semibold"> · {signed(f.amount)}</Text>}
                  </Text>
                  <Text className={`mt-0.5 text-xs ${CONTEXT_KINDS.has(f.kind) ? 'text-neutral-500' : 'text-neutral-700'}`}>{f.detail}</Text>
                </View>
              ))}
              <Text className="mt-1 text-[11px] text-neutral-400">{account.basis}</Text>
            </View>
          )}
        </View>
      )}

      {drafts.map((draft) => (
        <DraftCard key={draft.id} draft={draft} onChange={onDraftChange} />
      ))}
    </View>
  );
}

/**
 * "Cuadrar con NekoAI": compara el cupo utilizado, saldo o deuda de cada cuenta con lo que dicen sus estados de cuenta,
 * punto de partida y movimientos. NekoAI explica cada diferencia y deja borradores para arreglarla.
 */
export default function ReconcileModal({ open, accountId, accountName, onClose }: Props) {
  const [result, setResult] = useState<ReconciliationResult | null>(null);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(false);

  useEffect(() => {
    if (!open) {
      requested.current = false;
      return;
    }
    if (requested.current) return;
    requested.current = true;

    setLoading(true);
    setError(null);
    setResult(null);
    setDrafts([]);
    reconcile(accountId)
      .then((r) => {
        setResult(r);
        setDrafts(r.drafts);
      })
      .catch((err) => setError(getErrorMessage(err, 'No pudimos cuadrar tus cuentas. Inténtalo nuevamente.')))
      .finally(() => setLoading(false));
  }, [open, accountId]);

  const handleChange = (updated: AiDraft) => setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  const close = () => onClose(drafts.some((d) => d.status === 'confirmed'));

  // Cuentas con algo que revisar primero
  const order: ReconciliationStatus[] = ['mismatch', 'minor', 'no_baseline', 'ok'];
  const accounts = [...(result?.accounts ?? [])].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const assigned = new Set(accounts.flatMap((a) => draftsFor(a, drafts).map((d) => d.id)));
  const otherDrafts = drafts.filter((d) => !assigned.has(d.id));

  return (
    <ModalSheet open={open} onClose={close}>
      <View className="mb-1 flex-row items-center gap-2.5 pr-8">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-indigo-100">
          <Scale size={16} color={colors.indigo700} />
        </View>
        <Text className="flex-1 text-xl font-bold text-neutral-900">{accountName ? `Cuadrar ${accountName}` : 'Cuadrar mis cuentas'}</Text>
      </View>
      <Text className="mb-5 text-sm text-neutral-500">
        Comparamos lo que tiene EcoNeko con lo que dicen tus estados de cuenta, tu punto de partida y tus movimientos. Nada
        cambia hasta que confirmes un arreglo.
      </Text>

      {loading ? (
        <View className="items-center gap-3 py-12">
          <ActivityIndicator color={colors.neutral400} />
          <Text className="text-sm text-neutral-500">NekoAI está cuadrando tus cuentas…</Text>
        </View>
      ) : error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : result ? (
        <View className="gap-4">
          <View className="flex-row items-start gap-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
            <Sparkles size={16} color={colors.indigo700} style={{ marginTop: 1 }} />
            <Text className="flex-1 text-sm text-neutral-800">{result.summary}</Text>
          </View>

          <ConfirmAllDrafts drafts={drafts} onUpdated={handleChange} />

          {accounts.map((account) => (
            <AccountSection key={account.accountId} account={account} drafts={draftsFor(account, drafts)} onDraftChange={handleChange} />
          ))}

          {otherDrafts.map((draft) => (
            <DraftCard key={draft.id} draft={draft} onChange={handleChange} />
          ))}

          {!result.aiExplained && (
            <Text className="text-center text-[11px] text-neutral-400">
              NekoAI no estuvo disponible: esta es la explicación básica con los mismos cálculos.
            </Text>
          )}
        </View>
      ) : null}

      <Pressable onPress={close} className="mt-5 items-center rounded-xl bg-neutral-100 py-3 active:bg-neutral-200">
        <Text className="text-sm font-bold text-neutral-600">Cerrar</Text>
      </Pressable>
    </ModalSheet>
  );
}
