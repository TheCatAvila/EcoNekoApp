import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CalendarClock, Plus, Sparkles } from 'lucide-react-native';
import NekoUploadHint from '../neko/NekoUploadHint';
import DetectSubscriptionsModal from '../subscriptions/DetectSubscriptionsModal';
import type { FixedExpense } from '../../services/fixedExpensesService';
import type { Card } from '../../types/finance';
import { calculateFixedSummary, groupExpensesByCard, type ExpenseFilter, type ExpenseSort } from '../../lib/expenseCalculations';
import { colors } from '../ui/theme';
import ExpenseCardGroup from './ExpenseCardGroup';
import ExpenseFilters from './ExpenseFilters';
import ExpenseSummaryCards from './ExpenseSummaryCards';

interface Props {
  expenses: FixedExpense[];
  cards: Card[];
  totalIncome: number | null;
  isLoading: boolean;
  hasError: boolean;
  deletingKey: string | null;
  onReload: () => void;
  onDelete: (expense: FixedExpense) => void;
  onAdd: () => void;
}

/** Vista "Cuotas y suscripciones": la antigua pantalla de egresos fijos, agrupada por tarjeta. */
export default function FixedExpensesView({
  expenses,
  cards,
  totalIncome,
  isLoading,
  hasError,
  deletingKey,
  onReload,
  onDelete,
  onAdd,
}: Props) {
  const [filter, setFilter] = useState<ExpenseFilter>('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<ExpenseSort>('date');
  const [detecting, setDetecting] = useState(false);

  const detectButton = (
    <Pressable
      onPress={() => setDetecting(true)}
      className="flex-row items-center justify-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 active:border-neutral-900"
    >
      <Sparkles size={16} color={colors.pink700} />
      <Text className="text-sm font-bold text-neutral-800">Detectar suscripciones</Text>
    </Pressable>
  );

  const detectModal = (
    <DetectSubscriptionsModal
      open={detecting}
      onClose={(changed) => {
        setDetecting(false);
        if (changed) onReload();
      }}
    />
  );

  const fixedSummary = useMemo(() => calculateFixedSummary(expenses, totalIncome), [expenses, totalIncome]);
  const groups = useMemo(() => groupExpensesByCard(expenses, { filter, search, sort }), [expenses, filter, search, sort]);
  const counts = useMemo(
    () => ({
      all: expenses.length,
      installment: fixedSummary.installmentsCount,
      subscription: fixedSummary.subscriptionsCount,
    }),
    [expenses.length, fixedSummary],
  );

  if (isLoading) {
    return (
      <View className="items-center rounded-3xl border border-neutral-100 bg-white p-10">
        <ActivityIndicator color={colors.neutral400} />
      </View>
    );
  }

  if (hasError) {
    return (
      <View className="items-center rounded-3xl border border-neutral-100 bg-white p-8">
        <Text className="mb-3 text-sm text-neutral-500">No pudimos cargar tus cuotas y suscripciones.</Text>
        <Pressable onPress={onReload} hitSlop={8}>
          <Text className="text-sm font-bold text-red-500">Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  if (expenses.length === 0) {
    return (
      <View className="items-center rounded-3xl border border-dashed border-neutral-200 bg-white p-8">
        <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-yellow-100">
          <CalendarClock size={24} color="#ca8a04" />
        </View>
        <Text className="mb-1 text-center font-bold text-neutral-900">Aún no tienes cuotas ni suscripciones</Text>
        <Text className="mb-5 max-w-sm text-center text-sm text-neutral-500">
          Registra tus suscripciones y compras en cuotas para saber cuánto de tu sueldo ya está comprometido.
        </Text>
        <View className="items-center gap-2">
          <Pressable
            onPress={onAdd}
            className="flex-row items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 active:bg-neutral-800"
          >
            <Plus size={16} color={colors.white} />
            <Text className="text-sm font-bold text-white">Agregar el primero</Text>
          </Pressable>
          {detectButton}
          <NekoUploadHint
            label="Subir estado de cuenta"
            hint="NekoAI encuentra las compras en cuotas y las suscripciones de tu estado de cuenta y las registra."
          />
        </View>
        {detectModal}
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className="gap-2">
        <Text className="text-sm text-neutral-500">¿Pagas algo cada mes que no está aquí? Lo buscamos en tus movimientos.</Text>
        {detectButton}
      </View>
      <ExpenseSummaryCards summary={fixedSummary} />
      <ExpenseFilters
        value={filter}
        onChange={setFilter}
        counts={counts}
        search={search}
        onSearchChange={setSearch}
        sort={sort}
        onSortChange={setSort}
      />

      {groups.length === 0 ? (
        <View className="rounded-3xl border border-neutral-100 bg-white p-8">
          <Text className="text-center text-sm text-neutral-500">
            {search ? `No encontramos egresos que coincidan con "${search}".` : 'No hay egresos en esta categoría.'}
          </Text>
        </View>
      ) : (
        <View className="gap-4">
          {groups.map((group) => (
            <ExpenseCardGroup
              key={group.cardId}
              group={group}
              card={cards.find((c) => c.id === group.cardId)}
              deletingKey={deletingKey}
              onDelete={onDelete}
            />
          ))}
        </View>
      )}
      {detectModal}
    </View>
  );
}
