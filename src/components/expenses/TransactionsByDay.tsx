import { Text, View } from 'react-native';
import { formatCLP } from '../../lib/currency';
import { groupByDay, sortTransactions, type TransactionSort } from '../../lib/expenseCategories';
import type { ExpenseTransaction } from '../../services/expensesService';
import TransactionRow from './TransactionRow';

/** Lista cronológica (agrupada por día) o, si se ordena por monto, una lista única de mayor a menor. */
export default function TransactionsByDay({ transactions, sort }: { transactions: ExpenseTransaction[]; sort: TransactionSort }) {
  if (sort === 'amount') {
    return (
      <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
        {sortTransactions(transactions, 'amount').map((tx, index) => (
          <TransactionRow key={tx.id} tx={tx} divider={index > 0} />
        ))}
      </View>
    );
  }

  return (
    <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
      {groupByDay(transactions).map((day, index) => (
        <View key={day.day} className={index > 0 ? 'border-t border-neutral-100' : undefined}>
          <View className="flex-row items-center justify-between border-b border-neutral-100 bg-neutral-50 px-4 py-2">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">{day.label}</Text>
            <Text className="text-[11px] font-bold text-neutral-400">-{formatCLP(day.total)}</Text>
          </View>
          {day.items.map((tx, i) => (
            <TransactionRow key={tx.id} tx={tx} showDate={false} divider={i > 0} />
          ))}
        </View>
      ))}
    </View>
  );
}
