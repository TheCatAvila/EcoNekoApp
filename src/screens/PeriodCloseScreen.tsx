import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  Banknote,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  CreditCard,
  Flag,
  PartyPopper,
  Upload,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { getErrorMessage, request } from '../lib/apiClient';
import { formatGuideDate } from '../services/guideService';
import { confirmPendingIncome } from '../services/incomesService';
import {
  completePeriodClose,
  getPeriodClose,
  skipCloseStep,
  type CloseStepKind,
  type PeriodClose,
  type PeriodCloseStep,
} from '../services/habitService';
import PeriodSummaryCard from '../components/guide/PeriodSummaryCard';
import UpdateBalanceModal from '../components/guide/UpdateBalanceModal';
import BankGuideModal from '../components/habit/BankGuideModal';
import { Screen } from '../components/ui/Screen';
import { PageHeader } from '../components/ui/PageHeader';
import { BackLink } from '../components/ui/BackLink';
import { DarkButton } from '../components/ui/buttons';
import { LoadingView } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';
import type { Account } from '../types/finance';

const KIND_ICON: Record<CloseStepKind, LucideIcon> = {
  salary: Banknote,
  statement: CreditCard,
  balance: Wallet,
};

/**
 * v2 (etapa 5): cierre del periodo ("Neko profesor"). Una lista de lo que hace falta, con barra de avance,
 * para qué sirve cada cosa y dónde encontrarla. Todo se puede saltar. Al final: "Ganaste, gastaste y en qué".
 */
export default function PeriodCloseScreen() {
  const [data, setData] = useState<PeriodClose | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [updating, setUpdating] = useState<Account | null>(null);
  const [guideStep, setGuideStep] = useState<PeriodCloseStep | null>(null);
  const [closing, setClosing] = useState(false);
  const [closed, setClosed] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    try {
      const [close, accountList] = await Promise.all([getPeriodClose(), request<Account[]>('/Accounts/me', { auth: true })]);
      setData(close);
      setAccounts(accountList ?? []);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar el cierre del periodo.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const steps = useMemo(() => data?.steps ?? [], [data]);
  const pendingSteps = steps.filter((s) => !s.done && !s.skipped);
  const finished = steps.length > 0 && pendingSteps.length === 0;
  const status = data?.status;
  const pct = status && status.totalCount > 0 ? Math.round((status.doneCount * 100) / status.totalCount) : 0;

  // El paso abierto por defecto es el primero pendiente
  const currentKey = openKey ?? pendingSteps[0]?.key ?? null;

  const afterChange = async () => {
    await load();
    setRefreshKey((k) => k + 1);
    setOpenKey(null);
  };

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusyKey(key);
    try {
      await action();
      await afterChange();
    } catch (err) {
      Alert.alert('No se pudo completar', getErrorMessage(err, 'Inténtalo nuevamente.'));
    } finally {
      setBusyKey(null);
    }
  };

  const handleClose = async () => {
    setClosing(true);
    try {
      await completePeriodClose();
      setClosed(true);
    } catch (err) {
      Alert.alert('No se pudo cerrar', getErrorMessage(err, 'No se pudo cerrar el periodo. Inténtalo nuevamente.'));
    } finally {
      setClosing(false);
    }
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <LoadingView message="Preparando tu cierre..." />
      </Screen>
    );
  }

  if (error || !data || !status) {
    return (
      <Screen contentClassName="flex-grow items-center justify-center p-4">
        <View className="w-full items-center rounded-3xl border border-neutral-100 bg-white p-8">
          <Text className="mb-4 text-center text-sm text-neutral-600">{error ?? 'No pudimos cargar el cierre.'}</Text>
          <DarkButton onPress={load} className="">
            Reintentar
          </DarkButton>
        </View>
      </Screen>
    );
  }

  // ---------------------------------------------------------------- Ya cerrado
  if (closed) {
    return (
      <Screen contentClassName="p-4 gap-6 pb-28">
        <View className="items-center rounded-3xl border border-green-100 bg-green-50 p-6">
          <View className="mb-4 h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">
            <PartyPopper size={28} color={colors.green600} />
          </View>
          <Text className="text-2xl font-black text-neutral-900">¡Periodo cerrado!</Text>
          <Text className="mt-2 text-center text-sm text-neutral-600">
            Cerrar cada periodo es el hábito que más ayuda: ves en qué se fue tu plata y partes el siguiente con números
            reales. Nos vemos en el próximo cierre, el {formatGuideDate(status.nextCloseOn)}.
          </Text>
          <DarkButton onPress={() => router.replace('/dashboard')} className="mt-5">
            Volver al inicio
          </DarkButton>
        </View>
        <PeriodSummaryCard initialPrevious={data.summaryIsPrevious} refreshKey={refreshKey} />
      </Screen>
    );
  }

  // ---------------------------------------------------------------- Lista
  return (
    <Screen contentClassName="p-4 gap-6 pb-28">
      <BackLink />
      <PageHeader
        title="Cierre del periodo"
        subtitle={
          status.isPending && status.periodStart && status.periodEnd
            ? `Del ${formatGuideDate(status.periodStart)} al ${formatGuideDate(status.periodEnd)}`
            : `El próximo cierre es el ${formatGuideDate(status.nextCloseOn)}`
        }
      />

      {!status.isPending && (
        <View className="rounded-2xl border border-sky-100 bg-sky-50 p-4">
          <Text className="text-sm text-sky-900">
            {status.lastClosedPeriodEnd ? 'Ya cerraste tu último periodo. ' : 'Todavía no hay un periodo terminado para cerrar. '}
            Cuando llegue tu sueldo (o empiece el mes, si no tienes sueldo fijo) te avisaremos. Igual puedes revisar la lista y
            el resumen cuando quieras.
          </Text>
        </View>
      )}

      {/* Avance */}
      <View className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
        <View className="mb-3 flex-row items-center gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-red-50">
            <Flag size={20} color={colors.red500} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-neutral-900">
              {finished ? '¡Todo listo! Mira cómo te fue' : 'Juntemos lo que necesito para mostrarte cómo te fue'}
            </Text>
            <Text className="text-xs text-neutral-500">
              {status.doneCount} de {status.totalCount} pasos · cada paso se puede saltar
            </Text>
          </View>
        </View>
        <View className="h-2.5 overflow-hidden rounded-full bg-neutral-100">
          <View className="h-full rounded-full bg-red-500" style={{ width: `${pct}%` }} />
        </View>

        {steps.length === 0 && (
          <Text className="mt-4 text-sm text-neutral-500">
            Agrega tus cuentas para que pueda armar tu lista.{' '}
            <Text className="font-bold text-red-600" onPress={() => router.push('/tarjetas')}>
              Ir a Cuentas
            </Text>
          </Text>
        )}

        <View className="mt-5 gap-2">
          {steps.map((step) => {
            const Icon = KIND_ICON[step.kind] ?? Wallet;
            const isOpen = step.key === currentKey;
            const account = step.accountId ? accounts.find((a) => a.id === step.accountId) ?? null : null;
            const dim = step.done || step.skipped;
            return (
              <View key={step.key} className={`rounded-2xl border ${isOpen ? 'border-neutral-200 bg-neutral-50' : 'border-neutral-100'}`}>
                <Pressable
                  onPress={() => setOpenKey(isOpen ? '' : step.key)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  className="flex-row items-center gap-3 p-4"
                >
                  {step.done ? (
                    <CheckCircle2 size={20} color={colors.green600} />
                  ) : (
                    <Circle size={20} color={step.skipped ? colors.neutral300 : colors.red400} />
                  )}
                  <Icon size={16} color={colors.neutral400} />
                  <Text className={`flex-1 text-sm font-bold ${dim ? 'text-neutral-400' : 'text-neutral-900'}`}>{step.title}</Text>
                  {step.skipped && <Text className="text-[10px] font-semibold text-neutral-400">Saltado</Text>}
                  {isOpen ? <ChevronUp size={16} color={colors.neutral400} /> : <ChevronDown size={16} color={colors.neutral400} />}
                </Pressable>

                {isOpen && (
                  <View className="gap-3 px-4 pb-4 pl-12">
                    <Text className="text-xs leading-relaxed text-neutral-600">
                      <Text className="font-bold text-neutral-800">Para qué sirve: </Text>
                      {step.why}
                    </Text>
                    <Text className="text-xs leading-relaxed text-neutral-600">
                      <Text className="font-bold text-neutral-800">Qué hacer: </Text>
                      {step.howTo}
                    </Text>

                    <View className="flex-row flex-wrap items-center gap-2">
                      {step.kind === 'salary' && !step.done &&
                        (step.pendingTransactionId ? (
                          <Pressable
                            onPress={() => run(step.key, () => confirmPendingIncome(step.pendingTransactionId!))}
                            disabled={busyKey !== null}
                            className={`flex-row items-center gap-1.5 rounded-xl bg-green-600 px-3 py-2 active:bg-green-700 ${busyKey !== null ? 'opacity-60' : ''}`}
                          >
                            {busyKey === step.key && <ActivityIndicator size="small" color={colors.white} />}
                            <Text className="text-xs font-bold text-white">Ya lo recibí</Text>
                          </Pressable>
                        ) : (
                          <Pressable onPress={() => router.push('/ingresos')} className="rounded-xl bg-green-600 px-3 py-2 active:bg-green-700">
                            <Text className="text-xs font-bold text-white">Ir a Ingresos</Text>
                          </Pressable>
                        ))}

                      {step.kind === 'statement' && (
                        <Pressable
                          onPress={() => router.push('/asistente')}
                          className="flex-row items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800"
                        >
                          <Upload size={14} color={colors.white} />
                          <Text className="text-xs font-bold text-white">Subir a NekoAI</Text>
                        </Pressable>
                      )}

                      {(step.kind === 'statement' || step.kind === 'balance') && account && (
                        <Pressable
                          onPress={() => setUpdating(account)}
                          className={`rounded-xl px-3 py-2 ${
                            step.kind === 'balance' ? 'bg-neutral-900 active:bg-neutral-800' : 'border border-neutral-200 bg-white'
                          }`}
                        >
                          <Text className={`text-xs font-bold ${step.kind === 'balance' ? 'text-white' : 'text-neutral-800'}`}>
                            {step.kind === 'statement' ? 'Actualizar cupo' : 'Actualizar saldo'}
                          </Text>
                        </Pressable>
                      )}

                      {!!step.guideTopic && (
                        <Pressable onPress={() => setGuideStep(step)} className="flex-row items-center gap-1.5 px-2 py-2">
                          <BookOpen size={14} color={colors.sky700} />
                          <Text className="text-xs font-bold text-sky-700">¿Dónde encuentro esto?</Text>
                        </Pressable>
                      )}

                      {!step.done && !step.skipped && (
                        <Pressable onPress={() => run(step.key, () => skipCloseStep(step.key))} disabled={busyKey !== null} className="px-2 py-2">
                          <Text className={`text-xs font-bold text-neutral-500 ${busyKey !== null ? 'opacity-50' : ''}`}>Ahora no</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </View>

      {/* Resumen y cierre */}
      {(finished || status.isPending) && (
        <View className="gap-4">
          <PeriodSummaryCard initialPrevious={data.summaryIsPrevious} refreshKey={refreshKey} />

          {status.isPending && (
            <View className="gap-4 rounded-3xl border border-neutral-100 bg-white p-5">
              <Text className="text-sm text-neutral-600">
                {finished
                  ? 'Revisa el resumen y cierra el periodo. Empezarás el siguiente con tus números al día.'
                  : `Te faltan ${pendingSteps.length} paso${pendingSteps.length === 1 ? '' : 's'}. Puedes cerrar igual: el resumen quedará como una estimación.`}
              </Text>
              <Pressable
                onPress={handleClose}
                disabled={closing}
                accessibilityRole="button"
                className={`flex-row items-center justify-center gap-2 rounded-xl bg-red-500 px-5 py-3 active:bg-red-600 ${closing ? 'opacity-60' : ''}`}
              >
                {closing && <ActivityIndicator size="small" color={colors.white} />}
                <Text className="text-sm font-bold text-white">{finished ? 'Cerrar periodo' : 'Cerrar igual'}</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {!status.isPending && !finished && <PeriodSummaryCard initialPrevious refreshKey={refreshKey} />}

      <UpdateBalanceModal
        account={updating}
        onClose={() => setUpdating(null)}
        onSaved={() => {
          setUpdating(null);
          afterChange();
        }}
      />

      <BankGuideModal
        open={guideStep !== null}
        onClose={() => setGuideStep(null)}
        guideId={guideStep?.guideId}
        bankName={guideStep?.bankName}
        accountName={guideStep?.accountName}
        topic={guideStep?.guideTopic ?? 'balance'}
      />
    </Screen>
  );
}
