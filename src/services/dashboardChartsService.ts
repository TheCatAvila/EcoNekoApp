import { request } from '../lib/apiClient';
import { buildQuery } from '../lib/query';

/*
 * Datos para los gráficos del home. Usa el mismo endpoint que Ingresos:
 *   GET /Transactions/me?type={1|2}&month=M&year=YYYY
 *   type 1 = Ingreso, type 2 = Gasto (TransactionType del backend)
 *
 * Se piden los últimos N meses por separado (N × 2 llamadas en paralelo).
 * Si más adelante existe un endpoint agregado (ej. GET /Dashboard/charts),
 * basta con reemplazar getChartTransactions y mantener la forma de salida.
 */

const TYPE_INCOME = 1;
const TYPE_EXPENSE = 2;

export interface ChartTransaction {
  id: number;
  amount: number;
  description?: string | null;
  categoryName?: string | null;
  transactionDate: string;
  isPending?: boolean;
}

export interface MonthTransactions {
  month: number;
  year: number;
  incomes: ChartTransaction[];
  expenses: ChartTransaction[];
  /** true si alguna de las dos llamadas del mes falló (el mes se muestra igual, pero incompleto). */
  failed: boolean;
}

const fetchType = async (type: number, month: number, year: number) => {
  const params = buildQuery({ type: String(type), month: String(month), year: String(year) });
  const list = await request<ChartTransaction[]>(`/Transactions/me?${params}`, { auth: true });
  // Los ingresos fijos "por recibir" aún no son dinero real: se excluyen.
  return (list ?? []).filter((t) => !t.isPending);
};

/** Totales de un mes calculados en el backend (mismas cifras que el dashboard). */
export interface MonthlyFlowTotal {
  year: number;
  month: number;
  /** Ganaste: ingresos confirmados. */
  income: number;
  /** v2 (etapa 6): gastaste según tus saldos (los traspasos entre tus cuentas no cuentan). Incluye lo sin clasificar. */
  expenses: number;
  loanPayments: number;
  /** Gastos anotados por categoría. */
  categorized?: number;
  /** Lo que muestran tus saldos pero no está anotado. */
  unclassified?: number;
}

/**
 * GET /Dashboard/monthly-flow: "Ganaste vs gastaste" por mes, con el mismo cálculo del resumen del periodo
 * (v2, etapa 6: gastaste sale de los saldos).
 */
export const getMonthlyFlowTotals = (months = 6) =>
  request<MonthlyFlowTotal[]>(`/Dashboard/monthly-flow?months=${months}`, { auth: true });

/** Últimos `monthsBack` meses (incluye el actual), del más antiguo al más reciente. */
export async function getChartTransactions(monthsBack = 6): Promise<MonthTransactions[]> {
  const today = new Date();
  const periods = Array.from({ length: monthsBack }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (monthsBack - 1 - i), 1);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  });

  const results = await Promise.all(
    periods.map(async ({ month, year }) => {
      const [inc, exp] = await Promise.allSettled([
        fetchType(TYPE_INCOME, month, year),
        fetchType(TYPE_EXPENSE, month, year),
      ]);
      return {
        month,
        year,
        incomes: inc.status === 'fulfilled' ? inc.value : [],
        expenses: exp.status === 'fulfilled' ? exp.value : [],
        failed: inc.status === 'rejected' || exp.status === 'rejected',
      };
    })
  );

  if (results.every((r) => r.failed)) {
    throw new Error('No se pudieron cargar los movimientos.');
  }
  return results;
}
