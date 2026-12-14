import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  CreditCard,
  PiggyBank,
  RefreshCw,
  Timer,
  TrendingUp,
  Waves,
} from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { confirmPendingIncome } from '../../services/incomesService';
import { formatGuideDate, monthLabel, type SpendingGuide } from '../../services/guideService';
import { colors, warmCardGradient } from '../ui/theme';
import { Gradient } from '../ui/Gradient';
import { NekoPeek } from '../brand/Brand';

/** Cuánto se asoma Neko sobre la tarjeta principal. */
const PEEK = 58;

/** Rayita tricolor de la marca (como en los widgets). */
function BrandBar() {
  return (
    <Gradient
      colors={[colors.red500, colors.yellow400, colors.green500]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ width: 22, height: 4, borderRadius: 2 }}
    />
  );
}

interface Props {
  guide: SpendingGuide;
  /** Vuelve a pedir la guía (después de "Ya lo recibí"). */
  onChanged: () => void;
}

const HEALTH = {
  Healthy: { label: 'Saludable', bar: 'bg-green-500', badge: 'bg-green-100', badgeText: 'text-green-700', hint: 'Usas una parte baja de tu cupo.' },
  Warning: { label: 'Precaución', bar: 'bg-yellow-400', badge: 'bg-yellow-100', badgeText: 'text-yellow-800', hint: 'Usas más del 30% de tu cupo: tu historial lo nota.' },
  Danger: { label: 'Riesgo', bar: 'bg-red-500', badge: 'bg-red-100', badgeText: 'text-red-700', hint: 'Usas más del 60% de tu cupo: intenta bajarlo.' },
} as const;

function Card({ children }: { children: ReactNode }) {
  return <View className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">{children}</View>;
}

function CardTitle({ icon, box, title }: { icon: ReactNode; box: string; title: string }) {
  return (
    <View className="mb-3 flex-row items-center gap-2">
      <View className={`h-8 w-8 items-center justify-center rounded-lg ${box}`}>{icon}</View>
      <Text className="font-bold text-neutral-900">{title}</Text>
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
 * v2: inicio nuevo. Los números ("Te quedan", "Cuando llegue tu sueldo" y "Te recomendamos no gastar más de")
 * en una tarjeta cálida con Neko asomándose, y el desglose "¿Por qué este número?" para que el cálculo se
 * entienda, no solo se lea.
 */
export default function SpendingGuideHome({ guide, onChanged }: Props) {
  const [showWhy, setShowWhy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const { period } = guide;
  const untilText = period.isCalendarMonth ? 'hasta fin de mes' : 'hasta tu próximo sueldo';
  const health = HEALTH[guide.credit.status] ?? HEALTH.Healthy;
  const utilization = Math.min(Math.max(guide.credit.utilizationPct, 0), 100);

  const staleAccounts = guide.accounts.filter((a) => a.freshness.status === 'stale');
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
      ? { box: 'bg-red-50 border-red-200', iconBox: 'bg-red-100', icon: colors.red600, title: 'text-red-800', amount: 'text-red-600', text: 'text-red-800/80' }
      : guide.isInDeficit
        ? { box: 'bg-amber-50 border-amber-200', iconBox: 'bg-amber-100', icon: colors.amber700, title: 'text-amber-900', amount: 'text-amber-700', text: 'text-amber-900/80' }
        : { box: 'bg-green-50 border-green-200', iconBox: 'bg-green-100', icon: colors.green700, title: 'text-green-900', amount: 'text-green-700', text: 'text-green-900/80' };

  return (
    <View className="gap-4" accessibilityLabel="Guía de gasto">
      {/* 0. ¿Llegó tu sueldo? */}
      {period.primaryIncomeOverdue && period.primaryIncomePendingTransactionId && (
        <View className="gap-3 rounded-2xl border border-yellow-200 bg-yellow-50 p-4">
          <Text className="text-sm text-yellow-900">
            <Text className="font-bold">¿Llegó tu {period.primaryIncomeName ?? 'sueldo'}?</Text> Lo esperábamos el{' '}
            {formatGuideDate(period.end)}. Cuando lo marques, empieza tu periodo nuevo.
          </Text>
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

      {/* 1. Los números, en una tarjeta cálida con Neko asomándose por arriba */}
      <View style={{ paddingTop: PEEK }}>
        {/* Neko va detrás: la tarjeta le tapa el corte de abajo */}
        <NekoPeek
          name={guide.isInDeficit ? 'docs' : 'wave'}
          height={PEEK + 14}
          style={{ position: 'absolute', top: 0, right: 26 }}
        />
        <Gradient
          colors={warmCardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.nekoLine, padding: 20 }}
        >
          {/* Te quedan */}
          <View className="flex-row items-center gap-2">
            <BrandBar />
            <Text className="text-sm font-semibold text-neko-muted">Te quedan {untilText}</Text>
          </View>
          <Text
            className={`mt-1 text-4xl font-black ${guide.isInDeficit ? 'text-red-600' : 'text-neko-ink'}`}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatCLP(guide.remaining)}
          </Text>
          <View className="mt-1.5 flex-row items-center gap-1.5">
            <CalendarClock size={14} color={colors.nekoMuted} />
            <Text className="flex-1 text-xs text-neko-muted">
              {period.isCalendarMonth
                ? `Faltan ${daysText(period.daysLeft)} para fin de mes`
                : `${period.primaryIncomeName ?? 'Tu sueldo'} llega el ${formatGuideDate(period.end)} · faltan ${daysText(period.daysLeft)}`}
            </Text>
          </View>

          {/* "Cuando llegue tu sueldo": hoy puedes estar en rojo y aun así cerrar en 0 con tu próximo pago.
              Es el segundo número más importante: va grande, justo debajo del primero. */}
          {hasNextIncome && (
            <View className={`mt-4 rounded-2xl border px-4 py-3.5 ${nextIncomeTone.box}`}>
              <View className="flex-row items-center gap-2">
                <View className={`h-7 w-7 items-center justify-center rounded-lg ${nextIncomeTone.iconBox}`}>
                  <Waves size={15} color={nextIncomeTone.icon} />
                </View>
                <Text className={`flex-1 text-sm font-bold ${nextIncomeTone.title}`}>
                  {guide.nextSalaryAmount > 0
                    ? `Cuando llegue tu ${salaryName}${afterDate ? ` · ${formatGuideDate(afterDate)}` : ''}`
                    : `Cuando lleguen tus ingresos${afterDate ? ` · ${formatGuideDate(afterDate)}` : ''}`}
                </Text>
              </View>
              <View className="mt-1.5 flex-row items-baseline gap-1.5">
                {guide.afterNextIncome >= 0 && <Text className={`text-sm font-semibold ${nextIncomeTone.title}`}>quedas en</Text>}
                <Text className={`text-3xl font-black ${nextIncomeTone.amount}`} numberOfLines={1} adjustsFontSizeToFit>
                  {formatCLP(guide.afterNextIncome)}
                </Text>
              </View>
              <Text className={`mt-1 text-xs leading-relaxed ${nextIncomeTone.text}`}>
                {guide.afterNextIncome < 0
                  ? `Ni con lo que te llega alcanza para todo lo que debes: te faltarían ${formatCLP(-guide.afterNextIncome)}. Revisa qué gasto puedes pausar o qué pago puedes mover.`
                  : guide.isInDeficit
                    ? `Hoy te faltan ${formatCLP(-guide.remaining)}, pero con lo que te llega alcanzas a pagar todo y partes el próximo periodo con ${formatCLP(guide.afterNextIncome)}. Mientras tanto, evita gastos que no sean esenciales.`
                    : `Con lo que te queda más lo que te llega, partes el próximo periodo con ${formatCLP(guide.afterNextIncome)} (antes de sus propios gastos).`}
              </Text>
            </View>
          )}

          {/* Máximo al día, sobre la moneda amarilla */}
          <View className="mt-5 border-t border-neko-line pt-4">
            <Text className="text-sm font-semibold text-neko-muted">Te recomendamos no gastar más de</Text>
            <View className="mt-1.5 flex-row items-baseline gap-1 self-start rounded-2xl bg-neko-coin-soft px-3 py-1">
              <Text className="text-3xl font-black text-neko-ink">{formatCLP(guide.dailyRecommended)}</Text>
              <Text className="text-base font-bold text-neko-muted">al día</Text>
            </View>
            <Text className="mt-2 text-xs text-neko-muted">
              {guide.isInDeficit
                ? 'Lo que debes pagar supera tu dinero disponible: evita gastos no esenciales hasta tu próximo ingreso.'
                : 'Así llegas tranquilo a tu próximo ingreso, con todo lo que debes pagar ya apartado.'}
            </Text>
          </View>

          {staleAccounts.length > 0 && guide.oldestDataDate && (
            <View className="mt-4 gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
              <Text className="text-xs text-red-700">
                Calculado con datos del {formatGuideDate(guide.oldestDataDate)} en {staleAccounts.map((a) => a.name).join(', ')}.
                Actualízalas para que el número sea real.
              </Text>
              <Pressable onPress={() => router.push('/tarjetas')} className="flex-row items-center gap-1 self-start" hitSlop={6}>
                <RefreshCw size={14} color={colors.red700} />
                <Text className="text-xs font-bold text-red-700 underline">Actualizar</Text>
              </Pressable>
            </View>
          )}

          <Pressable
            onPress={() => setShowWhy((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showWhy }}
            className="mt-4 flex-row items-center gap-2 self-start"
            hitSlop={6}
          >
            <CircleHelp size={16} color={colors.nekoInk} />
            <Text className="text-sm font-bold text-neko-ink">¿Por qué este número?</Text>
            {showWhy ? <ChevronUp size={16} color={colors.nekoInk} /> : <ChevronDown size={16} color={colors.nekoInk} />}
          </Pressable>

          {/* 2. El desglose */}
          {showWhy && (
            <View className="mt-3 gap-3 rounded-2xl border border-neko-line bg-white/80 p-4">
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
        <Card>
          <CardTitle icon={<Timer size={16} color={colors.red500} />} box="bg-red-100" title="Tus cuotas" />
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
                  <View className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-100">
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
        <Card>
          <CardTitle icon={<TrendingUp size={16} color={colors.green600} />} box="bg-green-100" title="Por recibir" />
          {guide.pendingIncomes.map((p, i) => (
            <View
              key={`${p.kind}-${p.transactionId ?? p.chequeId ?? i}`}
              className={`flex-row justify-between gap-3 py-2 ${i > 0 ? 'border-t border-neutral-100' : ''}`}
            >
              <View className="min-w-0 flex-1">
                <Text className="text-sm font-bold text-neutral-900" numberOfLines={1}>
                  {p.description}
                </Text>
                <Text className={`text-xs ${p.isOverdue ? 'text-red-500' : 'text-neutral-500'}`}>
                  {p.isOverdue ? 'Esperado el' : 'El'} {formatGuideDate(p.expectedDate)}
                </Text>
              </View>
              <Text className="text-sm font-black text-green-600">+{formatCLP(p.amount)}</Text>
            </View>
          ))}
          <Text className="mt-2 text-xs text-neutral-400">
            No los sumamos a "Te quedan" hasta que lleguen; sí a "Cuando llegue tu sueldo". Márcalos con "Ya lo recibí".
          </Text>
        </Card>
      )}

      {/* 5. Crédito */}
      {guide.credit.totalLimit > 0 && (
        <Card>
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
            className="h-2.5 overflow-hidden rounded-full bg-neutral-100"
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
            <Row label="Cupo disponible" value={formatCLP(guide.credit.available)} />
          </View>
          <Text className="mt-2 text-[11px] text-neutral-400">El cupo disponible no es plata tuya: es lo que el banco te presta.</Text>
        </Card>
      )}

      {/* 6. Ahorro y patrimonio */}
      <Card>
        <CardTitle icon={<PiggyBank size={16} color={colors.blue600} />} box="bg-blue-100" title="Tu patrimonio" />
        <Text className={`text-2xl font-black ${guide.netWorth < 0 ? 'text-red-500' : 'text-neutral-900'}`}>
          {formatCLP(guide.netWorth)}
        </Text>
        <Text className="mt-1 text-xs text-neutral-500">Lo que tienes (dinero y ahorro) menos lo que debes.</Text>
        <View className="mt-3 gap-1">
          <Row label="Ahorro" value={formatCLP(guide.savingsTotal)} valueClass="font-bold text-blue-600" />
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
        <Card>
          <View className="mb-2 flex-row items-center justify-between gap-3">
            <Text className="font-bold text-neutral-900">Revisa tus cuentas</Text>
            <Pressable onPress={() => router.push('/tarjetas')} hitSlop={6}>
              <Text className="text-sm font-bold text-neutral-700">Ir a cuentas</Text>
            </Pressable>
          </View>
          {attentionAccounts.map((a, i) => (
            <View key={a.accountId} className={`flex-row items-start gap-3 py-2 ${i > 0 ? 'border-t border-neutral-100' : ''}`}>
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
