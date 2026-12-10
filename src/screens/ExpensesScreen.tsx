import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, LayoutList, PieChart, Plus } from 'lucide-react-native';

import { createSingleExpense, type NewSingleExpense } from '../services/expensesService';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import { TRANSACTIONS_CHANGED_EVENT } from '../services/transactionsService';
import { useExpenseDependencies } from '../hooks/useExpenseDependencies';
import { useMonthlyExpenses, type Period } from '../hooks/useMonthlyExpenses';
import { calculateMonthSummary } from '../lib/expenseCategories';
import { onAppEvents } from '../lib/events';

import AddExpenseModal from '../components/expenses/AddExpenseModal';
import AllExpensesView from '../components/expenses/AllExpensesView';
import MonthSelector, { currentPeriod, monthLabel, monthName } from '../components/expenses/MonthSelector';
import MonthSummaryCards from '../components/expenses/MonthSummaryCards';
import TransactionEditModal, { type EditableTransaction } from '../components/transactions/TransactionEditModal';
import { TransactionActionsContext } from '../components/transactions/TransactionActions';
import { Screen } from '../components/ui/Screen';
import NekoPageTip from '../components/neko/NekoPageTip';
import { PageHeader } from '../components/ui/PageHeader';
import { ActionButton } from '../components/ui/buttons';
import { SegmentedTabs } from '../components/ui/form';
import { colors } from '../components/ui/theme';

// v2 (etapa 3): las suscripciones y cuentas fijas viven en Compromisos (/compromisos)
type View_ = 'categorias' | 'movimientos';

const isView = (value: unknown): value is View_ => value === 'categorias' || value === 'movimientos';

/**
 * Egresos: todos los gastos del mes por categoría o como movimientos. Tocar un movimiento abre el editor
 * para corregirlo o eliminarlo. Las cuotas y suscripciones se ven en Compromisos.
 */
export default function ExpensesScreen() {
  // La vista se puede abrir desde otras pantallas: router.navigate('/egresos?vista=movimientos')
  const params = useLocalSearchParams<{ vista?: string }>();
  const view: View_ = isView(params.vista) ? params.vista : 'categorias';
  const setView = (next: View_) => router.setParams({ vista: next === 'categorias' ? undefined : next });

  const [period, setPeriod] = useState<Period>(currentPeriod);
  const [adding, setAdding] = useState(false);
  // Etapa 5 (#13): editar o eliminar un gasto tocando su fila
  const [editing, setEditing] = useState<EditableTransaction | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { cards, categories, handleCategoryCreated } = useExpenseDependencies();
  const monthly = useMonthlyExpenses(period);

  // Lo que NekoAI registra (borradores confirmados) o se edita en otra pantalla aparece sin recargar
  const { refresh: refreshMonth } = monthly;
  useEffect(
    () => onAppEvents([DRAFTS_CHANGED_EVENT, TRANSACTIONS_CHANGED_EVENT], () => refreshMonth()),
    [refreshMonth],
  );

  // v2 (etapa 4): solo movimientos reales. Las suscripciones ya no se proyectan aquí: viven en Compromisos
  // y su cobro llega con el estado de cuenta o la cartola (o con "Ya lo pagué").
  const monthTransactions = monthly.transactions;

  const monthSummary = useMemo(
    () => calculateMonthSummary(monthTransactions, monthly.monthIncome),
    [monthTransactions, monthly.monthIncome],
  );

  const handleAddSingle = async (payload: NewSingleExpense) => {
    await createSingleExpense(payload);
    monthly.refresh();
  };

  // Enlaces antiguos a /egresos?vista=fijos
  if (params.vista === 'fijos') return <Redirect href="/compromisos" />;

  return (
    <TransactionActionsContext.Provider value={setEditing}>
      <Screen
        contentClassName="p-4 gap-5 pb-24"
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await monthly.refresh();
          setRefreshing(false);
        }}
      >
        {editing && (
          <TransactionEditModal
            tx={editing}
            kind="expense"
            onClose={() => setEditing(null)}
            onChanged={() => {
              setEditing(null);
              monthly.refresh();
            }}
          />
        )}

        <AddExpenseModal
          open={adding}
          cards={cards}
          categories={categories}
          onClose={() => setAdding(false)}
          onSubmitSingle={handleAddSingle}
          onCategoryCreated={handleCategoryCreated}
        />

        <PageHeader
          title="Egresos"
          subtitle="Todos tus gastos del mes, ordenados por categoría"
          actions={
            <ActionButton
              onPress={() => setAdding(true)}
              icon={<Plus size={16} color={colors.white} />}
              label="Nuevo egreso"
            />
          }
        />
        <NekoPageTip pathname="/egresos" />

        <SegmentedTabs
          value={view}
          onChange={setView}
          tabs={[
            { value: 'categorias', label: 'Categorías', icon: <PieChart size={14} color={colors.neutral500} /> },
            { value: 'movimientos', label: 'Movimientos', icon: <LayoutList size={14} color={colors.neutral500} /> },
          ]}
        />
        <Pressable onPress={() => router.push('/compromisos')} className="-mt-2 flex-row items-center gap-1.5 self-start" hitSlop={6}>
          <CalendarClock size={14} color={colors.neutral500} />
          <Text className="text-xs font-bold text-neutral-500">Cuotas y suscripciones: ver Compromisos</Text>
        </Pressable>

        <View className="gap-4">
          <View className="items-center">
            <MonthSelector value={period} onChange={setPeriod} />
          </View>
          {!monthly.isLoading && !monthly.hasError && monthTransactions.length > 0 && (
            <MonthSummaryCards summary={monthSummary} monthName={monthName(period)} />
          )}
          <AllExpensesView
            // Remonta al cambiar de mes para limpiar filtros que ya no apliquen
            key={`${period.year}-${period.month}`}
            mode={view === 'movimientos' ? 'movements' : 'categories'}
            transactions={monthTransactions}
            isLoading={monthly.isLoading}
            hasError={monthly.hasError}
            periodLabel={monthLabel(period)}
            onReload={monthly.reload}
            onAdd={() => setAdding(true)}
          />
        </View>
      </Screen>
    </TransactionActionsContext.Provider>
  );
}
