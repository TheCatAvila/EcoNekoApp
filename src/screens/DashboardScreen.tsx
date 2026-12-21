import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, Crown, UserRound } from 'lucide-react-native';
import { request } from '../lib/apiClient';
import { onAppEvents } from '../lib/events';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import { TRANSACTIONS_CHANGED_EVENT } from '../services/transactionsService';
import PeriodInsightsCard from '../components/dashboard/PeriodInsightsCard';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import SpendingGuideHome from '../components/guide/SpendingGuideHome';
import OnboardingCard from '../components/habit/OnboardingCard';
import NotificationsBell from '../components/home/NotificationsBell';
import { getHabitHome, type HabitHome } from '../services/habitService';
import { formatGuideDate, getSpendingGuide, type SpendingGuide } from '../services/guideService';
import { CallNekoCard } from '../components/neko/CallNeko';
import { Screen, type ScreenScrollRef } from '../components/ui/Screen';
import { PageHeader } from '../components/ui/PageHeader';
import { LoadingView } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';
import type { User } from '../types/auth';

// v2: el periodo va de sueldo a sueldo (o es el mes calendario si no hay un ingreso fijo)
const periodSubtitle = (guide: SpendingGuide) =>
  guide.period.isCalendarMonth
    ? 'Tu mes en un vistazo'
    : `Tu periodo: del ${formatGuideDate(guide.period.start)} al ${formatGuideDate(guide.period.end)}`;

export default function DashboardScreen() {
  const { logout } = useAuth();
  const { plan } = usePlan();
  const isFree = plan.id === 'free';

  const [userData, setUserData] = useState<User | null>(null);
  const [summary, setSummary] = useState<SpendingGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartsKey, setChartsKey] = useState(0);
  const [habit, setHabit] = useState<HabitHome | null>(null);
  const routinePending = !!habit?.weeklyReview?.isDue || !!habit?.periodClose?.isPending;
  // "¿Por qué?" del consejo de Neko: baja al desglose (posición de la guía + la del desglose dentro de ella)
  const scrollRef = useRef<ScreenScrollRef>(null);
  const guideY = useRef(0);

  // v2 (etapa 5): guía y consejos de Neko. Va aparte: si falla, el resto del inicio se ve igual.
  const fetchHabit = useCallback(() => {
    getHabitHome()
      .then(setHabit)
      .catch(() => setHabit(null));
  }, []);

  useEffect(() => {
    fetchHabit();
  }, [fetchHabit, chartsKey]);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [userResponse, summaryResponse] = await Promise.all([
        request<User>('/Users/me', { auth: true }),
        getSpendingGuide(),
      ]);

      setUserData(userResponse);
      setSummary(summaryResponse);
      setError(null);
    } catch {
      setError('Tuvimos un problema cargando tu información financiera.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Al confirmar un borrador de NekoAI (o editar un movimiento) las cifras cambian: se recargan
  useEffect(
    () =>
      onAppEvents([DRAFTS_CHANGED_EVENT, TRANSACTIONS_CHANGED_EVENT], () => {
        fetchDashboardData();
        setChartsKey((k) => k + 1);
      }),
    [fetchDashboardData],
  );

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  if (loading && !userData) {
    return (
      <Screen scroll={false}>
        <LoadingView message="Cargando tu información..." />
      </Screen>
    );
  }

  if (error) {
    return (
      <Screen contentClassName="flex-grow items-center justify-center p-4">
        <View className="w-full max-w-sm items-center rounded-3xl border border-neutral-100 bg-white p-10 shadow-xl">
          <View className="mb-5 h-14 w-14 items-center justify-center rounded-2xl bg-red-100">
            <AlertTriangle size={28} color={colors.red500} />
          </View>
          <Text className="mb-2 text-lg font-bold text-neutral-900">Algo salió mal</Text>
          <Text className="mb-6 text-center text-sm text-neutral-500">{error}</Text>
          <Pressable
            onPress={() => {
              setLoading(true);
              fetchDashboardData();
            }}
            className="mb-4 rounded-xl bg-neutral-900 px-5 py-3"
          >
            <Text className="text-sm font-bold text-white">Reintentar</Text>
          </Pressable>
          <Pressable onPress={handleLogout} hitSlop={8}>
            <Text className="text-sm font-bold text-red-500">Volver al inicio de sesión</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      contentClassName="p-4 gap-6 pb-28"
      scrollRef={scrollRef}
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        fetchDashboardData();
        setChartsKey((k) => k + 1);
      }}
    >
      {/* Encabezado: saludo, plan, avisos y Mi cuenta. "Nuevo ingreso" vive en Ingresos (igual que la web) */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <PageHeader
            title={`Hola, ${userData?.firstName ?? ''}`}
            subtitle={summary ? periodSubtitle(summary) : undefined}
          />
        </View>
        {/* Plan (invita a mejorar si es Gratis), avisos y Mi cuenta: planes, reportes, cerrar sesión */}
        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => router.push('/planes')}
            accessibilityLabel={isFree ? 'Mejorar plan' : `Plan ${plan.name}`}
            hitSlop={4}
            className={`flex-row items-center gap-1.5 rounded-xl px-3 py-2 ${
              isFree ? 'bg-yellow-100 active:bg-yellow-200' : 'bg-neutral-100 active:bg-neutral-200'
            }`}
          >
            <Crown size={16} color={isFree ? colors.amber800 : colors.amber500} />
            <Text className={`text-sm font-bold ${isFree ? 'text-yellow-800' : 'text-neutral-700'}`}>
              {isFree ? 'Mejorar' : plan.name}
            </Text>
          </Pressable>
          <NotificationsBell
            habit={habit}
            onHabitChanged={fetchHabit}
            accounts={summary?.accounts}
            oldestDataDate={summary?.oldestDataDate}
          />
          {/* Mi cuenta también reúne la Rutina: un punto ámbar si la revisión o el cierre están pendientes */}
          <Pressable
            onPress={() => router.push('/cuenta')}
            accessibilityLabel={routinePending ? 'Mi cuenta: tienes algo pendiente en tu rutina' : 'Mi cuenta'}
            hitSlop={4}
            className="relative rounded-xl p-2 active:bg-neutral-100"
          >
            <UserRound size={20} color={colors.neutral500} />
            {routinePending && (
              <View className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-white bg-amber-500" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Primeros pasos (solo usuarios nuevos). Los demás avisos y consejos viven en la campanita */}
      {habit?.onboarding && <OnboardingCard onboarding={habit.onboarding} onChanged={fetchHabit} />}

      {/* Lo importante primero: cuánto te queda (Te quedan + cuando llegue tu sueldo, en una sola tarjeta) */}
      {summary && (
        <View
          onLayout={(e) => {
            guideY.current = e.nativeEvent.layout.y;
          }}
        >
          <SpendingGuideHome
            guide={summary}
            onChanged={() => {
              fetchDashboardData();
              setChartsKey((k) => k + 1);
            }}
            onRevealWhy={(y) => scrollRef.current?.scrollTo({ y: Math.max(0, guideY.current + y - 16), animated: true })}
          />
        </View>
      )}

      {/* Ganaste, gastaste y en qué + mes a mes + por día: una tarjeta, un gráfico a la vez */}
      <PeriodInsightsCard refreshKey={chartsKey} />

      {/* La llamada siempre está en el botón flotante; aquí, al final, como invitación */}
      <CallNekoCard />
    </Screen>
  );
}
