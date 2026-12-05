import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { formatCLP } from '../../lib/currency';
import type { MonthSummary } from '../../lib/expenseCategories';

function SummaryCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
      <Text className="mb-1 text-xs font-bold uppercase tracking-wide text-neutral-500">{title}</Text>
      {children}
    </View>
  );
}

/** Gastado del mes, fijos vs variables y mayor categoría. */
export default function MonthSummaryCards({ summary, monthName }: { summary: MonthSummary; monthName: string }) {
  const fixedPct = summary.total > 0 ? Math.round((summary.fixedTotal / summary.total) * 100) : 0;
  const top = summary.topCategory;

  return (
    <View className="gap-4">
      <SummaryCard title={`Gastado en ${monthName}`}>
        <Text className="text-2xl font-black text-red-500">{formatCLP(summary.spent)}</Text>
        <Text className="mt-1 text-xs text-neutral-500">
          {[
            summary.incomePercentage !== null ? `${summary.incomePercentage}% de tus ingresos` : null,
            `${summary.spentCount} ${summary.spentCount === 1 ? 'movimiento' : 'movimientos'}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {summary.scheduled > 0 && (
          <Text className="mt-0.5 text-xs text-amber-700">+ {formatCLP(summary.scheduled)} en cuotas programadas</Text>
        )}
      </SummaryCard>

      <View className="flex-row gap-4">
        <View className="flex-1">
          <SummaryCard title="Fijos vs variables">
            {summary.total === 0 ? (
              <Text className="mt-2 text-sm text-neutral-400">Sin gastos este mes.</Text>
            ) : (
              <>
                <View
                  accessibilityLabel={`${fixedPct}% fijos, ${100 - fixedPct}% variables`}
                  className="mt-2.5 h-2.5 flex-row overflow-hidden rounded-full bg-neutral-100"
                >
                  <View className="bg-neutral-900" style={{ width: `${fixedPct}%` }} />
                  <View className="bg-yellow-400" style={{ width: `${100 - fixedPct}%` }} />
                </View>
                <View className="mt-3 gap-1.5">
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2 w-2 rounded-full bg-neutral-900" />
                    <Text className="text-xs text-neutral-500">Fijos {fixedPct}%</Text>
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit className="text-sm font-black text-neutral-900">
                    {formatCLP(summary.fixedTotal)}
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    <View className="h-2 w-2 rounded-full bg-yellow-400" />
                    <Text className="text-xs text-neutral-500">Variables {100 - fixedPct}%</Text>
                  </View>
                  <Text numberOfLines={1} adjustsFontSizeToFit className="text-sm font-black text-neutral-900">
                    {formatCLP(summary.variableTotal)}
                  </Text>
                </View>
              </>
            )}
          </SummaryCard>
        </View>

        <View className="flex-1">
          <SummaryCard title="Mayor categoría">
            {top ? (
              <View className="mt-1 gap-2">
                <View className={`h-10 w-10 items-center justify-center rounded-xl ${top.style.chip}`}>
                  <top.style.Icon size={20} color={top.style.iconColor} />
                </View>
                <Text numberOfLines={1} className="font-black text-neutral-900">
                  {top.name}
                </Text>
                <Text className="text-xs text-neutral-500">
                  {formatCLP(top.total)} · {Math.round(top.share * 100)}% del mes
                </Text>
              </View>
            ) : (
              <Text className="mt-2 text-sm text-neutral-400">Sin gastos este mes.</Text>
            )}
          </SummaryCard>
        </View>
      </View>
    </View>
  );
}
