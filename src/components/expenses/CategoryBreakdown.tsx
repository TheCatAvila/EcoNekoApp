import { Pressable, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import type { CategoryGroup } from '../../lib/expenseCategories';
import { colors } from '../ui/theme';

interface Props {
  groups: CategoryGroup[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
}

/**
 * Barra apilada con el peso de cada categoría en el mes + leyenda.
 * Cada categoría de la leyenda funciona como filtro (tocar de nuevo para quitarlo).
 */
export default function CategoryBreakdown({ groups, selectedKey, onSelect }: Props) {
  const grand = groups.reduce((acc, g) => acc + g.total, 0);
  if (grand === 0) return null;

  return (
    <View className="rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
      <View className="mb-3 flex-row items-center justify-between gap-3">
        <Text className="text-sm font-bold text-neutral-900">Distribución por categoría</Text>
        {selectedKey && (
          <Pressable onPress={() => onSelect(null)} hitSlop={6} className="flex-row items-center gap-1">
            <X size={14} color={colors.neutral500} />
            <Text className="text-xs font-bold text-neutral-500">Ver todas</Text>
          </Pressable>
        )}
      </View>

      <View className="h-3 flex-row gap-px overflow-hidden rounded-full bg-neutral-100">
        {groups.map((g) => (
          <Pressable
            key={g.key}
            onPress={() => onSelect(selectedKey === g.key ? null : g.key)}
            accessibilityLabel={`${g.name}: ${Math.round(g.share * 100)}%`}
            style={{
              width: `${g.share * 100}%`,
              backgroundColor: g.style.color,
              opacity: selectedKey && selectedKey !== g.key ? 0.25 : 1,
            }}
          />
        ))}
      </View>

      <View className="mt-4 flex-row flex-wrap gap-2">
        {groups.map((g) => {
          const active = selectedKey === g.key;
          const dimmed = selectedKey !== null && !active;
          return (
            <Pressable
              key={g.key}
              onPress={() => onSelect(active ? null : g.key)}
              accessibilityState={{ selected: active }}
              className={`flex-row items-center gap-2 rounded-xl border py-1.5 pl-2 pr-3 ${
                active ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-100 bg-neutral-50'
              } ${dimmed ? 'opacity-50' : ''}`}
            >
              <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.style.color }} />
              <Text numberOfLines={1} className={`max-w-[150px] text-xs font-bold ${active ? 'text-white' : 'text-neutral-700'}`}>
                {g.name}
              </Text>
              <Text className={`text-xs ${active ? 'text-neutral-300' : 'text-neutral-400'}`}>{Math.round(g.share * 100)}%</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
