import { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CalendarClock, LayoutList, PieChart, Plus } from 'lucide-react-native';

import type { FixedExpense } from '../services/fixedExpensesService';
import { createSingleExpense, type NewSingleExpense } from '../services/expensesService';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import { TRANSACTIONS_CHANGED_EVENT } from '../services/transactionsService';
import { useExpenseDependencies } from '../hooks/useExpenseDependencies';
import { useFixedExpenses, type NewFixedExpense } from '../hooks/useFixedExpenses';
import { useMonthlyExpenses, type Period } from '../hooks/useMonthlyExpenses';
import { calculateMonthSummary, projectSubscriptions } from '../lib/expenseCategories';
import { getErrorMessage } from '../lib/apiClient';
import { onAppEvents } from '../lib/events';

import AddExpenseModal, { type ExpenseKind } from '../components/expenses/AddExpenseModal';
import AllExpensesView from '../components/expenses/AllExpensesView';
import FixedExpensesView from '../components/expenses/FixedExpensesView';
import MonthSelector, { currentPeriod, monthLabel, monthName } from '../components/expenses/MonthSelector';
import MonthSummaryCards from '../components/expenses/MonthSummaryCards';
import TransactionEditModal, { type EditableTransaction } from '../components/transactions/TransactionEditModal';
import { TransactionActionsContext } from '../components/transactions/TransactionActions';
import { Screen } from '../components/ui/Screen';
import { confirm } from '../components/ui/feedback';
import NekoPageTip from '../components/neko/NekoPageTip';
import { PageHeader } from '../components/ui/PageHeader';
import { ActionButton } from '../components/ui/buttons';
import { SegmentedTabs } from '../components/ui/form';
import { colors } from '../components/ui/theme';

type View_ = 'categorias' | 'movimientos' | 'fijos';

const isView = (value: unknown): value is View_ => value === 'categorias' || value === 'movimientos' || value === 'fijos';

/**
 * Egresos (etapa 5 de la web): todos los gastos del mes por categoría o como movimientos, y la vista
 * de cuotas y suscripciones. Tocar un movimiento abre el editor para corregirlo o eliminarlo.
 */
export default function ExpensesScreen() {
  // La vista se puede abrir desde otras pantallas: router.navigate('/egresos?vista=fijos')
  const params = useLocalSearchParams<{ vista?: string }>();
  const view: View_ = isView(params.vista) ? params.vista : 'categorias';
  const setView = (next: View_) => router.setParams({ vista: next === 'categorias' ? undefined : next });

  const [period, setPeriod] = useState<Period>(currentPeriod);
  const [modalKind, setModalKind] = useState<ExpenseKind | null>(null);
  // Etapa 5 (#13): editar o eliminar un gasto tocando su fila
  const [editing, setEditing] = useState<EditableTransaction | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const { cards, categories, summary, handleCategoryCreated } = useExpenseDependencies();
  const fixed = useFixedExpenses();
  const monthly = useMonthlyExpenses(period);

  // Lo que NekoAI registra (borradores confirmados) o se edita en otra pantalla aparece sin recargar
  const { refresh: refreshMonth } = monthly;
  const { reload: reloadFixed } = fixed;
  useEffect(
    () =>
      onAppEvents([DRAFTS_CHANGED_EVENT, TRANSACTIONS_CHANGED_EVENT], () => {
        refreshMonth();
        reloadFixed();
      }),
    [refreshMonth, reloadFixed],
  );

  // Gastos del mes + suscripciones activas (el backend aún no crea su movimiento mensual)
  const monthTransactions = useMemo(
    () => [...monthly.transactions, ...projectSubscriptions(fixed.expenses, period, monthly.transactions)],
    [monthly.transactions, fixed.expenses, period],
  );

  const monthSummary = useMemo(
    () => calculateMonthSummary(monthTransactions, monthly.monthIncome),
    [monthTransactions, monthly.monthIncome],
  );

  const handleAddFixed = async (payload: NewFixedExpense) => {
    await fixed.addExpense(payload);
    monthly.refresh(); // las cuotas/suscripciones nuevas también generan movimientos del mes
  };

  const handleAddSingle = async (payload: NewSingleExpense) => {
    await createSingleExpense(payload);
    monthly.refresh();
  };

  const handleDeleteFixed = async (expense: FixedExpense) => {
    const ok = await confirm('Eliminar egreso', `¿Eliminar "${expense.name}" de tus cuotas y suscripciones?`, {
      confirmText: 'Eliminar',
    });
    if (!ok) return;
    try {
      await fixed.removeExpense(expense);
      monthly.refresh();
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'No se pudo eliminar el egreso. Inténtalo nuevamente.'));
    }
  };

  return (
    <TransactionActionsContext.Provider value={setEditing}>
      <Screen
        contentClassName="p-4 gap-5 pb-24"
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await Promise.all([monthly.refresh(), fixed.reload()]);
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
              fixed.reload();
            }}
          />
        )}

        <AddExpenseModal
          // Al abrir, el modal se reinicia en el tipo que corresponde a la vista (gasto o cuotas)
          open={modalKind !== null}
          cards={cards}
          categories={categories}
          initialKind={modalKind ?? 'single'}
          onClose={() => setModalKind(null)}
          onSubmit={handleAddFixed}
          onSubmitSingle={handleAddSingle}
          onCategoryCreated={handleCategoryCreated}
        />

        <PageHeader
          title="Egresos"
          subtitle="Todos tus gastos del mes, ordenados por categoría"
          actions={
            <ActionButton
              onPress={() => setModalKind(view === 'fijos' ? 'installment' : 'single')}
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
            { value: 'fijos', label: 'Fijos', icon: <CalendarClock size={14} color={colors.neutral500} /> },
          ]}
        />

        {view === 'fijos' ? (
          <FixedExpensesView
            expenses={fixed.expenses}
            cards={cards}
            totalIncome={summary?.totalIncome ?? null}
            isLoading={fixed.isLoading}
            hasError={fixed.hasError}
            deletingKey={fixed.deletingKey}
            onReload={fixed.reload}
            onDelete={handleDeleteFixed}
            onAdd={() => setModalKind('installment')}
          />
        ) : (
          <View className="gap-4">
            {/* Las cuotas y suscripciones activas no dependen del mes */}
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
              onAdd={() => setModalKind('single')}
            />
          </View>
        )}
      </Screen>
    </TransactionActionsContext.Provider>
  );
}
