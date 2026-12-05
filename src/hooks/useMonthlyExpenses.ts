import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getMonthlyExpenses,
  getMonthlyIncomeTotal,
  type ExpenseTransaction,
} from '../services/expensesService';

export interface Period {
  month: number; // 1-12
  year: number;
}

/** Todos los gastos del mes (más el ingreso del mes, para el % comprometido). */
export function useMonthlyExpenses(period: Period) {
  const [transactions, setTransactions] = useState<ExpenseTransaction[]>([]);
  const [monthIncome, setMonthIncome] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  // Evita que una respuesta lenta de otro mes pise la del mes seleccionado
  const requestId = useRef(0);

  /** silent = true: refresca sin mostrar el spinner (ej: después de registrar un gasto). */
  const load = useCallback(async (silent: boolean) => {
    const id = ++requestId.current;
    if (!silent) setIsLoading(true);
    const [expensesRes, incomeRes] = await Promise.allSettled([
      getMonthlyExpenses(period.month, period.year),
      getMonthlyIncomeTotal(period.month, period.year),
    ]);
    if (id !== requestId.current) return;

    if (expensesRes.status === 'fulfilled') {
      setTransactions(expensesRes.value);
      setHasError(false);
    } else {
      setTransactions([]);
      setHasError(true);
    }
    setMonthIncome(incomeRes.status === 'fulfilled' ? incomeRes.value : null);
    setIsLoading(false);
  }, [period.month, period.year]);

  const reload = useCallback(() => load(false), [load]);
  const refresh = useCallback(() => load(true), [load]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { transactions, monthIncome, isLoading, hasError, reload, refresh };
}
