import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Plus, ReceiptText } from 'lucide-react-native';
import NekoUploadHint from '../neko/NekoUploadHint';
import {
  filterTransactions,
  groupByCategory,
  isFixedExpense,
  type NatureFilter,
  type TransactionSort,
} from '../../lib/expenseCategories';
import type { ExpenseTransaction } from '../../services/expensesService';
import { Select } from '../ui/form';
import { colors } from '../ui/theme';
import CategoryBreakdown from './CategoryBreakdown';
import CategoryGroupCard from './CategoryGroupCard';
import TransactionsByDay from './TransactionsByDay';
import { FilterChips, SearchField } from './filterControls';

export type AllExpensesMode = 'categories' | 'movements';

const NATURE_FILTERS: { key: NatureFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'variable', label: 'Variables' },
  { key: 'fixed', label: 'Cuotas y suscripciones' },
];

const SORT_OPTIONS: { value: TransactionSort; label: string }[] = [
  { value: 'date', label: 'Más recientes' },
  { value: 'amount', label: 'Mayor monto' },
];

interface Props {
  mode: AllExpensesMode;
  transactions: ExpenseTransaction[];
  isLoading: boolean;
  hasError: boolean;
  periodLabel: string;
  onReload: () => void;
  onAdd: () => void;
}

/** Todos los gastos del mes: por categoría o como lista de movimientos. */
export default function AllExpensesView({ mode, transactions, isLoading, hasError, periodLabel, onReload, onAdd }: Props) {
  const [nature, setNature] = useState<NatureFilter>('all');
  const [search, setSearch] = useState('');
  const [accountId, setAccountId] = useState<number | null>(null);
  const [categoryKey, setCategoryKey] = useState<string | null>(null);
  const [sort, setSort] = useState<TransactionSort>('date');

  const accounts = useMemo(() => {
    const map = new Map<number, string>();
    transactions.forEach((tx) => map.set(tx.accountId, tx.accountName));
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [transactions]);

  // La leyenda de categorías respeta los demás filtros, pero no el de categoría (para poder cambiarla)
  const withoutCategory = useMemo(
    () => filterTransactions(transactions, { search, accountId, nature }),
    [transactions, search, accountId, nature],
  );
  const legendGroups = useMemo(() => groupByCategory(withoutCategory), [withoutCategory]);
  const filtered = useMemo(() => filterTransactions(withoutCategory, { categoryKey }), [withoutCategory, categoryKey]);
  const groups = useMemo(() => groupByCategory(filtered, sort), [filtered, sort]);

  const natureCounts = useMemo(() => {
    const base = filterTransactions(transactions, { search, accountId, categoryKey });
    const fixed = base.filter(isFixedExpense).length;
    return { all: base.length, fixed, variable: base.length - fixed };
  }, [transactions, search, accountId, categoryKey]);

  const hasFilters = nature !== 'all' || search !== '' || accountId !== null || categoryKey !== null;
  const clearFilters = () => {
    setNature('all');
    setSearch('');
    setAccountId(null);
    setCategoryKey(null);
  };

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
        <Text className="mb-3 text-sm text-neutral-500">No pudimos cargar tus gastos de este mes.</Text>
        <Pressable onPress={onReload} hitSlop={8}>
          <Text className="text-sm font-bold text-red-500">Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  if (transactions.length === 0) {
    return (
      <View className="items-center rounded-3xl border border-dashed border-neutral-200 bg-white p-8">
        <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-red-100">
          <ReceiptText size={24} color={colors.red500} />
        </View>
        <Text className="mb-1 text-center font-bold text-neutral-900">No hay gastos en {periodLabel}</Text>
        <Text className="mb-5 max-w-sm text-center text-sm text-neutral-500">
          Registra tus gastos o sube el estado de cuenta de tu tarjeta para verlos aquí, ordenados por categoría.
        </Text>
        <View className="items-center gap-2">
          <Pressable
            onPress={onAdd}
            className="flex-row items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 active:bg-neutral-800"
          >
            <Plus size={16} color={colors.white} />
            <Text className="text-sm font-bold text-white">Registrar gasto</Text>
          </Pressable>
          <NekoUploadHint
            label="Subir estado de cuenta o boleta"
            hint="NekoAI lee el documento y deja todos los gastos listos para confirmar."
          />
        </View>
      </View>
    );
  }

  return (
    <View className="gap-4">
      {/* Filtros */}
      <View className="gap-3">
        <FilterChips options={NATURE_FILTERS} value={nature} onChange={setNature} counts={natureCounts} />
        <SearchField value={search} onChange={setSearch} label="Buscar gasto" />
        <View className="flex-row gap-2">
          {accounts.length > 1 && (
            <View className="flex-1">
              <Select
                value={accountId ?? ''}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                emptyLabel="Todas las cuentas"
                placeholder="Todas las cuentas"
                onChange={(v) => setAccountId(v === '' ? null : Number(v))}
              />
            </View>
          )}
          <View className={accounts.length > 1 ? 'flex-1' : 'w-44'}>
            <Select value={sort} options={SORT_OPTIONS} onChange={(v) => v && setSort(v)} />
          </View>
        </View>
      </View>

      <CategoryBreakdown groups={legendGroups} selectedKey={categoryKey} onSelect={setCategoryKey} />

      {filtered.length === 0 ? (
        <View className="items-center rounded-3xl border border-neutral-100 bg-white p-8">
          <Text className="mb-2 text-center text-sm text-neutral-500">
            {search ? `No encontramos gastos que coincidan con "${search}".` : 'No hay gastos con estos filtros.'}
          </Text>
          {hasFilters && (
            <Pressable onPress={clearFilters} hitSlop={6}>
              <Text className="text-sm font-bold text-red-500">Limpiar filtros</Text>
            </Pressable>
          )}
        </View>
      ) : mode === 'categories' ? (
        <View className="gap-3">
          {groups.map((group) => (
            <CategoryGroupCard
              // Al filtrar por una sola categoría, se remonta abierta
              key={`${group.key}-${groups.length === 1}`}
              group={group}
              defaultOpen={groups.length === 1}
            />
          ))}
        </View>
      ) : (
        <TransactionsByDay transactions={filtered} sort={sort} />
      )}
    </View>
  );
}
