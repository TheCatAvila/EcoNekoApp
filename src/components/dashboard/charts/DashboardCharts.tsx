import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { BarChart3 } from 'lucide-react-native';
import {
  getChartTransactions,
  getMonthlyFlowTotals,
  type MonthlyFlowTotal,
  type MonthTransactions,
} from '../../../services/dashboardChartsService';
import { buildCategorySpending, buildMonthlyFlow, buildWeekdaySpending } from '../../../lib/chartCalculations';
import { colors } from '../../ui/theme';
import MonthlyFlowChart from './MonthlyFlowChart';
import WeekdaySpendingChart from './WeekdaySpendingChart';
import CategorySpendingChart from './CategorySpendingChart';

type Period = 'month' | 'six';

const PERIODS: { key: Period; label: string }[] = [
  { key: 'month', label: 'Este mes' },
  { key: 'six', label: 'Últimos 6 meses' },
];

/**
 * Gráficos del inicio. Se cargan aparte del resumen para no retrasar los KPIs:
 * si fallan, el resto del inicio sigue funcionando.
 */
export default function DashboardCharts({ refreshKey = 0 }: { refreshKey?: number }) {
  const [months, setMonths] = useState<MonthTransactions[]>([]);
  const [flowTotals, setFlowTotals] = useState<MonthlyFlowTotal[] | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [period, setPeriod] = useState<Period>('month');

  const load = useCallback(async () => {
    try {
      setStatus((s) => (s === 'ready' ? s : 'loading'));
      // Los totales del gráfico mensual vienen del backend; si fallan, se usan los movimientos
      const [transactions, totals] = await Promise.all([getChartTransactions(6), getMonthlyFlowTotals(6).catch(() => null)]);
      setMonths(transactions);
      setFlowTotals(totals);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const flow = useMemo(() => buildMonthlyFlow(months, flowTotals), [months, flowTotals]);

  const periodExpenses = useMemo(() => {
    if (months.length === 0) return [];
    return period === 'month' ? months[months.length - 1].expenses : months.flatMap((m) => m.expenses);
  }, [months, period]);

  const weekdays = useMemo(() => buildWeekdaySpending(periodExpenses), [periodExpenses]);
  const categories = useMemo(() => buildCategorySpending(periodExpenses), [periodExpenses]);
  const periodLabel = period === 'month' ? 'este mes' : 'últimos 6 meses';

  if (status === 'loading') {
    return (
      <View className="items-center rounded-3xl border border-neutral-100 bg-white p-10">
        <ActivityIndicator color={colors.neutral400} />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View className="items-center rounded-3xl border border-neutral-100 bg-white p-8">
        <Text className="mb-3 text-sm text-neutral-500">No pudimos cargar tus gráficos.</Text>
        <Pressable onPress={load} hitSlop={8}>
          <Text className="text-sm font-bold text-red-500">Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View className="gap-4" accessibilityLabel="Gráficos de tus finanzas">
      <MonthlyFlowChart data={flow} />

      {/* Filtro de periodo: una sola fila sobre los gráficos que afecta */}
      <View className="gap-3 pt-2">
        <View className="flex-row items-center gap-2">
          <View className="h-7 w-7 items-center justify-center rounded-lg bg-emerald-100">
            <BarChart3 size={16} color={colors.emerald700} />
          </View>
          <Text className="text-sm font-bold text-neutral-700">Tus patrones de gasto</Text>
        </View>
        <View className="flex-row self-start rounded-xl border border-neko-line bg-neko-cream p-1">
          {PERIODS.map((p) => (
            <Pressable
              key={p.key}
              onPress={() => setPeriod(p.key)}
              accessibilityState={{ selected: period === p.key }}
              className={`rounded-lg px-3 py-1.5 ${period === p.key ? 'bg-neutral-900' : ''}`}
            >
              <Text className={`text-xs font-bold ${period === p.key ? 'text-white' : 'text-neutral-500'}`}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <WeekdaySpendingChart data={weekdays} periodLabel={periodLabel} />
      <CategorySpendingChart data={categories} periodLabel={periodLabel} />
    </View>
  );
}
