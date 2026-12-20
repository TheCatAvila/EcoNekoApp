import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  CreditCard,
  PiggyBank,
  RefreshCw,
  Timer,
  TrendingUp,
  Wallet,
  Waves,
  type LucideIcon,
} from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { confirmPendingIncome } from '../../services/incomesService';
import { formatGuideDate, monthLabel, type SpendingGuide } from '../../services/guideService';
import { colors } from '../ui/theme';
import { Gradient } from '../ui/Gradient';
import { NekoFace, NekoIllustration, NekoPeek } from '../brand/Brand';

interface Props {
  guide: SpendingGuide;
  /** Vuelve a pedir la guía (después de "Ya lo recibí"). */
  onChanged: () => void;
  /** Para bajar al desglose cuando se toca "¿Por qué?" (y()= posición dentro del contenedor del inicio). */
  onRevealWhy?: (y: number) => void;
}

/*
 * Colores de la marca (el gato calico + el collar): verde = plata que te queda / vas bien, moneda = lo diario,
 * rojo = alerta o deuda, ámbar = cuidado. Cada tarjeta lleva una franja de su color arriba y un degradé suave,
 * para que el inicio no se vea todo blanco sin perder lo legible (igual que la web).
 */
type Tone = 'green' | 'coin' | 'amber' | 'red';

const TONES: Record<Tone, { from: string; border: string; stripe: string; chip: string; icon: string }> = {
  green: { from: colors.emerald50, border: colors.emerald100, stripe: colors.emerald500, chip: 'bg-emerald-100', icon: colors.emerald700 },
  coin: { from: colors.yellow50, border: colors.yellow100, stripe: colors.nekoCoin, chip: 'bg-yellow-100', icon: colors.amber700 },
  amber: { from: colors.amber50, border: colors.amber100, stripe: colors.amber400, chip: 'bg-amber-100', icon: colors.amber700 },
  red: { from: colors.red50, border: colors.red100, stripe: colors.red500, chip: 'bg-red-100', icon: colors.red600 },
};

const HEALTH = {
  Healthy: { label: 'Saludable', tone: 'green', bar: 'bg-emerald-500', badge: 'bg-emerald-100', badgeText: 'text-emerald-700', hint: 'Usas una parte baja de tu cupo.' },
  Warning: { label: 'Precaución', tone: 'coin', bar: 'bg-yellow-400', badge: 'bg-yellow-100', badgeText: 'text-yellow-800', hint: 'Usas más del 30% de tu cupo: tu historial lo nota.' },
  Danger: { label: 'Riesgo', tone: 'red', bar: 'bg-red-500', badge: 'bg-red-100', badgeText: 'text-red-700', hint: 'Usas más del 60% de tu cupo: intenta bajarlo.' },
} as const;

/** Tarjeta con la franja y el degradé de su color. */
function Card({ children, tone }: { children: ReactNode; tone: Tone }) {
  const t = TONES[tone];
  return (
    <Gradient
      colors={[t.from, colors.white, colors.white]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 20, overflow: 'hidden' }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: t.stripe }} />
      {children}
    </Gradient>
  );
}

/** Ícono del título de una tarjeta, con el color de la tarjeta. */
function CardTitle({ tone, Icon, title }: { tone: Tone; Icon: LucideIcon; title: string }) {
  return (
    <View className="mb-3 flex-row items-center gap-2">
      <View className={`h-8 w-8 items-center justify-center rounded-lg ${TONES[tone].chip}`}>
        <Icon size={16} color={TONES[tone].icon} />
      </View>
      <Text className="font-bold text-neutral-900">{title}</Text>
    </View>
  );
}

/**
 * Tarjeta de un número, compacta: las tres van en una sola fila (como en la web), así el inicio no se come la
 * primera vista. Ícono arriba, etiqueta (hasta 2 líneas), monto que se achica si no cabe y una pista corta.
 */
function StatCard({
  label,
  value,
  hint,
  Icon,
  tone,
  valueClass = 'text-neutral-900',
  badge,
}: {
  label: string;
  value: string;
  hint: string;
  Icon: LucideIcon;
  tone: Tone;
  valueClass?: string;
  badge?: ReactNode;
}) {
  const t = TONES[tone];
  return (
    <View className="flex-1" accessible accessibilityLabel={`${label}: ${value}. ${hint}`}>
      <Gradient
        colors={[t.from, colors.white, colors.white]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flex: 1,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: t.border,
          paddingHorizontal: 10,
          paddingTop: 12,
          paddingBottom: 10,
          overflow: 'hidden',
        }}
      >
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 3, backgroundColor: t.stripe }} />
        <View className={`h-6 w-6 items-center justify-center rounded-lg ${t.chip}`}>
          <Icon size={13} color={t.icon} />
        </View>
        {/* Alto fijo de 2 líneas: así los montos de las tres tarjetas quedan a la misma altura */}
        <Text
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          className="mt-1.5 text-[11px] font-semibold leading-[14px] text-neutral-600"
          style={{ height: 28 }}
        >
          {label}
        </Text>
        <Text
          className={`text-lg font-bold ${valueClass}`}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {value}
        </Text>
        <Text numberOfLines={2} className="mt-0.5 text-[10px] leading-[13px] text-neutral-500">
          {hint}
        </Text>
        {badge && <View className="mt-1">{badge}</View>}
      </Gradient>
    </View>
  );
}

function Row({ label, value, valueClass = 'font-bold text-neutral-900' }: { label: string; value: string; valueClass?: string }) {
  return (
    <View className="flex-row justify-between">
      <Text className="text-sm text-neutral-500">{label}</Text>
      <Text className={`text-sm ${valueClass}`}>{value}</Text>
    </View>
  );
}

const daysText = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

/**
 * v2: inicio. Los números ("Te quedan", "Máximo al día" y "Cuando llegue tu sueldo") en tarjetas sobrias con su
 * color, lo que Neko opina en una línea (en la web lo dice el asistente flotante; en la app no hay globo, así que
 * va aquí) y el desglose "¿Por qué este número?" en su propia tarjeta, para que el cálculo se entienda.
 */
export default function SpendingGuideHome({ guide, onChanged, onRevealWhy }: Props) {
  const [showWhy, setShowWhy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const whyY = useRef(0);

  const { period } = guide;
  const health = HEALTH[guide.credit.status] ?? HEALTH.Healthy;
  const utilization = Math.min(Math.max(guide.credit.utilizationPct, 0), 100);

  const staleAccounts = guide.accounts.filter((a) => a.freshness.status === 'stale');
  // v2.1: "Te quedan" es la liquidez de hoy; "Cuando llegue tu sueldo" muestra con cuánto partes el periodo siguiente
  const salaryName = period.primaryIncomeName ?? 'sueldo';
  const hasNextIncome = guide.nextSalaryAmount > 0 || guide.pendingIncomesTotal > 0;
  const afterDate = guide.afterNextIncomeDate;
  const attentionAccounts = guide.accounts.filter((a) => a.freshness.status !== 'fresh');
  const maxUpcoming = Math.max(...guide.installments.upcoming.map((u) => u.amount), 1);

  const handleIncomeArrived = async () => {
    if (!period.primaryIncomePendingTransactionId) return;
    setConfirming(true);
    try {
      await confirmPendingIncome(period.primaryIncomePendingTransactionId);
      onChanged();
    } catch {
      Alert.alert('No se pudo marcar', 'No se pudo marcar el ingreso como recibido. Inténtalo nuevamente.');
    } finally {
      setConfirming(false);
    }
  };

  // Rojo: ni con el sueldo alcanza · Ámbar: hoy en rojo, pero el sueldo lo arregla · Verde: todo bien
  const nextIncomeTone =
    guide.afterNextIncome < 0
      ? { tone: 'red' as const, amount: 'text-red-600', dot: 'bg-red-500', label: 'No alcanza' }
      : guide.isInDeficit
        ? { tone: 'amber' as const, amount: 'text-amber-600', dot: 'bg-amber-500', label: 'Te recuperas' }
        : { tone: 'green' as const, amount: 'text-emerald-600', dot: 'bg-emerald-500', label: 'Vas bien' };

  // Lo que Neko opina de estos números (mismos textos que el globo del asistente en la web)
  const neko =
    hasNextIncome && guide.afterNextIncome < 0
      ? {
          tone: 'red' as const,
          title: 'Ojo: no alcanza',
          text: `Ni con lo que te llega alcanza para todo lo que debes: te faltarían ${formatCLP(-guide.afterNextIncome)}. Revisa qué gasto puedes pausar o qué pago puedes mover.`,
        }
      : guide.isInDeficit
        ? hasNextIncome
          ? {
              tone: 'amber' as const,
              title: 'Hoy vas en rojo',
              text: `Hoy te faltan ${formatCLP(-guide.remaining)}, pero con lo que te llega pagas todo y partes el próximo periodo con ${formatCLP(guide.afterNextIncome)}. Mientras tanto, solo lo esencial.`,
            }
          : {
              tone: 'red' as const,
              title: 'Solo lo esencial',
              text: 'Lo que debes pagar supera tu dinero disponible: evita gastos no esenciales hasta tu próximo ingreso.',
            }
        : {
            tone: 'green' as const,
            title: 'Vas bien',
            text: `Con ${formatCLP(guide.dailyRecommended)} al día llegas tranquilo a tu próximo ingreso, con todo lo que debes ya apartado.`,
          };

  const revealWhy = () => {
    setShowWhy(true);
    onRevealWhy?.(whyY.current);
  };

  return (
    <View className="gap-4" accessibilityLabel="Guía de gasto">
      {/* 0. ¿Llegó tu sueldo? */}
      {period.primaryIncomeOverdue && period.primaryIncomePendingTransactionId && (
        <View className="gap-3 rounded-2xl border border-yellow-200 bg-yellow-50 p-4">
          <View className="flex-row items-center gap-3">
            <NekoFace size={44} style={{ borderWidth: 2, borderColor: colors.yellow100 }} />
            <Text className="flex-1 text-sm text-yellow-900">
              <Text className="font-bold">¿Llegó tu {period.primaryIncomeName ?? 'sueldo'}?</Text> Lo esperábamos el{' '}
              {formatGuideDate(period.end)}. Cuando lo marques, empieza tu periodo nuevo.
            </Text>
          </View>
          <Pressable
            onPress={handleIncomeArrived}
            disabled={confirming}
            accessibilityRole="button"
            className={`flex-row items-center justify-center gap-2 self-start rounded-xl bg-yellow-400 px-4 py-2 active:bg-yellow-500 ${
              confirming ? 'opacity-60' : ''
            }`}
          >
            {confirming && <ActivityIndicator size="small" color={colors.neutral900} />}
            <Text className="text-sm font-bold text-neutral-900">Ya lo recibí</Text>
          </Pressable>
        </View>
      )}

      {/* 1. Los números, en una sola fila de tarjetas compactas (como en la web) */}
      <View className="flex-row items-stretch gap-2">
        <StatCard
          label="Te quedan"
          value={formatCLP(guide.remaining)}
          valueClass={guide.isInDeficit ? 'text-red-600' : 'text-emerald-700'}
          tone={guide.isInDeficit ? 'red' : 'green'}
          Icon={Wallet}
          hint={
            period.isCalendarMonth
              ? `Hasta fin de mes · faltan ${daysText(period.daysLeft)}`
              : `Hasta tu ${salaryName} · faltan ${daysText(period.daysLeft)}`
          }
        />
        <StatCard
          label="Máximo al día"
          value={formatCLP(guide.dailyRecommended)}
          tone={guide.isInDeficit ? 'amber' : 'coin'}
          Icon={CalendarClock}
          hint={guide.isInDeficit ? 'Solo lo esencial por ahora' : 'Para llegar tranquilo a tu ingreso'}
        />
        {hasNextIncome && (
          <StatCard
            label={guide.nextSalaryAmount > 0 ? `Cuando llegue tu ${salaryName}` : 'Cuando lleguen tus ingresos'}
            value={formatCLP(guide.afterNextIncome)}
            valueClass={nextIncomeTone.amount}
            tone={nextIncomeTone.tone}
            Icon={Waves}
            hint={afterDate ? `El ${formatGuideDate(afterDate)}` : 'Con lo que te llega'}
            badge={
              <View className="flex-row items-center gap-1">
                <View className={`h-1.5 w-1.5 rounded-full ${nextIncomeTone.dot}`} />
                <Text numberOfLines={1} className={`text-[10px] font-semibold ${nextIncomeTone.amount}`}>
                  {nextIncomeTone.label}
                </Text>
              </View>
            }
          />
        )}
      </View>

      {/* Lo que Neko opina de esos números, en una línea, con "¿Por qué?" que abre el desglose */}
      <View
        className="flex-row items-start gap-3 rounded-2xl border bg-white px-4 py-3 shadow-sm"
        style={{ borderColor: TONES[neko.tone].border }}
      >
        <NekoFace size={36} style={{ borderWidth: 1, borderColor: colors.neutral200 }} />
        <View className="flex-1">
          <Text className="text-sm leading-relaxed text-neutral-600">
            <Text className="font-semibold text-neutral-900">{neko.title}. </Text>
            {neko.text}
          </Text>
          <Pressable onPress={revealWhy} hitSlop={6} className="mt-1 self-start" accessibilityRole="button">
            <Text className="text-xs font-bold text-red-600">¿Por qué?</Text>
          </Pressable>
        </View>
      </View>

      {/* Saldos viejos: Neko revisando la cuenta */}
      {staleAccounts.length > 0 && guide.oldestDataDate && (
        <Gradient
          colors={[colors.red50, colors.white]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.red100, paddingHorizontal: 16, paddingTop: 12, overflow: 'hidden' }}
        >
          <View className="flex-row items-end gap-3">
            <NekoPeek name="docs" height={48} />
            <View className="flex-1 gap-2 pb-3">
              <Text className="text-xs text-neutral-500">
                <Text className="text-sm font-semibold text-red-600">Neko encontró saldos viejos{'\n'}</Text>
                Calculado con datos del {formatGuideDate(guide.oldestDataDate)} en {staleAccounts.map((a) => a.name).join(', ')}.
                Actualízalas para que el número sea real.
              </Text>
              <Pressable onPress={() => router.push('/tarjetas')} className="flex-row items-center gap-1 self-start" hitSlop={6}>
                <RefreshCw size={14} color={colors.neutral900} />
                <Text className="text-xs font-semibold text-neutral-900 underline">Actualizar</Text>
              </Pressable>
            </View>
          </View>
        </Gradient>
      )}

      {/* 2. El desglose, en su tarjeta: Neko muestra la cuenta */}
      <View
        onLayout={(e) => {
          whyY.current = e.nativeEvent.layout.y;
        }}
      >
        <Gradient
          colors={[colors.nekoCream, colors.white, colors.nekoLime]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.nekoLine, padding: 16 }}
        >
          <Pressable
            onPress={() => setShowWhy((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showWhy }}
            className="flex-row items-center gap-3"
          >
            <NekoIllustration name="documentos" height={40} />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-neutral-900">¿Por qué este número?</Text>
              <Text className="text-xs text-neutral-500">Neko te muestra la cuenta, paso a paso.</Text>
            </View>
            <View
              className="h-7 w-7 items-center justify-center rounded-full border border-neko-line bg-white/80"
              style={{ transform: [{ rotate: showWhy ? '180deg' : '0deg' }] }}
            >
              <ChevronDown size={16} color={colors.nekoMuted} />
            </View>
          </Pressable>

          {showWhy && (
            <View className="mt-4 gap-3 border-t border-neko-line pt-4">
              <View>
                <View className="flex-row justify-between">
                  <Text className="text-sm font-bold text-neko-ink">Tienes</Text>
                  <Text className="text-sm font-bold text-neko-ink">{formatCLP(guide.availableMoney)}</Text>
                </View>
                <View className="mt-1 gap-0.5">
                  {guide.moneyAccounts.map((a) => (
                    <View key={a.accountId} className="flex-row justify-between">
                      <Text className="text-xs text-neko-muted">{a.name}</Text>
                      <Text className="text-xs text-neko-muted">
                        {a.isEstimate ? '~' : ''}
                        {formatCLP(a.balance)}
                      </Text>
                    </View>
                  ))}
                  {guide.moneyAccounts.length === 0 && (
                    <Text className="text-xs text-neko-muted">Aún no agregas cuentas de dinero.</Text>
                  )}
                </View>
                {guide.moneyAccounts.some((a) => a.isEstimate) && (
                  <Text className="mt-1 text-[11px] text-neutral-500">
                    ~ = estimado con los gastos que anotaste desde tu última actualización.
                  </Text>
                )}
              </View>

              {guide.deductions.length > 0 && (
                <View className="gap-2 border-t border-neko-line pt-3">
                  {guide.deductions.map((d, i) => (
                    <View key={`${d.kind}-${d.accountId ?? i}-${i}`}>
                      <View className="flex-row justify-between gap-3">
                        <Text className={`flex-1 text-sm ${d.isOverdue ? 'font-bold text-red-600' : 'text-neko-ink'}`}>
                          − {d.label}
                          {d.isOverdue ? ' (vencido)' : ''}
                          {!period.isCalendarMonth && d.dueDate && d.dueDate >= period.end && (
                            <Text className="text-xs font-normal text-neko-muted"> · vence después de tu {salaryName}</Text>
                          )}
                        </Text>
                        <Text className="text-sm font-bold text-neko-ink">{formatCLP(d.amount)}</Text>
                      </View>
                      <Text className="mt-0.5 text-xs text-neko-muted">{d.explanation}</Text>
                    </View>
                  ))}
                </View>
              )}

              <View className="gap-1 border-t border-neko-line pt-3">
                <View className="flex-row justify-between">
                  <Text className="text-sm font-bold text-neko-ink">Te quedan</Text>
                  <Text className={`text-sm font-bold ${guide.isInDeficit ? 'text-red-600' : 'text-neko-ink'}`}>
                    {formatCLP(guide.remaining)}
                  </Text>
                </View>
                {!guide.isInDeficit && (
                  <Text className="text-xs text-neko-muted">
                    {formatCLP(guide.remaining)} ÷ {daysText(period.daysLeft)} = {formatCLP(guide.dailyRecommended)} al día.
                  </Text>
                )}
              </View>

              {hasNextIncome && (
                <View className="gap-1 border-t border-neko-line pt-3">
                  {guide.pendingIncomes.map((p, i) => (
                    <View key={`in-${p.kind}-${p.transactionId ?? p.chequeId ?? i}`} className="flex-row justify-between gap-3">
                      <Text className="flex-1 text-sm text-green-700">
                        + {p.description}
                        <Text className="text-xs text-neko-muted">
                          {' '}
                          · {p.isOverdue ? 'esperado el' : 'el'} {formatGuideDate(p.expectedDate)}
                        </Text>
                      </Text>
                      <Text className="text-sm font-bold text-green-700">{formatCLP(p.amount)}</Text>
                    </View>
                  ))}
                  {guide.nextSalaryAmount > 0 && (
                    <View className="flex-row justify-between gap-3">
                      <Text className="flex-1 text-sm text-green-700">
                        + Tu {salaryName}
                        <Text className="text-xs text-neko-muted"> · el {formatGuideDate(period.end)}</Text>
                      </Text>
                      <Text className="text-sm font-bold text-green-700">{formatCLP(guide.nextSalaryAmount)}</Text>
                    </View>
                  )}
                  <View className="flex-row justify-between pt-1">
                    <Text className="text-sm font-bold text-neko-ink">Cuando llegue, quedas en</Text>
                    <Text className={`text-sm font-bold ${guide.afterNextIncome < 0 ? 'text-red-600' : 'text-neko-ink'}`}>
                      {formatCLP(guide.afterNextIncome)}
                    </Text>
                  </View>
                  <Text className="text-xs text-neko-muted">
                    "Te quedan" no cuenta plata que todavía no llega. Esta línea sí: es con cuánto partes el próximo periodo
                    después de pagar todo.
                  </Text>
                </View>
              )}
            </View>
          )}
        </Gradient>
      </View>

      {/* 3. Cuotas: lo que ya está comprometido */}
      {(guide.installments.nextStatementTotal > 0 || guide.installments.upcomingTotal > 0) && (
        <Card tone="red">
          <CardTitle tone="red" Icon={Timer} title="Tus cuotas" />
          {guide.installments.nextStatementTotal > 0 && (
            <Text className="text-sm text-neutral-600">
              En tu próximo estado de cuenta vienen{' '}
              <Text className="font-bold text-neutral-900">{formatCLP(guide.installments.nextStatementTotal)}</Text> en
              cuotas. Ya los apartamos de lo que te queda.
            </Text>
          )}
          {!!guide.installments.alert && (
            <View className="mt-2 flex-row items-start gap-1.5">
              <AlertTriangle size={16} color={colors.red600} />
              <Text className="flex-1 text-sm font-medium text-red-600">{guide.installments.alert}</Text>
            </View>
          )}
          {guide.installments.upcoming.length > 0 && (
            <View className="mt-3 gap-1.5">
              {guide.installments.upcoming.map((u) => (
                <View key={`${u.year}-${u.month}`} className="flex-row items-center gap-3">
                  <Text className="w-20 text-xs capitalize text-neutral-500">{monthLabel(u.month)}</Text>
                  <View className="h-2 flex-1 overflow-hidden rounded-full bg-red-100/70">
                    <View
                      className="h-full rounded-full bg-red-400"
                      style={{ width: `${Math.max(6, (u.amount / maxUpcoming) * 100)}%` }}
                    />
                  </View>
                  <Text className="w-24 text-right text-xs font-bold text-neutral-800">{formatCLP(u.amount)}</Text>
                </View>
              ))}
            </View>
          )}
        </Card>
      )}

      {/* 4. Por recibir */}
      {guide.pendingIncomes.length > 0 && (
        <Card tone="green">
          <CardTitle tone="green" Icon={TrendingUp} title="Por recibir" />
          {guide.pendingIncomes.map((p, i) => (
            <View
              key={`${p.kind}-${p.transactionId ?? p.chequeId ?? i}`}
              className={`flex-row justify-between gap-3 py-2 ${i > 0 ? 'border-t border-emerald-100/70' : ''}`}
            >
              <View className="min-w-0 flex-1">
                <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                  {p.description}
                </Text>
                <Text className={`text-xs ${p.isOverdue ? 'text-red-500' : 'text-neutral-500'}`}>
                  {p.isOverdue ? 'Esperado el' : 'El'} {formatGuideDate(p.expectedDate)}
                </Text>
              </View>
              <Text className="text-sm font-black text-emerald-600">+{formatCLP(p.amount)}</Text>
            </View>
          ))}
          <Text className="mt-2 text-xs text-neutral-400">
            No los sumamos a "Te quedan" hasta que lleguen; sí a "Cuando llegue tu sueldo". Márcalos con "Ya lo recibí".
          </Text>
        </Card>
      )}

      {/* 5. Crédito */}
      {guide.credit.totalLimit > 0 && (
        <Card tone={health.tone}>
          <View className="mb-3 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <View className="h-8 w-8 items-center justify-center rounded-lg bg-neutral-900">
                <CreditCard size={16} color={colors.yellow400} />
              </View>
              <Text className="font-bold text-neutral-900">Uso de tu cupo</Text>
            </View>
            <View className={`rounded-lg px-2 py-1 ${health.badge}`}>
              <Text className={`text-xs font-bold ${health.badgeText}`}>{health.label}</Text>
            </View>
          </View>
          <View
            className="h-2.5 overflow-hidden rounded-full border border-neutral-200/70 bg-white"
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: utilization }}
          >
            <View className={`h-full rounded-full ${health.bar}`} style={{ width: `${utilization}%` }} />
          </View>
          <Text className="mt-2 text-xs text-neutral-500">
            {guide.credit.utilizationPct}% usado · {health.hint}
          </Text>
          <View className="mt-3 gap-1">
            <Row label="Cupo usado" value={formatCLP(guide.credit.used)} valueClass="font-bold text-red-500" />
            <Row label="Cupo disponible" value={formatCLP(guide.credit.available)} valueClass="font-bold text-emerald-700" />
          </View>
          <Text className="mt-2 text-[11px] text-neutral-400">El cupo disponible no es plata tuya: es lo que el banco te presta.</Text>
        </Card>
      )}

      {/* 6. Ahorro y patrimonio */}
      <Card tone={guide.netWorth < 0 ? 'red' : 'green'}>
        <CardTitle tone={guide.netWorth < 0 ? 'red' : 'green'} Icon={PiggyBank} title="Tu patrimonio" />
        <Text className={`text-2xl font-black ${guide.netWorth < 0 ? 'text-red-500' : 'text-emerald-700'}`}>
          {formatCLP(guide.netWorth)}
        </Text>
        <Text className="mt-1 text-xs text-neutral-500">Lo que tienes (dinero y ahorro) menos lo que debes.</Text>
        <View className="mt-3 gap-1">
          <Row label="Ahorro" value={formatCLP(guide.savingsTotal)} valueClass="font-bold text-emerald-600" />
          {guide.loanDebt > 0 && (
            <Row label="Créditos de consumo" value={formatCLP(guide.loanDebt)} valueClass="font-bold text-red-500" />
          )}
        </View>
        {guide.savingsTotal === 0 && (
          <Text className="mt-2 text-[11px] text-neutral-400">
            ¿Tienes una cuenta de ahorro o Fintual? Agrégala como "Ahorro": suma a tu patrimonio sin contar como plata para gastar.
          </Text>
        )}
      </Card>

      {/* 7. Cuentas que necesitan atención */}
      {attentionAccounts.length > 0 && (
        <Card tone="amber">
          <View className="mb-2 flex-row items-center justify-between gap-3">
            <Text className="font-bold text-neutral-900">Revisa tus cuentas</Text>
            <Pressable onPress={() => router.push('/tarjetas')} hitSlop={6}>
              <Text className="text-sm font-bold text-neutral-700">Ir a cuentas</Text>
            </Pressable>
          </View>
          {attentionAccounts.map((a, i) => (
            <View key={a.accountId} className={`flex-row items-start gap-3 py-2 ${i > 0 ? 'border-t border-amber-100/70' : ''}`}>
              <View
                className={`mt-1.5 h-2 w-2 rounded-full ${a.freshness.status === 'stale' ? 'bg-red-500' : 'bg-yellow-400'}`}
              />
              <View className="min-w-0 flex-1">
                <Text className="text-sm">
                  <Text className="font-bold text-neutral-900">{a.name}</Text>
                  <Text className="text-neutral-400"> · {a.freshness.label}</Text>
                </Text>
                {!!a.freshness.message && <Text className="text-xs text-neutral-500">{a.freshness.message}</Text>}
              </View>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}
