import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { BarChart3, CalendarDays, CircleHelp, PieChart, TrendingDown, TrendingUp, Wallet, type LucideIcon } from 'lucide-react-native';
import { getCategoryStyle } from '../../lib/expenseCategories';
import { buildMonthlyFlow, buildWeekdaySpending } from '../../lib/chartCalculations';
import { formatGuideDate, getPeriodSummary, type PeriodSummary } from '../../services/guideService';
import {
  getChartTransactions,
  getMonthlyFlowTotals,
  type MonthlyFlowTotal,
  type MonthTransactions,
} from '../../services/dashboardChartsService';
import { useNekoChat } from '../../context/NekoChatContext';
import { CategoryRow, Stat } from '../guide/PeriodSummaryCard';
import NekoHelpButton from '../neko/NekoHelpButton';
import { SegmentedTabs } from '../ui/form';
import { Gradient } from '../ui/Gradient';
import { colors } from '../ui/theme';
import MonthlyFlowChart from './charts/MonthlyFlowChart';
import WeekdaySpendingChart from './charts/WeekdaySpendingChart';

interface Props {
  /** Cambia cuando el inicio se recarga (ej: se actualizó un saldo) para volver a pedir los datos. */
  refreshKey?: number;
}

type Tab = 'categories' | 'months' | 'days';

const TABS: { key: Tab; label: string; Icon: LucideIcon }[] = [
  { key: 'categories', label: 'En qué', Icon: PieChart },
  { key: 'months', label: 'Mes a mes', Icon: BarChart3 },
  { key: 'days', label: 'Por día', Icon: CalendarDays },
];

const MAX_CATEGORIES = 6;

/**
 * Inicio (rediseño dic. 2026, igual que la web): una sola tarjeta para "Ganaste, gastaste y en qué",
 * "Ganaste vs gastaste" y "Tus patrones de gasto". Arriba, los tres números del periodo; abajo, un gráfico a la vez
 * que se cambia con las pestañas. "Lo que aprendimos" ya no ocupa espacio: lo cuenta Neko con el botón de ayuda.
 */
export default function PeriodInsightsCard({ refreshKey = 0 }: Props) {
  const { openUpload } = useNekoChat();
  const [tab, setTab] = useState<Tab>('categories');
  const [previous, setPrevious] = useState(false);

  /* ───────────── Resumen del periodo (números, categorías y aprendizajes) ───────────── */

  const [data, setData] = useState<PeriodSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getPeriodSummary(previous)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [previous, refreshKey]);

  /* ───────────── Movimientos de 6 meses (mes a mes y por día). Van aparte: si fallan, lo demás se ve igual ───────────── */

  const [months, setMonths] = useState<MonthTransactions[]>([]);
  const [flowTotals, setFlowTotals] = useState<MonthlyFlowTotal[] | null>(null);
  const [chartsStatus, setChartsStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const loadCharts = useCallback(async () => {
    try {
      setChartsStatus((s) => (s === 'ready' ? s : 'loading'));
      const [transactions, totals] = await Promise.all([getChartTransactions(6), getMonthlyFlowTotals(6).catch(() => null)]);
      setMonths(transactions);
      setFlowTotals(totals);
      setChartsStatus('ready');
    } catch {
      setChartsStatus('error');
    }
  }, []);

  useEffect(() => {
    loadCharts();
  }, [loadCharts, refreshKey]);

  const flow = useMemo(() => buildMonthlyFlow(months, flowTotals), [months, flowTotals]);

  // "Por día" usa el mismo periodo que los números de arriba (de sueldo a sueldo, o el mes)
  const periodExpenses = useMemo(() => {
    if (!data) return months.length > 0 ? months[months.length - 1].expenses : [];
    return months
      .flatMap((m) => m.expenses)
      .filter((t) => {
        const day = t.transactionDate.slice(0, 10);
        return day >= data.start && day <= data.end;
      });
  }, [months, data]);
  const weekdays = useMemo(() => buildWeekdaySpending(periodExpenses), [periodExpenses]);

  /* ───────────── Derivados ───────────── */

  const shown = data?.categories.slice(0, MAX_CATEGORIES) ?? [];
  const rest = data?.categories.slice(MAX_CATEGORIES) ?? [];
  const restAmount = rest.reduce((sum, c) => sum + c.amount, 0);
  const unclassifiedPct = data && data.spent > 0 ? Math.round((data.unclassified * 100) / data.spent) : 0;
  const maxBar = Math.max(...shown.map((c) => c.amount), restAmount, data?.unclassified ?? 0, 1);
  const periodWord = data?.isCalendarMonth ? 'mes' : 'periodo';
  const askForStatement = !!data && data.unclassified > 0 && unclassifiedPct >= 15;

  return (
    <Gradient
      colors={[colors.white, colors.white, colors.nekoLime]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.nekoLine, padding: 18, overflow: 'hidden' }}
      accessibilityLabel="Ganaste, gastaste y en qué"
    >
      {/* Franja con los colores de Neko: rojo del collar, la moneda y el verde de la plata */}
      <Gradient
        colors={[colors.red500, colors.nekoCoin, colors.emerald500]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4 }}
      />

      {/* Encabezado: título, fechas, la ayuda de Neko y el periodo */}
      <View className="mb-4 gap-3">
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">Ganaste, gastaste y en qué</Text>
            {data && (
              <Text className="mt-0.5 text-xs text-neutral-500">
                {data.isCalendarMonth ? 'Mes' : 'Periodo'} del {formatGuideDate(data.start)} al {formatGuideDate(data.end)}
                {data.isCurrent ? ' (en curso)' : ''}
              </Text>
            )}
          </View>
          {data && (
            <NekoHelpButton
              id="periodo"
              label="Lo que Neko aprendió de este periodo"
              hasNews={data.lessons.length > 0}
              pose={data.saved < 0 ? 'thinking' : 'ok'}
              title={data.lessons.length > 0 ? 'Lo que aprendimos' : `Tu ${periodWord}`}
              text={
                data.lessons.length > 0
                  ? `Esto saqué de tu ${periodWord}:`
                  : `Todavía no tengo mucho que contarte de este ${periodWord}. Mientras más saldos y movimientos tengas al día, más te puedo decir.`
              }
              points={[
                ...data.lessons,
                'Lo gastado sale de tus saldos (lo que ganaste menos cuánto creció lo que tienes): por eso los traspasos entre tus cuentas no cuentan como gasto.',
              ]}
              ctaLabel={askForStatement ? 'Subir cartola' : undefined}
              onCtaPress={askForStatement ? openUpload : undefined}
            />
          )}
        </View>
        <SegmentedTabs
          value={previous ? 'previous' : 'current'}
          onChange={(v) => setPrevious(v === 'previous')}
          tabs={[
            { value: 'current', label: 'Este periodo' },
            { value: 'previous', label: 'Periodo anterior' },
          ]}
        />
      </View>

      {loading && !data && (
        <View className="items-center py-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      )}

      {error && !loading && !data && (
        <Text className="py-6 text-center text-sm text-neutral-500">No pudimos cargar el resumen. Inténtalo más tarde.</Text>
      )}

      {data && (
        <View className={`gap-4 ${loading ? 'opacity-60' : ''}`}>
          {/* Los tres números */}
          <View className="flex-row gap-2">
            <Stat icon={<TrendingUp size={14} color={colors.emerald700} />} box="border border-emerald-100 bg-emerald-50" labelClass="text-emerald-700" label="Ganaste" value={data.earned} />
            <Stat icon={<TrendingDown size={14} color={colors.red600} />} box="border border-red-100 bg-red-50" labelClass="text-red-600" label="Gastaste" value={data.spent} />
            <Stat
              icon={<Wallet size={14} color={data.saved >= 0 ? colors.amber700 : colors.orange700} />}
              box={data.saved >= 0 ? 'border border-yellow-100 bg-yellow-50' : 'border border-orange-100 bg-orange-50'}
              labelClass={data.saved >= 0 ? 'text-yellow-700' : 'text-orange-700'}
              label={data.saved >= 0 ? (data.isCurrent ? 'Vas arriba' : 'Te sobró') : 'Te faltó'}
              value={Math.abs(data.saved)}
            />
          </View>

          {/* Un gráfico a la vez: pestañas con línea abajo */}
          <View>
            <View className="mb-4 flex-row border-b border-neko-line" accessibilityRole="tablist">
              {TABS.map(({ key, label, Icon }) => {
                const active = tab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setTab(key)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    className={`-mb-px flex-1 flex-row items-center justify-center gap-1.5 border-b-2 py-2.5 ${
                      active ? 'border-neutral-900' : 'border-transparent'
                    }`}
                  >
                    <Icon size={15} color={active ? colors.neutral900 : colors.neutral400} />
                    <Text numberOfLines={1} className={`text-xs font-bold ${active ? 'text-neutral-900' : 'text-neutral-400'}`}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {tab === 'categories' &&
              (data.spent > 0 ? (
                <View className="gap-2.5">
                  {shown.map((c) => {
                    const style = getCategoryStyle(c.icon, c.name);
                    return (
                      <CategoryRow
                        key={c.categoryId ?? c.name}
                        icon={<style.Icon size={16} color={style.iconColor} />}
                        chip={style.chip}
                        color={style.color}
                        name={c.name}
                        amount={c.amount}
                        percent={c.percent}
                        width={(c.amount * 100) / maxBar}
                      />
                    );
                  })}
                  {restAmount > 0 && (
                    <CategoryRow
                      icon={<Text className="text-[10px] font-bold text-neutral-500">+{rest.length}</Text>}
                      chip="bg-neutral-100"
                      color="#a3a3a3"
                      name="Otras categorías"
                      amount={restAmount}
                      percent={data.spent > 0 ? Math.round((restAmount * 1000) / data.spent) / 10 : 0}
                      width={(restAmount * 100) / maxBar}
                    />
                  )}
                  {data.unclassified > 0 && (
                    <CategoryRow
                      icon={<CircleHelp size={16} color={colors.neutral400} />}
                      chip="bg-neutral-100"
                      color="#d4d4d4"
                      name="Sin clasificar"
                      hint="Gastos que tus saldos muestran pero no están anotados"
                      amount={data.unclassified}
                      percent={unclassifiedPct}
                      width={(data.unclassified * 100) / maxBar}
                    />
                  )}
                </View>
              ) : (
                <Text className="py-6 text-center text-sm text-neutral-500">Todavía no hay gastos en este {periodWord}.</Text>
              ))}

            {tab !== 'categories' && chartsStatus === 'loading' && (
              <View className="items-center py-10">
                <ActivityIndicator color={colors.neutral400} />
              </View>
            )}
            {tab !== 'categories' && chartsStatus === 'error' && (
              <View className="items-center py-8">
                <Text className="mb-3 text-sm text-neutral-500">No pudimos cargar este gráfico.</Text>
                <Pressable onPress={loadCharts} hitSlop={8}>
                  <Text className="text-sm font-bold text-red-500">Reintentar</Text>
                </Pressable>
              </View>
            )}
            {tab === 'months' && chartsStatus === 'ready' && <MonthlyFlowChart data={flow} bare />}
            {tab === 'days' && chartsStatus === 'ready' && (
              <WeekdaySpendingChart data={weekdays} periodLabel={previous ? `${periodWord} anterior` : `este ${periodWord}`} bare />
            )}
          </View>
        </View>
      )}
    </Gradient>
  );
}
