import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { AlertTriangle, CheckCheck, CheckCircle2, X, XCircle } from 'lucide-react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { confirmDraft, draftTypeLabel, isDeleteDraft, isDocumentDraft, type AiDraft } from '../../services/aiDraftsService';
import { colors } from '../ui/theme';
import { TYPE_STYLES, headline, missingData } from './draftDisplay';

/*
 * "Confirmar todo" (etapa 6a): confirma uno a uno los borradores pendientes de una respuesta
 * (o de la bandeja). Si uno falla, sigue con el resto y el que falló queda pendiente con su error.
 * Se saltan los que necesitan datos y los que crearían otra vez una cuenta nueva que ya crea otro.
 */

interface Skipped {
  draft: AiDraft;
  reason: string;
}

interface Plan {
  toConfirm: AiDraft[];
  skipped: Skipped[];
}

/** Cuenta nueva que crearía el borrador (documento o "crear cuenta"), para no crearla dos veces. */
function newAccountKey(draft: AiDraft): string | null {
  const account =
    draft.type === 'account' ? draft.payload : isDocumentDraft(draft) && !draft.payload.accountId ? draft.payload.newAccount : null;
  if (!account) return null;
  const name = account.name.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${account.accountType}|${name}|${account.cardLastFourDigits ?? ''}`;
}

export function buildConfirmPlan(drafts: AiDraft[]): Plan {
  const toConfirm: AiDraft[] = [];
  const skipped: Skipped[] = [];
  const creating = new Set<string>();

  for (const draft of drafts) {
    if (draft.status !== 'pending') continue;

    const missing = missingData(draft);
    if (missing) {
      skipped.push({ draft, reason: missing });
      continue;
    }

    const key = newAccountKey(draft);
    if (key && creating.has(key)) {
      skipped.push({
        draft,
        reason: 'Crearía otra vez la misma cuenta nueva. Confírmalo después y usa "Cambiar cuenta" para elegir la que se creó.',
      });
      continue;
    }
    if (key) creating.add(key);
    toConfirm.push(draft);
  }

  return { toConfirm, skipped };
}

/** Detalle corto para el aviso: cuántos movimientos trae cada documento. */
function detail(draft: AiDraft): string | null {
  switch (draft.type) {
    case 'statement':
      return `${draft.payload.transactions.length} movimientos`;
    case 'movementBatch': {
      const n = draft.payload.items.filter((i) => i.include).length;
      return `${n} movimiento${n === 1 ? '' : 's'} marcados`;
    }
    case 'cheques': {
      const included = draft.payload.items.filter((i) => i.include);
      const cashed = included.filter((i) => i.cashed).length;
      return `${included.length} cheque${included.length === 1 ? '' : 's'}${cashed > 0 ? ` · ${cashed} ya cobrados` : ''}`;
    }
    default:
      return null;
  }
}

interface ButtonProps {
  drafts: AiDraft[];
  /** Cada borrador actualizado (confirmado, o pendiente con su error). */
  onUpdated: (draft: AiDraft) => void;
  /** Mínimo de pendientes para mostrar el botón (por defecto 2). */
  minPending?: number;
}

/**
 * Barra "N borradores por confirmar · Confirmar todo" + aviso previo.
 * No se muestra con menos de 2 pendientes, pero el aviso sigue abierto hasta que el usuario lo cierre
 * (al confirmar, los pendientes bajan a 0 y el resultado debe seguir a la vista).
 */
export default function ConfirmAllDrafts({ drafts, onUpdated, minPending = 2 }: ButtonProps) {
  const [open, setOpen] = useState(false);
  const pending = drafts.filter((d) => d.status === 'pending');
  const showBar = pending.length >= minPending;
  if (!showBar && !open) return null;

  return (
    <>
      {showBar && (
        <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-100 bg-amber-50 px-3 py-2">
          <Text className="text-xs font-semibold text-amber-900">{pending.length} borradores por confirmar</Text>
          <Pressable
            onPress={() => setOpen(true)}
            disabled={open}
            className="flex-row items-center gap-1.5 rounded-xl bg-neutral-900 px-3.5 py-2 active:bg-neutral-800"
          >
            <CheckCheck size={16} color={colors.white} />
            <Text className="text-xs font-bold text-white">Confirmar todo ({pending.length})</Text>
          </Pressable>
        </View>
      )}
      {open && <ConfirmAllModal drafts={pending} onUpdated={onUpdated} onClose={() => setOpen(false)} />}
    </>
  );
}

type Outcome = { draft: AiDraft; ok: true } | { draft: AiDraft; ok: false; error: string };

function Warning({ children, danger = false }: { children: string; danger?: boolean }) {
  return (
    <View className="flex-row gap-2">
      <AlertTriangle size={14} color={danger ? colors.red600 : colors.amber500} style={{ marginTop: 2 }} />
      <Text className={`flex-1 text-xs ${danger ? 'font-semibold text-red-600' : 'text-neutral-600'}`}>{children}</Text>
    </View>
  );
}

function ConfirmAllModal({
  drafts,
  onUpdated,
  onClose,
}: {
  drafts: AiDraft[];
  onUpdated: (draft: AiDraft) => void;
  onClose: () => void;
}) {
  // El plan se fija al abrir: si algo cambia mientras confirma, no se recalcula a mitad de camino
  const [plan] = useState(() => buildConfirmPlan(drafts));
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[] | null>(null);

  const deletions = plan.toConfirm.filter(isDeleteDraft).length;
  const onlyMovements = plan.toConfirm.every((d) => d.type !== 'entityDelete');
  // Cheques que se registran como cobrados: mueven el saldo en su fecha
  const cashedCheques = plan.toConfirm.flatMap((d) => (d.type === 'cheques' ? d.payload.items.filter((i) => i.include && i.cashed) : []));
  const withNewAccount = plan.toConfirm.filter((d) => newAccountKey(d) !== null).length;

  const run = async () => {
    setRunning(true);
    const results: Outcome[] = [];
    for (let i = 0; i < plan.toConfirm.length; i++) {
      const draft = plan.toConfirm[i];
      setProgress(i + 1);
      try {
        const updated = await confirmDraft(draft.id);
        onUpdated(updated);
        results.push({ draft, ok: true });
      } catch (err) {
        const error = getErrorMessage(err, 'No se pudo confirmar.');
        // Queda pendiente, con el error visible en su tarjeta
        onUpdated({ ...draft, errorMessage: error } as AiDraft);
        results.push({ draft, ok: false, error });
      }
    }
    setOutcomes(results);
    setRunning(false);
  };

  const okCount = outcomes?.filter((o) => o.ok).length ?? 0;
  const failed = (outcomes?.filter((o) => !o.ok) ?? []) as Extract<Outcome, { ok: false }>[];
  const close = () => !running && onClose();
  const n = plan.toConfirm.length;
  const cashedN = cashedCheques.length;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 items-center justify-center bg-neutral-900/40 p-4">
        <Pressable className="absolute inset-0" onPress={close} accessibilityLabel="Cerrar" />
        <View className="max-h-[90%] w-full max-w-md rounded-3xl bg-white shadow-2xl">
          <ScrollView contentContainerClassName="p-6 gap-4">
            {outcomes ? (
              // ------------------------------------------------------------ resultado
              <>
                <View className="flex-row items-center gap-3">
                  <View
                    className={`h-10 w-10 items-center justify-center rounded-2xl ${failed.length ? 'bg-amber-100' : 'bg-green-100'}`}
                  >
                    {failed.length ? (
                      <AlertTriangle size={20} color={colors.amber700} />
                    ) : (
                      <CheckCircle2 size={20} color={colors.green700} />
                    )}
                  </View>
                  <Text className="flex-1 text-lg font-bold text-neutral-900">
                    {failed.length === 0
                      ? `Listo: ${okCount} registrado${okCount === 1 ? '' : 's'}`
                      : `${okCount} de ${outcomes.length} registrados`}
                  </Text>
                </View>
                {failed.map(({ draft, error }) => (
                  <View key={draft.id} className="rounded-xl border border-red-100 bg-red-50 px-3 py-2">
                    <View className="flex-row items-center gap-1.5">
                      <XCircle size={14} color={colors.red700} />
                      <Text className="flex-1 text-xs font-bold text-red-700">
                        {draftTypeLabel(draft)} · {headline(draft)}
                      </Text>
                    </View>
                    <Text className="text-xs text-red-600">{error}</Text>
                  </View>
                ))}
                {(failed.length > 0 || plan.skipped.length > 0) && (
                  <Text className="text-xs text-neutral-500">Los que no se registraron siguen pendientes: revísalos uno por uno.</Text>
                )}
                <Pressable onPress={onClose} className="items-center rounded-xl bg-neutral-900 py-3 active:bg-neutral-800">
                  <Text className="text-sm font-bold text-white">Cerrar</Text>
                </Pressable>
              </>
            ) : (
              // ------------------------------------------------------------ aviso previo
              <>
                <View className="flex-row items-center gap-3 pr-8">
                  <View className="h-10 w-10 items-center justify-center rounded-2xl bg-amber-100">
                    <AlertTriangle size={20} color={colors.amber700} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-lg font-bold text-neutral-900">
                      {n === 0 ? 'No hay borradores listos para confirmar' : `Vas a confirmar ${n} borrador${n === 1 ? '' : 'es'}`}
                    </Text>
                    <Text className="text-xs text-neutral-500">Se registran tal como están ahora.</Text>
                  </View>
                </View>

                {n > 0 && (
                  <View className="rounded-2xl border border-neutral-100">
                    {plan.toConfirm.map((draft, index) => {
                      const { Icon, box, color } = TYPE_STYLES[draft.type];
                      const extra = detail(draft);
                      return (
                        <View
                          key={draft.id}
                          className={`flex-row items-center gap-3 px-3 py-2.5 ${index > 0 ? 'border-t border-neutral-100' : ''}`}
                        >
                          <View className={`h-8 w-8 items-center justify-center rounded-lg ${box}`}>
                            <Icon size={16} color={color} />
                          </View>
                          <View className="flex-1">
                            <Text numberOfLines={1} className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                              {draftTypeLabel(draft)}
                              {extra ? ` · ${extra}` : ''}
                            </Text>
                            <Text numberOfLines={1} className="text-sm font-bold text-neutral-900">
                              {headline(draft)}
                              <Text className="font-medium text-neutral-500"> · {draft.summary}</Text>
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {plan.skipped.length > 0 && (
                  <View className="gap-1.5 rounded-2xl border border-amber-100 bg-amber-50 p-3">
                    <Text className="text-xs font-bold text-amber-900">
                      Se salta{plan.skipped.length === 1 ? '' : 'n'} {plan.skipped.length} que necesita
                      {plan.skipped.length === 1 ? '' : 'n'} revisión:
                    </Text>
                    {plan.skipped.map(({ draft, reason }) => (
                      <Text key={draft.id} className="text-[11px] text-amber-900">
                        <Text className="font-bold">
                          {draftTypeLabel(draft)} · {headline(draft)}:
                        </Text>{' '}
                        {reason}
                      </Text>
                    ))}
                  </View>
                )}

                {n > 0 && (
                  <View className="gap-1.5">
                    <Warning>
                      Esto modifica tus saldos y cupos. Si quieres cambiar montos, categorías o desmarcar movimientos, cancela y usa
                      «Revisar» en cada borrador.
                    </Warning>
                    {withNewAccount > 0 && (
                      <Warning>
                        {`${withNewAccount === 1 ? 'Uno crea una cuenta nueva.' : `${withNewAccount} crean cuentas nuevas.`} Revisa que no la tengas ya registrada con otro nombre.`}
                      </Warning>
                    )}
                    {cashedN > 0 && (
                      <Warning>
                        {`${cashedN} cheque${cashedN === 1 ? '' : 's'} se registra${cashedN === 1 ? '' : 'n'} como cobrado${cashedN === 1 ? '' : 's'} y mueve${cashedN === 1 ? '' : 'n'} el saldo en su fecha. Si tu saldo ya refleja esos pagos, revísalos antes.`}
                      </Warning>
                    )}
                    {deletions > 0 && (
                      <Warning danger>
                        {`Incluye ${deletions === 1 ? 'una eliminación' : `${deletions} eliminaciones`}${onlyMovements ? ' de movimientos' : ''}: no se puede deshacer.`}
                      </Warning>
                    )}
                  </View>
                )}

                <View className="flex-row gap-2 pt-1">
                  <Pressable
                    onPress={onClose}
                    disabled={running}
                    className={`flex-1 items-center rounded-xl border border-neutral-200 bg-white py-3 ${running ? 'opacity-50' : ''}`}
                  >
                    <Text className="text-sm font-bold text-neutral-700">Cancelar</Text>
                  </Pressable>
                  {n > 0 && (
                    <Pressable
                      onPress={run}
                      disabled={running}
                      className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3 ${
                        running ? 'bg-neutral-500' : 'bg-neutral-900 active:bg-neutral-800'
                      }`}
                    >
                      {running ? <ActivityIndicator size="small" color={colors.white} /> : <CheckCheck size={16} color={colors.white} />}
                      <Text className="text-sm font-bold text-white">{running ? `Confirmando ${progress} de ${n}…` : `Confirmar ${n}`}</Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}
          </ScrollView>
          {!running && (
            <Pressable
              onPress={onClose}
              accessibilityLabel="Cerrar"
              hitSlop={8}
              className="absolute right-4 top-4 rounded-full p-2 active:bg-neutral-100"
            >
              <X size={20} color={colors.neutral400} />
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}
