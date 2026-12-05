import { View } from 'react-native';
import type { ExpenseFilter, ExpenseSort } from '../../lib/expenseCalculations';
import { Select } from '../ui/form';
import { FilterChips, SearchField } from './filterControls';

const EXPENSE_FILTERS: { key: ExpenseFilter; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'installment', label: 'Cuotas' },
  { key: 'subscription', label: 'Suscripciones' },
];

const SORT_OPTIONS: { value: ExpenseSort; label: string }[] = [
  { value: 'date', label: 'Próximo cobro' },
  { value: 'amount', label: 'Mayor monto' },
  { value: 'name', label: 'Nombre (A-Z)' },
];

interface Props {
  value: ExpenseFilter;
  onChange: (filter: ExpenseFilter) => void;
  counts?: Partial<Record<ExpenseFilter, number>>;
  search: string;
  onSearchChange: (value: string) => void;
  sort: ExpenseSort;
  onSortChange: (value: ExpenseSort) => void;
}

export default function ExpenseFilters({ value, onChange, counts, search, onSearchChange, sort, onSortChange }: Props) {
  return (
    <View className="gap-3">
      <FilterChips options={EXPENSE_FILTERS} value={value} onChange={onChange} counts={counts} />
      <View className="flex-row gap-2">
        <View className="flex-1">
          <SearchField value={search} onChange={onSearchChange} label="Buscar egreso" />
        </View>
        <View className="w-40">
          <Select value={sort} options={SORT_OPTIONS} onChange={(v) => v && onSortChange(v)} />
        </View>
      </View>
    </View>
  );
}
