import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { CircleHelp, Lightbulb, TrendingDown, TrendingUp, Wallet } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { getCategoryStyle } from '../../lib/expenseCategories';
import { formatGuideDate, getPeriodSummary, type PeriodSummary } from '../../services/guideService';
import { SegmentedTabs } from '../ui/form';
import { Gradient } from '../ui/Gradient';
import { colors } from '../ui/theme';

interface Props {
  /** Cambia cuando el inicio se recarga (ej: se actualizó un saldo) para volver a pedir el resumen. */
  refreshKey?: number;
  /** Con qué periodo abre (el cierre abre en el anterior). */
  initialPrevious?: boolean;
}

const MAX_CATEGORIES = 6;

/**
 * v2 (etapa 4): "Ganaste, gastaste y en qué".
 * Lo gastado sale de tus saldos (no de sumar movimientos), así que los traspasos entre tus cuentas no
 * cuentan dos veces. Lo que no está anotado aparece como "Sin clasificar", sin culpas.
 */
export default function PeriodSummaryCard({ refreshKey = 0, initialPrevious = false }: Props) {
  const [previous, setPrevious] = useState(initialPrevious);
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

  const shown = data?.categories.slice(0, MAX_CATEGORIES) ?? [];
  const rest = data?.categories.slice(MAX_CATEGORIES) ?? [];
  const restAmount = rest.reduce((sum, c) => sum + c.amount, 0);
  const unclassifiedPct = data && data.spent > 0 ? Math.round((data.unclassified * 100) / data.spent) : 0;
  const maxBar = Math.max(...shown.map((c) => c.amount), restAmount, data?.unclassified ?? 0, 1);

  return (
    <Gradient
      colors={[colors.white, colors.white, colors.nekoLime]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.nekoLine, padding: 20, overflow: 'hidden' }}
      accessibilityLabel="Resumen del periodo"
    >
      {/* Franja con los colores de Neko: rojo del collar, la moneda y el verde de la plata (igual que la web) */}
      <Gradient
        colors={[colors.red500, colors.nekoCoin, colors.emerald500]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 4 }}
      />
      <View className="mb-5 gap-3">
        <View>
          <Text className="text-base font-bold text-neutral-900">Ganaste, gastaste y en qué</Text>
          {data && (
            <Text className="mt-0.5 text-xs text-neutral-500">
              {data.isCalendarMonth ? 'Mes' : 'Periodo'} del {formatGuideDate(data.start)} al {formatGuideDate(data.end)}
              {data.isCurrent ? ' (en curso)' : ''}
            </Text>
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

      {error && !loading && (
        <Text className="py-6 text-center text-sm text-neutral-500">No pudimos cargar el resumen. Inténtalo más tarde.</Text>
      )}

      {data && !error && (
        <View className={`gap-5 ${loading ? 'opacity-60' : ''}`}>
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

          {/* En qué */}
          {data.spent > 0 ? (
            <View>
              <Text className="mb-3 text-xs font-bold text-neutral-400">En qué</Text>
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
              {data.unclassified > 0 && unclassifiedPct >= 15 && (
                <Text className="mt-3 text-xs text-neutral-500">
                  ¿Quieres saber en qué se fue lo sin clasificar?{' '}
                  <Text className="font-bold text-red-600" onPress={() => router.push('/asistente')}>
                    Sube tu cartola o estado de cuenta a NekoAI
                  </Text>
                  .
                </Text>
              )}
            </View>
          ) : (
            <Text className="text-sm text-neutral-500">Todavía no hay gastos en este periodo.</Text>
          )}

          {/* Aprendizajes */}
          {data.lessons.length > 0 && (
            <View className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
              <View className="mb-2 flex-row items-center gap-2">
                <Lightbulb size={16} color={colors.amber800} />
                <Text className="text-xs font-bold text-amber-800">Lo que aprendimos</Text>
              </View>
              <View className="gap-1.5">
                {data.lessons.map((l) => (
                  <View key={l} className="flex-row gap-2">
                    <Text className="text-sm text-amber-900">•</Text>
                    <Text className="flex-1 text-sm text-amber-900">{l}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          <Text className="text-[11px] leading-relaxed text-neutral-400">
            Lo gastado se calcula con tus saldos: lo que ganaste menos cuánto creció lo que tienes. Por eso los traspasos
            entre tus cuentas no cuentan como gasto.
          </Text>
        </View>
      )}
    </Gradient>
  );
}

export function Stat({
  icon,
  box,
  labelClass,
  label,
  value,
}: {
  icon: ReactNode;
  box: string;
  labelClass: string;
  label: string;
  value: number;
}) {
  return (
    <View className={`flex-1 rounded-2xl p-3 ${box}`}>
      <View className="mb-1 flex-row items-center gap-1.5">
        {icon}
        <Text className={`text-xs font-bold ${labelClass}`} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text className="text-base font-extrabold text-neutral-900" numberOfLines={1} adjustsFontSizeToFit>
        {formatCLP(value)}
      </Text>
    </View>
  );
}

interface RowProps {
  icon: ReactNode;
  chip: string;
  color: string;
  name: string;
  hint?: string;
  amount: number;
  percent: number;
  width: number;
}

export function CategoryRow({ icon, chip, color, name, hint, amount, percent, width }: RowProps) {
  return (
    <View className="flex-row items-center gap-3">
      <View className={`h-8 w-8 items-center justify-center rounded-xl ${chip}`}>{icon}</View>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-baseline justify-between gap-2">
          <Text className="flex-1 text-sm font-semibold text-neutral-800" numberOfLines={1}>
            {name}
          </Text>
          <Text className="text-sm font-bold text-neutral-900">
            {formatCLP(amount)} <Text className="text-xs font-medium text-neutral-400">{Math.round(percent)}%</Text>
          </Text>
        </View>
        <View className="mt-1 h-2 overflow-hidden rounded-full bg-neutral-100">
          <View
            className="h-full rounded-full"
            style={{ width: `${Math.max(2, Math.min(100, width))}%`, backgroundColor: color }}
          />
        </View>
        {!!hint && <Text className="mt-0.5 text-[11px] text-neutral-400">{hint}</Text>}
      </View>
    </View>
  );
}
