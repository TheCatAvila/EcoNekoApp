import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, BookOpen, CalendarCheck, CheckCircle2, CircleHelp, Clock, PartyPopper, Wallet } from 'lucide-react-native';
import { getErrorMessage, request } from '../lib/apiClient';
import { formatCLP } from '../lib/currency';
import { formatGuideDate, getSpendingGuide, type SpendingGuide } from '../services/guideService';
import { deleteCommitment, getCommitments, paidActionLabel, type Commitment } from '../services/commitmentsService';
import {
  completeWeeklyReview,
  getHabitHome,
  updateHabitSettings,
  REVIEW_FREQUENCY_LABELS,
  WEEK_DAYS,
  type HabitHome,
  type ReviewFrequency,
} from '../services/habitService';
import UpdateBalanceModal from '../components/guide/UpdateBalanceModal';
import MarkPaidModal from '../components/commitments/MarkPaidModal';
import BankGuideModal from '../components/habit/BankGuideModal';
import { Screen, type ScreenScrollRef } from '../components/ui/Screen';
import { PageHeader } from '../components/ui/PageHeader';
import { BackLink } from '../components/ui/BackLink';
import { DarkButton } from '../components/ui/buttons';
import { Checkbox, Label, Select } from '../components/ui/form';
import { LoadingView, confirm } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';
import type { Account } from '../types/finance';

/**
 * v2 (etapa 5): revisión (1 minuto). Deja las cuentas igual que el banco, confirma lo pagado, resuelve
 * los cobros "No lo vimos" y muestra lo que viene esta semana. Aquí también se elige cada cuánto toca (semanal,
 * cada 2 semanas, mensual o sin recordatorio), el día y los recordatorios por correo.
 * Mi cuenta → "Recordatorios" abre /revision?seccion=recordatorios y baja directo a los ajustes.
 */
export default function WeeklyReviewScreen() {
  const [habit, setHabit] = useState<HabitHome | null>(null);
  const [guide, setGuide] = useState<SpendingGuide | null>(null);
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [updating, setUpdating] = useState<Account | null>(null);
  const [paying, setPaying] = useState<Commitment | null>(null);
  const [guideAccount, setGuideAccount] = useState<Account | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [done, setDone] = useState(false);
  const { seccion } = useLocalSearchParams<{ seccion?: string }>();
  const scrollRef = useRef<ScreenScrollRef>(null);
  const settingsY = useRef<number | null>(null);
  const scrolledToSettings = useRef(false);

  const load = useCallback(async () => {
    try {
      const [habitData, guideData, overview, accountList] = await Promise.all([
        getHabitHome(),
        getSpendingGuide(),
        getCommitments(),
        request<Account[]>('/Accounts/me', { auth: true }),
      ]);
      setHabit(habitData);
      setGuide(guideData);
      setCommitments(overview.items);
      setAccounts(accountList ?? []);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar tu revisión.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Mi cuenta → "Recordatorios": baja directo a los ajustes (una vez, cuando ya se midió la sección)
  const scrollToSettings = useCallback(() => {
    if (seccion !== 'recordatorios' || scrolledToSettings.current || settingsY.current === null) return;
    scrolledToSettings.current = true;
    scrollRef.current?.scrollTo({ y: Math.max(0, settingsY.current - 16), animated: true });
  }, [seccion]);

  const saveSettings = async (day: number, email: boolean, frequency?: ReviewFrequency) => {
    if (!habit) return;
    setSavingSettings(true);
    try {
      const settings = await updateHabitSettings(day, email, frequency ?? habit.settings.reviewFrequency);
      setHabit({ ...habit, settings });
      await load();
    } catch (err) {
      Alert.alert('No se pudo guardar', getErrorMessage(err, 'No se pudieron guardar los ajustes.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const removeCommitment = async (item: Commitment) => {
    const ok = await confirm('Eliminar compromiso', `¿Eliminar "${item.name}" de tus compromisos?`, { confirmText: 'Eliminar' });
    if (!ok) return;
    setBusyId(`${item.source}-${item.id}`);
    try {
      await deleteCommitment(item.id);
      setNotice(`${item.name} se eliminó de tus compromisos.`);
      await load();
    } catch (err) {
      Alert.alert('No se pudo eliminar', getErrorMessage(err, 'Inténtalo nuevamente.'));
    } finally {
      setBusyId(null);
    }
  };

  const finish = async () => {
    setCompleting(true);
    try {
      await completeWeeklyReview();
      setDone(true);
    } catch (err) {
      Alert.alert('No se pudo guardar', getErrorMessage(err, 'No se pudo guardar la revisión.'));
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <LoadingView message="Preparando tu revisión..." />
      </Screen>
    );
  }

  if (error || !habit || !guide) {
    return (
      <Screen contentClassName="flex-grow items-center justify-center p-4">
        <View className="w-full items-center rounded-3xl border border-neutral-100 bg-white p-8">
          <Text className="mb-4 text-center text-sm text-neutral-600">{error ?? 'No pudimos cargar tu revisión.'}</Text>
          <DarkButton onPress={load} className="">
            Reintentar
          </DarkButton>
        </View>
      </Screen>
    );
  }

  const toUpdate = guide.accounts.filter((a) => a.freshness.status !== 'fresh');
  const notSeen = commitments.filter((c) => c.isCardCharged && c.status === 'overdue');
  const overdue = commitments.filter((c) => !c.isCardCharged && c.status === 'overdue');
  const thisWeek = commitments.filter((c) => c.group === 'thisWeek' && c.status !== 'overdue' && !c.paidThisCycle);
  const review = habit.weeklyReview;
  const accountById = (id?: number | null) => (id ? accounts.find((a) => a.id === id) ?? null : null);
  const frequency: ReviewFrequency = habit.settings.reviewFrequency ?? review.frequency ?? 'weekly';
  const dayName = WEEK_DAYS[habit.settings.weeklyReviewDay].toLowerCase();
  // "Nos vemos el próximo domingo" / "en 2 semanas" / "el primer domingo del mes"
  const nextLine =
    frequency === 'off'
      ? 'Vuelve cuando quieras: la encuentras en Mi cuenta → Rutina.'
      : frequency === 'monthly'
        ? `Nos vemos el primer ${dayName} del próximo mes.`
        : frequency === 'biweekly'
          ? `Nos vemos en 2 semanas, el ${dayName} ${formatGuideDate(review.nextReviewOn)}.`
          : `Nos vemos el próximo ${dayName}.`;

  if (done) {
    return (
      <Screen contentClassName="flex-grow justify-center p-4">
        <View className="items-center rounded-3xl border border-green-100 bg-green-50 p-6">
          <View className="mb-4 h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">
            <PartyPopper size={28} color={colors.green600} />
          </View>
          <Text className="text-2xl font-black text-neutral-900">¡Revisión lista!</Text>
          <Text className="mt-2 text-center text-sm text-neutral-600">
            Tus números quedaron al día. Revisar seguido es lo que hace que "Te quedan" sea un número en el que puedes
            confiar. {nextLine}
          </Text>
          <DarkButton onPress={() => router.replace('/dashboard')} className="mt-5">
            Volver al inicio
          </DarkButton>
        </View>
      </Screen>
    );
  }

  return (
    <Screen contentClassName="p-4 gap-6 pb-28" scrollRef={scrollRef}>
      <BackLink />
      <PageHeader
        title="Revisión"
        subtitle={
          review.isDue
            ? 'Un minuto para dejar todo al día'
            : frequency === 'off'
              ? 'Hazla cuando quieras: no te la vamos a recordar.'
              : review.lastReviewOn
              ? `Tu última revisión fue el ${formatGuideDate(review.lastReviewOn)}. La próxima: ${formatGuideDate(review.nextReviewOn)}.`
              : `Tu próxima revisión: ${formatGuideDate(review.nextReviewOn)}`
        }
      />

      {!!notice && (
        <View className="rounded-2xl border border-green-100 bg-green-50 px-4 py-3">
          <Text className="text-sm text-green-800">{notice}</Text>
        </View>
      )}

      {/* Así vas */}
      <View className="flex-row gap-4 rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
        <View className="flex-1">
          <Text className="text-xs font-bold text-neutral-400">Te quedan</Text>
          <Text className={`text-2xl font-black ${guide.remaining < 0 ? 'text-red-600' : 'text-neutral-900'}`} numberOfLines={1} adjustsFontSizeToFit>
            {formatCLP(guide.remaining)}
          </Text>
          <Text className="text-xs text-neutral-500">hasta el {formatGuideDate(guide.period.end)}</Text>
        </View>
        <View className="flex-1">
          <Text className="text-xs font-bold text-neutral-400">No gastes más de</Text>
          <Text className="text-2xl font-black text-neutral-900" numberOfLines={1} adjustsFontSizeToFit>
            {formatCLP(guide.dailyRecommended)}
          </Text>
          <Text className="text-xs text-neutral-500">al día</Text>
        </View>
      </View>

      {/* 1. Cuentas */}
      <ReviewSection
        step={1}
        title="Deja tus cuentas igual que tu banco"
        description="Copia el saldo o el cupo que dice la app de tu banco. Así lo que no anotaste igual queda contado."
        ok={toUpdate.length === 0}
        okText="Todas tus cuentas están al día."
      >
        {toUpdate.map((a, i) => {
          const account = accountById(a.accountId);
          return (
            <View key={a.accountId} className={`gap-2 py-3 ${i > 0 ? 'border-t border-neutral-100' : ''}`}>
              <View className="flex-row items-center gap-3">
                <Wallet size={16} color={colors.neutral400} />
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                    {a.name}
                  </Text>
                  <Text className={`text-xs ${a.freshness.status === 'stale' ? 'text-red-600' : 'text-yellow-700'}`}>
                    {a.freshness.message ?? a.freshness.label}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center justify-end gap-2">
                {account && account.typeName !== 'Cash' && (
                  <Pressable onPress={() => setGuideAccount(account)} className="flex-row items-center gap-1 px-2 py-2">
                    <BookOpen size={14} color={colors.sky700} />
                    <Text className="text-xs font-bold text-sky-700">¿Dónde lo veo?</Text>
                  </Pressable>
                )}
                {account && (
                  <Pressable onPress={() => setUpdating(account)} className="rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800">
                    <Text className="text-xs font-bold text-white">Actualizar</Text>
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ReviewSection>

      {/* 2. No lo vimos */}
      {notSeen.length > 0 && (
        <ReviewSection
          step={2}
          title="No lo vimos"
          description="Esperábamos estos cobros en tu tarjeta, pero no aparecieron en tu estado de cuenta. ¿Qué pasó?"
          ok={false}
        >
          {notSeen.map((c, i) => (
            <View key={`${c.source}-${c.id}`} className={`gap-2 py-3 ${i > 0 ? 'border-t border-neutral-100' : ''}`}>
              <View className="flex-row items-center gap-3">
                <CircleHelp size={16} color={colors.amber500} />
                <View className="min-w-0 flex-1">
                  <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                    {c.name} · {formatCLP(c.amount)}
                  </Text>
                  <Text className="text-xs text-neutral-500">
                    {c.dueDate ? `Esperado el ${formatGuideDate(c.dueDate)}` : ''} {c.cardName ? `en ${c.cardName}` : ''}
                  </Text>
                </View>
              </View>
              <View className="flex-row flex-wrap items-center justify-end gap-2">
                <Pressable onPress={() => setPaying(c)} className="rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800">
                  <Text className="text-xs font-bold text-white">Sí se cobró</Text>
                </Pressable>
                {c.source === 'subscription' && (
                  <Pressable
                    onPress={() => removeCommitment(c)}
                    disabled={busyId === `${c.source}-${c.id}`}
                    className={`rounded-xl border border-neutral-200 bg-white px-3 py-2 ${busyId === `${c.source}-${c.id}` ? 'opacity-50' : ''}`}
                  >
                    <Text className="text-xs font-bold text-neutral-600">Ya no lo tengo</Text>
                  </Pressable>
                )}
                <Pressable onPress={() => router.push('/compromisos')} className="px-2 py-2">
                  <Text className="text-xs font-bold text-neutral-500">Cambió la fecha</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ReviewSection>
      )}

      {/* 3. Atrasados */}
      {overdue.length > 0 && (
        <ReviewSection
          step={notSeen.length > 0 ? 3 : 2}
          title="¿Ya pagaste esto?"
          description="Ya pasó su fecha. Si lo pagaste, márcalo; si no, sigue apartado de lo que te queda."
          ok={false}
        >
          <CommitmentList items={overdue} onPay={setPaying} icon={<AlertTriangle size={16} color={colors.red500} />} />
        </ReviewSection>
      )}

      {/* 4. Esta semana */}
      <ReviewSection
        step={2 + (notSeen.length > 0 ? 1 : 0) + (overdue.length > 0 ? 1 : 0)}
        title="Lo que viene esta semana"
        description="Ya está apartado de lo que te queda. Cuando lo pagues, márcalo."
        ok={thisWeek.length === 0}
        okText="No tienes compromisos esta semana."
      >
        <CommitmentList items={thisWeek} onPay={setPaying} icon={<Clock size={16} color={colors.neutral400} />} />
      </ReviewSection>

      {/* Ajustes */}
      <View
        className="gap-4 rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm"
        onLayout={(e) => {
          settingsY.current = e.nativeEvent.layout.y;
          scrollToSettings();
        }}
      >
        <View>
          <View className="flex-row items-center gap-2">
            <CalendarCheck size={16} color={colors.neutral500} />
            <Text className="text-sm font-bold text-neutral-900">Tus recordatorios</Text>
          </View>
          <Text className="mt-1 text-xs text-neutral-500">
            {frequency === 'off'
              ? 'Sin aviso: la revisión queda en Mi cuenta → Rutina para cuando la quieras hacer.'
              : 'El aviso sale en la campanita (y por correo, si lo activas) los 3 primeros días de cada revisión. Siempre puedes entrar desde Mi cuenta → Rutina.'}
          </Text>
        </View>
        <View>
          <Label small>Cada cuánto</Label>
          <Select
            value={frequency}
            disabled={savingSettings}
            options={(Object.keys(REVIEW_FREQUENCY_LABELS) as ReviewFrequency[]).map((key) => ({
              value: key,
              label: REVIEW_FREQUENCY_LABELS[key],
            }))}
            onChange={(v) =>
              v !== '' && saveSettings(habit.settings.weeklyReviewDay, habit.settings.emailReminders, v as ReviewFrequency)
            }
          />
        </View>
        <View>
          <Label small>{frequency === 'monthly' ? 'El primer… del mes' : 'Día de tu revisión'}</Label>
          <Select
            value={habit.settings.weeklyReviewDay}
            disabled={savingSettings || frequency === 'off'}
            options={WEEK_DAYS.map((d, i) => ({ value: i, label: d }))}
            onChange={(v) => v !== '' && saveSettings(Number(v), habit.settings.emailReminders)}
          />
        </View>
        <View>
          <Checkbox
            checked={habit.settings.emailReminders}
            onChange={(checked) => !savingSettings && saveSettings(habit.settings.weeklyReviewDay, checked)}
            label="Recordarme por correo"
            labelClassName="text-sm text-neutral-700"
          />
          <Text className="ml-7 mt-1 text-[11px] text-neutral-400">
            {habit.settings.emailVerified
              ? 'Un correo cuando toque tu revisión y otro cuando termine tu periodo. Nunca más de uno al día.'
              : 'Verifica tu correo para recibir recordatorios.'}
          </Text>
        </View>
      </View>

      <View className="gap-3">
        <Text className="text-xs text-neutral-500">
          ¿Algo no calza? Pregúntale a{' '}
          <Text className="font-bold text-red-600" onPress={() => router.push('/asistente')}>
            NekoAI
          </Text>
          .
        </Text>
        <Pressable
          onPress={finish}
          disabled={completing}
          accessibilityRole="button"
          className={`flex-row items-center justify-center gap-2 rounded-xl bg-red-500 px-6 py-3.5 active:bg-red-600 ${completing ? 'opacity-60' : ''}`}
        >
          {completing ? <ActivityIndicator size="small" color={colors.white} /> : <CheckCircle2 size={16} color={colors.white} />}
          <Text className="text-sm font-bold text-white">Listo, revisión hecha</Text>
        </Pressable>
      </View>

      <UpdateBalanceModal
        account={updating}
        onClose={() => setUpdating(null)}
        onSaved={() => {
          setUpdating(null);
          load();
        }}
      />

      <MarkPaidModal
        commitment={paying}
        accounts={accounts}
        onClose={() => setPaying(null)}
        onSaved={(message) => {
          setPaying(null);
          setNotice(message);
          load();
        }}
      />

      <BankGuideModal
        open={guideAccount !== null}
        onClose={() => setGuideAccount(null)}
        bankName={guideAccount?.bankName}
        accountName={guideAccount?.name}
        topic={guideAccount?.typeName === 'CreditCard' ? 'statement' : 'balance'}
      />
    </Screen>
  );
}

function ReviewSection({
  step,
  title,
  description,
  ok,
  okText,
  children,
}: {
  step: number;
  title: string;
  description: string;
  ok: boolean;
  okText?: string;
  children: ReactNode;
}) {
  return (
    <View className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
      <View className="mb-2 flex-row items-start gap-3">
        <View className={`h-7 w-7 items-center justify-center rounded-full ${ok ? 'bg-green-100' : 'bg-neutral-900'}`}>
          {ok ? <CheckCircle2 size={16} color={colors.green700} /> : <Text className="text-xs font-bold text-white">{step}</Text>}
        </View>
        <View className="flex-1">
          <Text className="text-sm font-bold text-neutral-900">{title}</Text>
          <Text className="text-xs text-neutral-500">{ok && okText ? okText : description}</Text>
        </View>
      </View>
      {!ok && <View className="pl-10">{children}</View>}
    </View>
  );
}

function CommitmentList({ items, onPay, icon }: { items: Commitment[]; onPay: (c: Commitment) => void; icon: ReactNode }) {
  return (
    <View>
      {items.map((c, i) => (
        <View key={`${c.source}-${c.id}`} className={`flex-row items-center gap-3 py-3 ${i > 0 ? 'border-t border-neutral-100' : ''}`}>
          {icon}
          <View className="min-w-0 flex-1">
            <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
              {c.name}
            </Text>
            <Text className="text-xs text-neutral-500">
              {c.statusLabel}
              {c.dueDate ? ` · ${formatGuideDate(c.dueDate)}` : ''}
              {c.isCardCharged && c.cardName ? ` · en ${c.cardName}` : c.accountName ? ` · desde ${c.accountName}` : ''}
            </Text>
            <Text className={`text-sm font-black ${c.isIncome ? 'text-green-600' : 'text-neutral-900'}`}>
              {c.isIncome ? '+' : ''}
              {formatCLP(c.amount)}
            </Text>
          </View>
          <Pressable onPress={() => onPay(c)} className="rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800">
            <Text className="text-xs font-bold text-white">{paidActionLabel(c)}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}
