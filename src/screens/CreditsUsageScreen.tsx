import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, BarChart3, CalendarDays, Sparkles, type LucideIcon } from 'lucide-react-native';
import { BackLink } from '../components/ui/BackLink';
import { PageHeader } from '../components/ui/PageHeader';
import { Screen } from '../components/ui/Screen';
import { DarkButton } from '../components/ui/buttons';
import { colors } from '../components/ui/theme';
import { NekoIllustration } from '../components/brand/Brand';
import CreditsDetailCard from '../components/credits/CreditsDetailCard';
import { DailyUsageChart, USAGE_ACTIONS, UsageByActionChart, rangeLabel } from '../components/credits/CreditUsageCharts';
import { useCredits } from '../context/CreditsContext';
import { formatCredits } from '../config/plans';
import { getErrorMessage } from '../lib/apiClient';
import { getCreditUsage, type CreditUsageHistory, type UsageRange } from '../services/creditsService';

const RANGES: { value: UsageRange; label: string }[] = [
  { value: 7, label: '7 días' },
  { value: 30, label: '30 días' },
  { value: 90, label: '90 días' },
];

/** Número destacado con su etiqueta y una línea de contexto. */
function StatTile({ Icon, label, value, hint }: { Icon: LucideIcon; label: string; value: string; hint: string }) {
  return (
    <View className="rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-xs font-semibold text-neutral-600">{label}</Text>
        <View className="h-8 w-8 items-center justify-center rounded-xl bg-amber-50">
          <Icon size={16} color={colors.neutral500} />
        </View>
      </View>
      <Text numberOfLines={1} className="mt-1 text-2xl font-bold text-neutral-900">
        {value}
      </Text>
      <Text className="mt-1 text-xs text-neutral-500">{hint}</Text>
    </View>
  );
}

/**
 * Uso de NekoAI (desde Mi cuenta; igual que /uso en la web): los créditos de hoy y en qué se fueron en los últimos
 * 7, 30 o 90 días (GET /credits/usage). Planes muestra solo los planes.
 * Siempre "créditos", nunca "tokens", y nunca cuántos mensajes le quedan (salvo Gratis, que tiene cupos fijos).
 */
export default function CreditsUsageScreen() {
  const { balance } = useCredits();
  const [range, setRange] = useState<UsageRange>(30);
  const [usage, setUsage] = useState<CreditUsageHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // El saldo cambia cada vez que se usa NekoAI: el historial se vuelve a pedir con él
  const usedToday = balance?.used;
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getCreditUsage(range)
      .then((data) => {
        if (cancelled) return;
        setUsage(data);
        setError(null);
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err, 'No pudimos cargar tu uso de NekoAI.')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range, usedToday]);

  const top = usage?.byAction[0];
  const average = usage ? Math.round(usage.totalCredits / usage.days) : 0;
  const empty = !!usage && usage.totalCredits === 0;
  // Gratis no usa créditos: se muestran cantidades (mensajes, documentos, minutos), no créditos
  const isFree = usage?.planId === 'free';
  const quantityOf = (...actions: string[]) =>
    usage?.byAction.filter((a) => actions.includes(a.action)).reduce((sum, a) => sum + a.quantity, 0) ?? 0;
  const inRange = usage ? `En los ${rangeLabel(usage.days)}` : '';

  return (
    <Screen contentClassName="p-4 gap-6 pb-28">
      <BackLink />
      <PageHeader title="Uso de NekoAI" subtitle="Cuánto te queda hoy y en qué usas NekoAI." />

      <CreditsDetailCard />

      {/* Filtro del historial: una sola fila sobre todo lo que afecta */}
      <View className="gap-3">
        <View className="flex-row items-center gap-2">
          <View className="h-7 w-7 items-center justify-center rounded-lg bg-emerald-100">
            <BarChart3 size={16} color={colors.green600} />
          </View>
          <Text className="text-sm font-bold text-neutral-700">Tus últimos días</Text>
          {loading && !!usage && <ActivityIndicator size="small" color={colors.neutral400} />}
        </View>
        <View accessibilityRole="radiogroup" className="flex-row self-start rounded-xl border border-neutral-100 bg-white p-1">
          {RANGES.map((r) => (
            <Pressable
              key={r.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: range === r.value }}
              onPress={() => setRange(r.value)}
              className={`rounded-lg px-3 py-1.5 ${range === r.value ? 'bg-neutral-900' : ''}`}
            >
              <Text className={`text-xs font-bold ${range === r.value ? 'text-white' : 'text-neutral-500'}`}>{r.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {error && !usage ? (
        <View className="flex-row items-start gap-2.5 rounded-2xl border border-red-100 bg-red-50 px-4 py-3">
          <View style={{ marginTop: 2 }}>
            <AlertTriangle size={16} color={colors.red500} />
          </View>
          <Text className="flex-1 text-sm text-red-700">{error}</Text>
        </View>
      ) : !usage ? (
        <View className="items-center py-16">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : empty ? (
        <View className="items-center rounded-3xl border border-amber-100 bg-amber-50 p-8">
          <NekoIllustration name="ok" height={112} />
          <Text className="mt-4 text-center text-base font-bold text-neutral-900">
            No usaste NekoAI en los {rangeLabel(usage.days)}
          </Text>
          <Text className="mt-1 text-center text-sm text-neutral-600">
            Pídele que anote un gasto, que lea tu estado de cuenta o llámalo. Aquí verás en qué usas NekoAI.
          </Text>
          <DarkButton className="mt-5" onPress={() => router.push('/asistente')}>
            Hablar con NekoAI
          </DarkButton>
        </View>
      ) : (
        <View className={`gap-6 ${loading ? 'opacity-60' : ''}`}>
          {isFree ? (
            <View className="gap-3">
              <StatTile
                Icon={USAGE_ACTIONS.ChatMessage.Icon}
                label="Mensajes y notas de voz"
                value={formatCredits(quantityOf('ChatMessage', 'AudioMessage'))}
                hint={inRange}
              />
              <StatTile Icon={USAGE_ACTIONS.DocumentRead.Icon} label="Documentos leídos" value={formatCredits(quantityOf('DocumentRead'))} hint={inRange} />
              <StatTile Icon={USAGE_ACTIONS.VoiceMinute.Icon} label="Llamadas" value={`${formatCredits(quantityOf('VoiceMinute'))} min`} hint={inRange} />
            </View>
          ) : (
            <View className="gap-3">
              <StatTile Icon={Sparkles} label="Créditos usados" value={formatCredits(usage.totalCredits)} hint={inRange} />
              <StatTile
                Icon={CalendarDays}
                label="Promedio al día"
                value={formatCredits(average)}
                hint={`De ${formatCredits(usage.dailyCredits)} que te da tu plan cada día`}
              />
              {top && (
                <StatTile
                  Icon={USAGE_ACTIONS[top.action].Icon}
                  label="Lo que más usas"
                  value={USAGE_ACTIONS[top.action].label}
                  hint={`${Math.round((top.credits / usage.totalCredits) * 100)}% de tus créditos`}
                />
              )}
            </View>
          )}

          <UsageByActionChart usage={usage} />
          {!isFree && <DailyUsageChart usage={usage} />}
        </View>
      )}

      <Pressable onPress={() => router.push('/planes')} accessibilityRole="link">
        <Text className="text-xs text-neutral-500">
          {isFree
            ? 'En Gratis, los mensajes se renuevan cada día y los documentos y la llamada cada lunes. ¿Necesitas más? '
            : 'Los créditos se recargan cada día a medianoche y no se acumulan. ¿Necesitas más? '}
          <Text className="font-bold text-neutral-900 underline">Ver planes</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}
