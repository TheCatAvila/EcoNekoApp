import { Text, View } from 'react-native';
import { formatCLP } from '../../../lib/currency';
import type { CategoryPoint } from '../../../lib/chartCalculations';
import { CHART_COLORS, ChartCard, ChartEmpty } from './chartKit';

export default function CategorySpendingChart({ data, periodLabel }: { data: CategoryPoint[]; periodLabel: string }) {
  const grand = data.reduce((acc, c) => acc + c.total, 0);
  const maxShare = Math.max(...data.map((c) => c.share), 0);

  return (
    <ChartCard title="Gasto por categoría" subtitle={grand > 0 ? `${formatCLP(grand)} en total · ${periodLabel}` : periodLabel}>
      {grand === 0 ? (
        <ChartEmpty>No hay gastos registrados en este periodo.</ChartEmpty>
      ) : (
        <View className="gap-3">
          {data.map((c) => (
            <View
              key={c.name}
              accessible
              accessibilityLabel={`${c.name}: ${formatCLP(c.total)} en ${c.count} ${c.count === 1 ? 'movimiento' : 'movimientos'}`}
            >
              <View className="mb-1 flex-row items-baseline justify-between gap-3">
                <Text numberOfLines={1} className="flex-1 text-sm font-bold text-neutral-700">
                  {c.name}
                </Text>
                <Text className="text-sm font-bold text-neutral-900">{formatCLP(c.total)}</Text>
                <Text className="w-9 text-right text-xs text-neutral-400">{Math.round(c.share * 100)}%</Text>
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-neutral-100">
                <View
                  className="h-full rounded-full"
                  style={{
                    // Relativo a la categoría mayor para aprovechar el ancho
                    width: `${maxShare > 0 ? (c.share / maxShare) * 100 : 0}%`,
                    backgroundColor: CHART_COLORS.expense,
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      )}
    </ChartCard>
  );
}
