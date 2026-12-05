import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import type { CategoryGroup } from '../../lib/expenseCategories';
import { colors } from '../ui/theme';
import TransactionRow from './TransactionRow';

/** Tarjeta plegable con los gastos de una categoría (mismo formato que los grupos por tarjeta). */
export default function CategoryGroupCard({ group, defaultOpen = false }: { group: CategoryGroup; defaultOpen?: boolean }) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const { Icon, chip, iconColor, color } = group.style;
  const count = group.items.length;
  const Chevron = isOpen ? ChevronUp : ChevronDown;

  return (
    <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
      <Pressable
        onPress={() => setIsOpen((v) => !v)}
        accessibilityState={{ expanded: isOpen }}
        className="flex-row items-center justify-between gap-3 px-4 py-3.5 active:bg-neutral-50"
      >
        <View className="min-w-0 flex-1 flex-row items-center gap-3">
          <View className={`h-9 w-9 items-center justify-center rounded-xl ${chip}`}>
            <Icon size={16} color={iconColor} />
          </View>
          <View className="min-w-0 flex-1">
            <Text numberOfLines={1} className="font-bold text-neutral-900">
              {group.name}
            </Text>
            <View className="mt-1 flex-row items-center gap-2">
              {/* Peso de la categoría en el mes */}
              <View className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-100">
                <View
                  className="h-full rounded-full"
                  style={{ width: `${Math.max(group.share * 100, 2)}%`, backgroundColor: color }}
                />
              </View>
              <Text numberOfLines={1} className="flex-1 text-xs text-neutral-500">
                {Math.round(group.share * 100)}% · {count} {count === 1 ? 'mov.' : 'movs.'}
              </Text>
            </View>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <View className="items-end">
            <Text className="font-black text-neutral-900">{formatCLP(group.total)}</Text>
            {group.scheduled > 0 && (
              <Text className="text-[11px] text-amber-700">{formatCLP(group.scheduled)} prog.</Text>
            )}
          </View>
          <Chevron size={16} color={colors.neutral400} />
        </View>
      </Pressable>

      {isOpen && (
        <View className="border-t border-neutral-100">
          {group.items.map((tx, index) => (
            <TransactionRow key={tx.id} tx={tx} showCategory={false} divider={index > 0} />
          ))}
        </View>
      )}
    </View>
  );
}
