import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CalendarClock, ChevronDown, CreditCard, PiggyBank, Timer, Wallet, type LucideIcon } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { confirmPendingIncome } from '../../services/incomesService';
import { formatGuideDate, monthLabel, type SpendingGuide } from '../../services/guideService';
import { colors } from '../ui/theme';
import { Gradient } from '../ui/Gradient';
import { NekoFace } from '../brand/Brand';
import NekoHelpButton from '../neko/NekoHelpButton';
import { usePublishNekoMessage } from '../../context/NekoMascotContext';

interface Props {
  guide: SpendingGuide;
  /** Vuelve a pedir la guía (después de "Ya lo recibí"). */
  onChanged: () => void;
  /** Para bajar a la cuenta paso a paso cuando se abre desde Neko (y = posición dentro del contenedor del inicio). */
  onRevealWhy?: (y: number) => void;
}

/*
 * Colores de la marca (el gato calico + el collar): verde = plata que te queda / vas bien, moneda = lo diario,
 * rojo = alerta o deuda, ámbar = cuidado. Cada tarjeta lleva una franja de su color arriba y un degradé suave.
 */
type Tone = 'green' | 'coin' | 'amber' | 'red';

const TONES: Record<Tone, { from: string; border: string; stripe: string; chip: string; icon: string }> = {
  green: { from: colors.emerald50, border: colors.emerald100, stripe: colors.emerald500, chip: 'bg-emerald-100', icon: colors.emerald700 },
  coin: { from: colors.yellow50, border: colors.yellow100, stripe: colors.nekoCoin, chip: 'bg-yellow-100', icon: colors.amber700 },
  amber: { from: colors.amber50, border: colors.amber100, stripe: colors.amber400, chip: 'bg-amber-100', icon: colors.amber700 },
  red: { from: colors.red50, border: colors.red100, stripe: colors.red500, chip: 'bg-red-100', icon: colors.red600 },
};

const HEALTH = {
  Healthy: { label: 'Saludable', tone: 'green', bar: 'bg-emerald-500', badge: 'bg-emerald-100', badgeText: 'text-emerald-700', hint: 'Usas una parte baja de tu cupo: así se ve bien en tu historial.' },
  Warning: { label: 'Precaución', tone: 'coin', bar: 'bg-yellow-400', badge: 'bg-yellow-100', badgeText: 'text-yellow-800', hint: 'Usas más del 30% de tu cupo: tu historial lo nota.' },
  Danger: { label: 'Riesgo', tone: 'red', bar: 'bg-red-500', badge: 'bg-red-100', badgeText: 'text-red-700', hint: 'Usas más del 60% de tu cupo: intenta bajarlo.' },
} as const;

/** Tarjeta con la franja y el degradé de su color. */
function Card({ children, tone, compact }: { children: ReactNode; tone: Tone; compact?: boolean }) {
  const t = TONES[tone];
  return (
    <Gradient
      colors={[t.from, colors.white, colors.white]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ flex: 1, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: compact ? 14 : 18, overflow: 'hidden' }}
    >
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: t.stripe }} />
      {children}
    </Gradient>
  );
}

/** Encabezado de una tarjeta: ícono con su color, título y la ayuda de Neko a la derecha. */
function CardHeader({
  tone,
  Icon,
  title,
  help,
  compact,
}: {
  tone: Tone;
  Icon: LucideIcon;
  title: string;
  help?: ReactNode;
  /** En las tarjetas de media fila: sin ícono y con el título más chico, para que quepa. */
  compact?: boolean;
}) {
  return (
    <View className="mb-2.5 flex-row items-center justify-between gap-2">
      <View className="min-w-0 flex-1 flex-row items-center gap-2">
        {!compact && (
          <View className={`h-7 w-7 items-center justify-center rounded-lg ${TONES[tone].chip}`}>
            <Icon size={15} color={TONES[tone].icon} />
          </View>
        )}
        <Text className={`flex-1 font-bold text-neutral-900 ${compact ? 'text-sm' : ''}`} numberOfLines={1}>
          {title}
        </Text>
      </View>
      {help}
    </View>
  );
}

function Row({ label, value, valueClass = 'font-bold text-neutral-900' }: { label: string; value: string; valueClass?: string }) {
  return (
    <View className="flex-row justify-between gap-2">
      <Text className="text-sm text-neutral-500">{label}</Text>
      <Text className={`text-sm ${valueClass}`}>{value}</Text>
    </View>
  );
}

const daysText = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cuántos meses de cuotas se listan antes de resumir el resto. */
const MAX_INSTALLMENT_ROWS = 4;

/**
 * Inicio (rediseño dic. 2026, igual que la web):
 *   1. Una sola tarjeta con "Te quedan" (hoy) → lo que te llega → "Cuando llegue tu sueldo", y la cuenta paso a paso
 *      plegada adentro.
 *   2. Máximo al día y patrimonio lado a lado; uso del cupo y cuotas debajo.
 * Las explicaciones y advertencias no ocupan espacio fijo: las dice Neko con el botón de ayuda de cada tarjeta. Las
 * cuentas por revisar (y los saldos viejos) van en la campanita de avisos.
 */
export default function SpendingGuideHome({ guide, onChanged, onRevealWhy }: Props) {
  const [showWhy, setShowWhy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const whyY = useRef(0);
  const heroY = useRef(0);

  const { period } = guide;
  const health = HEALTH[guide.credit.status] ?? HEALTH.Healthy;
  const utilization = Math.min(Math.max(guide.credit.utilizationPct, 0), 100);

  // v2.1: "Te quedan" es la liquidez de hoy; "Cuando llegue tu sueldo" muestra con cuánto partes el periodo siguiente
  const salaryName = period.primaryIncomeName ?? 'sueldo';
  const hasNextIncome = guide.nextSalaryAmount > 0 || guide.pendingIncomesTotal > 0;
  const incoming = guide.nextSalaryAmount + guide.pendingIncomesTotal;
  const afterDate = guide.afterNextIncomeDate;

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
      ? { amount: 'text-red-600', pill: 'bg-red-100', pillText: 'text-red-700', dot: 'bg-red-500', label: 'No alcanza' }
      : guide.isInDeficit
        ? { amount: 'text-amber-600', pill: 'bg-amber-100', pillText: 'text-amber-800', dot: 'bg-amber-500', label: 'Te recuperas' }
        : { amount: 'text-emerald-600', pill: 'bg-emerald-100', pillText: 'text-emerald-700', dot: 'bg-emerald-500', label: 'Vas bien' };

  const heroTone: Tone = guide.isInDeficit ? (hasNextIncome && guide.afterNextIncome >= 0 ? 'amber' : 'red') : 'green';

  // Lo que Neko opina de estos números: lo dice el Neko flotante (abajo a la derecha), no la pantalla. Igual que la web.
  const neko: { tone: 'danger' | 'warning' | 'good'; good: boolean; title: string; text: string } =
    hasNextIncome && guide.afterNextIncome < 0
      ? {
          tone: 'danger',
          good: false,
          title: 'Ojo: no alcanza',
          text: `Ni con lo que te llega alcanza para todo lo que debes: te faltarían ${formatCLP(-guide.afterNextIncome)}. Revisa qué gasto puedes pausar o qué pago puedes mover.`,
        }
      : guide.isInDeficit
        ? hasNextIncome
          ? {
              tone: 'warning',
              good: false,
              title: 'Hoy vas en rojo',
              text: `Hoy te faltan ${formatCLP(-guide.remaining)}, pero con lo que te llega pagas todo y partes el próximo periodo con ${formatCLP(guide.afterNextIncome)}. Mientras tanto, solo lo esencial.`,
            }
          : {
              tone: 'danger',
              good: false,
              title: 'Solo lo esencial',
              text: 'Lo que debes pagar supera tu dinero disponible: evita gastos no esenciales hasta tu próximo ingreso.',
            }
        : {
            tone: 'good',
            good: true,
            title: 'Vas bien',
            text: `Con ${formatCLP(guide.dailyRecommended)} al día llegas tranquilo a tu próximo ingreso, con todo lo que debes ya apartado.`,
          };

  const revealWhy = () => {
    setShowWhy(true);
    // Espera a que se dibuje la cuenta para bajar hasta ella
    setTimeout(() => onRevealWhy?.(heroY.current + whyY.current), 50);
  };

  usePublishNekoMessage(
    {
      id: `inicio-${neko.tone}-${neko.text}`,
      tone: neko.tone,
      title: neko.title,
      text: neko.text,
      ctaLabel: 'Ver la cuenta',
      onCtaPress: revealWhy,
    },
    'inicio',
  );

  // "Revisa tus cuentas" y los saldos viejos también los cuenta Neko como aviso (antes estaban en la campanita).
  // Las cuentas viejas (stale) lo hacen un aviso de cuidado; si solo hay "por envejecer", queda tranquilo en el punto.
  const attentionAccounts = guide.accounts.filter((a) => a.freshness.status !== 'fresh');
  const staleAccounts = attentionAccounts.filter((a) => a.freshness.status === 'stale');
  usePublishNekoMessage(
    attentionAccounts.length > 0
      ? {
          id: `inicio-cuentas-${attentionAccounts.map((a) => `${a.accountId}:${a.freshness.status}`).join(',')}`,
          tone: staleAccounts.length > 0 ? 'warning' : 'info',
          order: 1,
          title:
            attentionAccounts.length === 1 ? `Revisa ${attentionAccounts[0].name}` : `Revisa ${attentionAccounts.length} cuentas`,
          text:
            staleAccounts.length > 0 && guide.oldestDataDate
              ? `Tus números usan saldos del ${formatGuideDate(guide.oldestDataDate)}. Actualízalos para que "Te quedan" sea real.`
              : 'Pronto sus saldos van a quedar viejos. Un toque en "Actualizar saldo" y quedan al día.',
          points: attentionAccounts.map((a) => `${a.name}: ${a.freshness.message ?? a.freshness.label.toLowerCase()}`),
          ctaLabel: 'Ir a cuentas',
          onCtaPress: () => router.push('/tarjetas'),
        }
      : null,
    'inicio-cuentas',
  );

  /* ───────────── Cuotas ───────────── */

  const { installments } = guide;
  const installmentsTotal = installments.nextStatementTotal + installments.upcomingTotal;
  const shownUpcoming = installments.upcoming.slice(0, MAX_INSTALLMENT_ROWS);
  const hiddenUpcoming = installments.upcoming.slice(MAX_INSTALLMENT_ROWS);
  const hiddenUpcomingTotal = hiddenUpcoming.reduce((s, u) => s + u.amount, 0);
  const lastInstallment = installments.upcoming[installments.upcoming.length - 1];
  const maxInstallment = Math.max(installments.nextStatementTotal, ...installments.upcoming.map((u) => u.amount), 1);
  const hasInstallments = installmentsTotal > 0;

  const incomingLabel =
    guide.nextSalaryAmount > 0
      ? `Tu ${salaryName}${guide.pendingIncomes.length > 0 ? ` y ${guide.pendingIncomes.length} más` : ''}`
      : `${guide.pendingIncomes.length} ${guide.pendingIncomes.length === 1 ? 'ingreso' : 'ingresos'} por recibir`;

  return (
    <View className="gap-3" accessibilityLabel="Guía de gasto">
      {/* 0. ¿Llegó tu sueldo? (pide una acción, por eso sigue en la pantalla) */}
      {period.primaryIncomeOverdue && period.primaryIncomePendingTransactionId && (
        <View className="gap-3 rounded-2xl border border-yellow-200 bg-yellow-50 p-4">
          <View className="flex-row items-center gap-3">
            <NekoFace size={44} style={{ borderWidth: 2, borderColor: colors.yellow100 }} />
            <Text className="flex-1 text-sm text-yellow-900">
              <Text className="font-bold">¿Llegó tu {salaryName}?</Text> Lo esperábamos el {formatGuideDate(period.end)}.
              Cuando lo marques, empieza tu periodo nuevo.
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

      {/* 1. Tu plata: hoy → lo que llega → con cuánto partes (antes eran tres tarjetas y el mensaje de Neko) */}
      <View
        onLayout={(e) => {
          heroY.current = e.nativeEvent.layout.y;
        }}
      >
      <Gradient
        colors={[TONES[heroTone].from, colors.white, colors.white]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, borderWidth: 1, borderColor: TONES[heroTone].border, padding: 18, overflow: 'hidden' }}
      >
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4, backgroundColor: TONES[heroTone].stripe }} />

        <View className="flex-row items-center gap-2">
          <View className={`h-7 w-7 items-center justify-center rounded-lg ${TONES[heroTone].chip}`}>
            <Wallet size={15} color={TONES[heroTone].icon} />
          </View>
          <Text className="text-sm font-semibold text-neutral-600">Te quedan hoy</Text>
          <NekoHelpButton
            id="te-quedan"
            label="¿Qué significan estos números?"
            pose={neko.good ? 'ok' : 'pointing'}
            title={neko.title}
            text={neko.text}
            points={[
              '"Te quedan" es tu plata de hoy menos todo lo que ya debes pagar (tarjetas, cuotas, compromisos). No cuenta plata que todavía no llega.',
              ...(hasNextIncome
                ? [`"Cuando llegue tu ${salaryName}" sí la cuenta: es con cuánto partes el próximo periodo después de pagar todo.`]
                : []),
            ]}
            ctaLabel="Ver la cuenta"
            onCtaPress={revealWhy}
          />
        </View>

        <Text
          className={`mt-2 text-4xl font-black ${guide.isInDeficit ? 'text-red-600' : 'text-emerald-700'}`}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          accessibilityLabel={`Te quedan hoy ${formatCLP(guide.remaining)}`}
        >
          {formatCLP(guide.remaining)}
        </Text>
        <Text className="mt-0.5 text-sm text-neutral-500">
          {period.isCalendarMonth
            ? `Hasta fin de mes · faltan ${daysText(period.daysLeft)}`
            : `Hasta tu ${salaryName} · faltan ${daysText(period.daysLeft)}`}
        </Text>

        {/* Lo que llega y cómo quedas: una franja, una fila bajo la otra */}
        {hasNextIncome && (
          <View className="mt-4 rounded-2xl border border-neutral-200/70 bg-white/80 px-3.5 py-3">
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-semibold text-neutral-500">Te llega</Text>
                <Text className="text-xs text-neutral-500" numberOfLines={1}>
                  {incomingLabel}
                </Text>
              </View>
              <Text className="text-lg font-extrabold text-emerald-600">+{formatCLP(incoming)}</Text>
            </View>
            <View className="my-2.5 h-px bg-neutral-200/70" />
            <View className="flex-row items-center justify-between gap-3">
              <View className="min-w-0 flex-1">
                <Text className="text-xs font-semibold text-neutral-500" numberOfLines={2}>
                  {guide.nextSalaryAmount > 0 ? `Cuando llegue tu ${salaryName}` : 'Cuando lleguen'}
                </Text>
                {!!afterDate && <Text className="text-xs text-neutral-500">El {formatGuideDate(afterDate)}</Text>}
              </View>
              <View className="items-end gap-1">
                <Text className={`text-lg font-extrabold ${nextIncomeTone.amount}`}>{formatCLP(guide.afterNextIncome)}</Text>
                <View className={`flex-row items-center gap-1 rounded-full px-1.5 py-0.5 ${nextIncomeTone.pill}`}>
                  <View className={`h-1.5 w-1.5 rounded-full ${nextIncomeTone.dot}`} />
                  <Text className={`text-[11px] font-semibold ${nextIncomeTone.pillText}`}>{nextIncomeTone.label}</Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* La cuenta paso a paso, plegada dentro de la misma tarjeta */}
        <View
          onLayout={(e) => {
            whyY.current = e.nativeEvent.layout.y;
          }}
          className="mt-3"
        >
          <Pressable
            onPress={() => setShowWhy((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showWhy }}
            hitSlop={6}
            className="flex-row items-center gap-1.5 self-start py-1"
          >
            <View style={{ transform: [{ rotate: showWhy ? '180deg' : '0deg' }] }}>
              <ChevronDown size={16} color={colors.neutral600} />
            </View>
            <Text className="text-xs font-semibold text-neutral-600">
              {showWhy ? 'Ocultar la cuenta' : 'Ver la cuenta paso a paso'}
            </Text>
          </Pressable>

          {showWhy && <Breakdown guide={guide} salaryName={salaryName} hasNextIncome={hasNextIncome} />}
        </View>
      </Gradient>
      </View>

      {/* 2. Máximo al día y patrimonio, lado a lado */}
      <View className="flex-row items-stretch gap-3">
        <View className="flex-1">
          <Card tone={guide.isInDeficit ? 'amber' : 'coin'} compact>
            <CardHeader
              tone={guide.isInDeficit ? 'amber' : 'coin'}
              Icon={CalendarClock}
              title="Máximo al día"
              compact
              help={
                <NekoHelpButton
                  id="maximo-dia"
                  size={28}
                  label="¿De dónde sale el máximo al día?"
                  title="Máximo al día"
                  text={
                    guide.isInDeficit
                      ? 'Hoy lo que debes pagar supera lo que tienes, así que no hay un monto "libre" para gastar. Mientras tanto, solo lo esencial: comida, transporte y lo urgente.'
                      : `Es lo que te queda dividido por los días que faltan: ${formatCLP(guide.remaining)} ÷ ${daysText(period.daysLeft)}. Si gastas menos un día, el siguiente tienes un poco más.`
                  }
                />
              }
            />
            <Text className="text-2xl font-black text-neutral-900" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {formatCLP(guide.dailyRecommended)}
            </Text>
            <Text className="mt-0.5 text-xs text-neutral-500">
              {guide.isInDeficit ? 'Solo lo esencial por ahora' : 'Para llegar tranquilo'}
            </Text>
          </Card>
        </View>

        <View className="flex-1">
          <Card tone={guide.netWorth < 0 ? 'red' : 'green'} compact>
            <CardHeader
              tone={guide.netWorth < 0 ? 'red' : 'green'}
              Icon={PiggyBank}
              title="Tu patrimonio"
              compact
              help={
                <NekoHelpButton
                  id="patrimonio"
                  size={28}
                  label="¿Qué es el patrimonio?"
                  title="Tu patrimonio"
                  text="Es lo que tienes (dinero y ahorro) menos lo que debes (tarjetas, líneas y créditos). Si sube mes a mes, vas bien aunque un mes se apriete."
                  points={[
                    `Ahorro: ${formatCLP(guide.savingsTotal)}.`,
                    ...(guide.loanDebt > 0 ? [`Créditos de consumo: ${formatCLP(guide.loanDebt)}.`] : []),
                    ...(guide.savingsTotal === 0
                      ? ['¿Tienes una cuenta de ahorro o Fintual? Agrégala como "Ahorro": suma a tu patrimonio sin contar como plata para gastar.']
                      : []),
                  ]}
                  ctaLabel={guide.savingsTotal === 0 ? 'Agregar ahorro' : undefined}
                  onCtaPress={guide.savingsTotal === 0 ? () => router.push('/tarjetas') : undefined}
                />
              }
            />
            <Text
              className={`text-2xl font-black ${guide.netWorth < 0 ? 'text-red-500' : 'text-emerald-700'}`}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {formatCLP(guide.netWorth)}
            </Text>
            <Text className="mt-0.5 text-xs text-neutral-500" numberOfLines={1}>
              Ahorro {formatCLP(guide.savingsTotal)}
            </Text>
          </Card>
        </View>
      </View>

      {/* 3. Uso del cupo */}
      {guide.credit.totalLimit > 0 && (
        <Card tone={health.tone}>
          <CardHeader
            tone={health.tone}
            Icon={CreditCard}
            title="Uso de tu cupo"
            help={
              <NekoHelpButton
                id="cupo"
                label="¿Qué es el uso del cupo?"
                title="Uso de tu cupo"
                text={`Usas el ${guide.credit.utilizationPct}% de lo que te prestan tus tarjetas y líneas. ${health.hint}`}
                points={[
                  'Bajo 30% es lo ideal: los bancos lo ven como señal de orden.',
                  'El cupo disponible no es plata tuya: es lo que el banco te presta. Por eso no suma a "Te quedan".',
                ]}
              />
            }
          />
          <View
            className="h-2.5 overflow-hidden rounded-full border border-neutral-200/70 bg-white"
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: utilization }}
          >
            <View className={`h-full rounded-full ${health.bar}`} style={{ width: `${utilization}%` }} />
          </View>
          <View className="mt-2 flex-row items-center justify-between">
            <Text className="text-xs text-neutral-500">{guide.credit.utilizationPct}% usado</Text>
            <View className={`rounded-md px-2 py-0.5 ${health.badge}`}>
              <Text className={`text-xs font-bold ${health.badgeText}`}>{health.label}</Text>
            </View>
          </View>
          <View className="mt-3 gap-1">
            <Row label="Cupo usado" value={formatCLP(guide.credit.used)} valueClass="font-bold text-red-500" />
            <Row label="Cupo disponible" value={formatCLP(guide.credit.available)} valueClass="font-bold text-emerald-700" />
          </View>
        </Card>
      )}

      {/* 4. Cuotas: un total y una fila por mes */}
      {hasInstallments && (
        <Card tone="coin">
          <CardHeader
            tone="coin"
            Icon={Timer}
            title="Tus cuotas"
            help={
              <NekoHelpButton
                id="cuotas"
                label="¿Cómo leo mis cuotas?"
                title="Tus compras en cuotas"
                text="Son las cuotas de compras que ya hiciste con tarjeta y que te van a cobrar en los próximos estados de cuenta."
                points={[
                  ...(installments.nextStatementTotal > 0
                    ? [`Las del próximo estado (${formatCLP(installments.nextStatementTotal)}) ya las restamos de "Te quedan".`]
                    : []),
                  ...(installments.upcoming.length > 0
                    ? [
                        `Las de los meses siguientes (${formatCLP(installments.upcomingTotal)}) todavía no: te muestran cuánto de tus próximos sueldos ya está comprometido.`,
                      ]
                    : []),
                  ...(lastInstallment
                    ? [`Si no compras nada más en cuotas, terminas de pagarlas en ${monthLabel(lastInstallment.month)}.`]
                    : []),
                ]}
              />
            }
          />
          <Text className="text-2xl font-black text-neutral-900">{formatCLP(installmentsTotal)}</Text>
          <Text className="mt-0.5 text-xs text-neutral-500">
            por pagar en total
            {lastInstallment ? ` · terminas en ${monthLabel(lastInstallment.month)}` : ' · terminas con el próximo estado'}
          </Text>

          <View className="mt-3 gap-2.5" accessibilityLabel="Cuotas por mes">
            {installments.nextStatementTotal > 0 && (
              <InstallmentRow
                label="Próximo estado"
                note="ya descontado"
                amount={installments.nextStatementTotal}
                max={maxInstallment}
                strong
              />
            )}
            {shownUpcoming.map((u) => (
              <InstallmentRow key={`${u.year}-${u.month}`} label={capitalize(monthLabel(u.month))} amount={u.amount} max={maxInstallment} />
            ))}
            {hiddenUpcoming.length > 0 && (
              <View className="flex-row justify-between">
                <Text className="text-xs text-neutral-500">
                  y {hiddenUpcoming.length} {hiddenUpcoming.length === 1 ? 'mes' : 'meses'} más
                </Text>
                <Text className="text-xs font-semibold text-neutral-500">{formatCLP(hiddenUpcomingTotal)}</Text>
              </View>
            )}
          </View>
        </Card>
      )}
    </View>
  );
}

function InstallmentRow({
  label,
  note,
  amount,
  max,
  strong,
}: {
  label: string;
  note?: string;
  amount: number;
  max: number;
  strong?: boolean;
}) {
  return (
    <View>
      <View className="flex-row items-baseline justify-between gap-2">
        <Text className={`text-xs ${strong ? 'font-semibold text-neutral-800' : 'text-neutral-500'}`}>
          {label}
          {!!note && <Text className="font-normal text-neutral-400"> · {note}</Text>}
        </Text>
        <Text className="text-xs font-bold text-neutral-800">{formatCLP(amount)}</Text>
      </View>
      <View className="mt-1 h-1.5 overflow-hidden rounded-full bg-yellow-100">
        <View
          className={`h-full rounded-full ${strong ? 'bg-neko-coin' : 'bg-yellow-300'}`}
          style={{ width: `${Math.max(6, (amount / max) * 100)}%` }}
        />
      </View>
    </View>
  );
}

/** "Ver la cuenta paso a paso": de dónde sale "Te quedan" y "Cuando llegue tu sueldo". */
function Breakdown({ guide, salaryName, hasNextIncome }: { guide: SpendingGuide; salaryName: string; hasNextIncome: boolean }) {
  const { period } = guide;
  return (
    <View className="mt-2 gap-3 rounded-2xl border border-neutral-200/70 bg-white/80 p-3.5">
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
          {guide.moneyAccounts.length === 0 && <Text className="text-xs text-neko-muted">Aún no agregas cuentas de dinero.</Text>}
        </View>
        {guide.moneyAccounts.some((a) => a.isEstimate) && (
          <Text className="mt-1 text-[11px] text-neutral-500">~ = estimado con los gastos que anotaste desde tu última actualización.</Text>
        )}
      </View>

      {guide.deductions.length > 0 && (
        <View className="gap-2 border-t border-neutral-200/70 pt-3">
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

      <View className="gap-1 border-t border-neutral-200/70 pt-3">
        <View className="flex-row justify-between">
          <Text className="text-sm font-bold text-neko-ink">Te quedan</Text>
          <Text className={`text-sm font-bold ${guide.isInDeficit ? 'text-red-600' : 'text-neko-ink'}`}>{formatCLP(guide.remaining)}</Text>
        </View>
        {!guide.isInDeficit && (
          <Text className="text-xs text-neko-muted">
            {formatCLP(guide.remaining)} ÷ {daysText(period.daysLeft)} = {formatCLP(guide.dailyRecommended)} al día.
          </Text>
        )}
      </View>

      {hasNextIncome && (
        <View className="gap-1 border-t border-neutral-200/70 pt-3">
          {guide.pendingIncomes.map((p, i) => (
            <View key={`in-${p.kind}-${p.transactionId ?? p.chequeId ?? i}`} className="flex-row justify-between gap-3">
              <Text className="flex-1 text-sm text-green-700">
                + {p.description}
                <Text className={`text-xs ${p.isOverdue ? 'text-red-500' : 'text-neko-muted'}`}>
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
        </View>
      )}
    </View>
  );
}
