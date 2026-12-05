import { Pressable, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import type { Period } from '../../hooks/useMonthlyExpenses';
import { colors } from '../ui/theme';

export const monthLabel = ({ month, year }: Period) => {
  const name = new Date(year, month - 1, 1).toLocaleDateString('es-CL', { month: 'long' });
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${year}`;
};

export const monthName = ({ month, year }: Period) =>
  new Date(year, month - 1, 1).toLocaleDateString('es-CL', { month: 'long' });

export const currentPeriod = (): Period => {
  const today = new Date();
  return { month: today.getMonth() + 1, year: today.getFullYear() };
};

export const isSamePeriod = (a: Period, b: Period) => a.month === b.month && a.year === b.year;

interface Props {
  value: Period;
  onChange: (period: Period) => void;
  /** Meses hacia adelante permitidos (para ver cuotas programadas). */
  maxMonthsAhead?: number;
}

export default function MonthSelector({ value, onChange, maxMonthsAhead = 12 }: Props) {
  const now = currentPeriod();
  const isCurrent = isSamePeriod(value, now);
  const monthsAhead = (value.year - now.year) * 12 + (value.month - now.month);
  const canGoNext = monthsAhead < maxMonthsAhead;

  const shift = (delta: number) => {
    const date = new Date(value.year, value.month - 1 + delta, 1);
    onChange({ month: date.getMonth() + 1, year: date.getFullYear() });
  };

  return (
    <View className="flex-row items-center gap-2">
      <Pressable
        onPress={() => shift(-1)}
        accessibilityLabel="Mes anterior"
        hitSlop={6}
        className="rounded-xl border border-neutral-200 bg-white p-2 active:bg-neutral-50"
      >
        <ChevronLeft size={16} color={colors.neutral600} />
      </Pressable>
      <Text accessibilityLiveRegion="polite" className="min-w-[130px] text-center text-sm font-bold text-neutral-800">
        {monthLabel(value)}
      </Text>
      <Pressable
        onPress={() => shift(1)}
        disabled={!canGoNext}
        accessibilityLabel="Mes siguiente"
        hitSlop={6}
        className={`rounded-xl border border-neutral-200 bg-white p-2 active:bg-neutral-50 ${canGoNext ? '' : 'opacity-40'}`}
      >
        <ChevronRight size={16} color={colors.neutral600} />
      </Pressable>
      {!isCurrent && (
        <Pressable onPress={() => onChange(now)} hitSlop={6} className="ml-1">
          <Text className="text-xs font-bold text-red-500">Hoy</Text>
        </Pressable>
      )}
    </View>
  );
}
