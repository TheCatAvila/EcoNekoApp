import type {
  ChartTransaction,
  MonthlyFlowTotal,
  MonthTransactions,
} from '../services/dashboardChartsService';
import { parseLocalDate } from './dates';

export interface MonthlyFlowPoint {
  key: string;
  label: string; // "nov"
  fullLabel: string; // "Noviembre 2026"
  income: number;
  expense: number;
  balance: number;
  /** v2: parte de lo gastado que no está anotada. */
  unclassified: number;
  incomplete: boolean;
}

export interface WeekdayPoint {
  index: number; // 0 = lunes
  short: string;
  long: string;
  plural: string;
  total: number;
  count: number;
}

export interface CategoryPoint {
  name: string;
  total: number;
  share: number; // 0–1
  count: number;
}

const WEEKDAYS = [
  { short: 'Lun', long: 'Lunes', plural: 'lunes' },
  { short: 'Mar', long: 'Martes', plural: 'martes' },
  { short: 'Mié', long: 'Miércoles', plural: 'miércoles' },
  { short: 'Jue', long: 'Jueves', plural: 'jueves' },
  { short: 'Vie', long: 'Viernes', plural: 'viernes' },
  { short: 'Sáb', long: 'Sábado', plural: 'sábados' },
  { short: 'Dom', long: 'Domingo', plural: 'domingos' },
];

const amountOf = (t: ChartTransaction) => Math.abs(Number(t.amount) || 0);
const sum = (list: ChartTransaction[]) => list.reduce((acc, t) => acc + amountOf(t), 0);

/** Fecha local a partir de "YYYY-MM-DD" o "YYYY-MM-DDTHH:mm:ss" (sin desfase de zona horaria). */
const localDate = (iso: string) => parseLocalDate(iso.slice(0, 10));

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Si llegan los totales del backend (`totals`), el gráfico usa esas cifras (iguales al dashboard);
 * si ese endpoint falla, se calculan con los movimientos del mes como antes.
 */
export function buildMonthlyFlow(
  months: MonthTransactions[],
  totals?: MonthlyFlowTotal[] | null
): MonthlyFlowPoint[] {
  const byKey = new Map((totals ?? []).map((t) => [`${t.year}-${t.month}`, t]));
  return months.map((m) => {
    const date = new Date(m.year, m.month - 1, 1);
    const total = byKey.get(`${m.year}-${m.month}`);
    const income = total ? total.income : sum(m.incomes);
    const expense = total ? total.expenses : sum(m.expenses);
    return {
      key: `${m.year}-${m.month}`,
      label: date.toLocaleDateString('es-CL', { month: 'short' }).replace('.', ''),
      fullLabel: `${capitalize(date.toLocaleDateString('es-CL', { month: 'long' }))} ${m.year}`,
      income,
      expense,
      balance: income - expense,
      unclassified: total?.unclassified ?? 0,
      incomplete: total ? false : m.failed,
    };
  });
}

export function buildWeekdaySpending(expenses: ChartTransaction[]): WeekdayPoint[] {
  const points = WEEKDAYS.map((w, index) => ({ ...w, index, total: 0, count: 0 }));
  for (const t of expenses) {
    // getDay(): 0 = domingo → lo llevamos a 0 = lunes
    const idx = (localDate(t.transactionDate).getDay() + 6) % 7;
    points[idx].total += amountOf(t);
    points[idx].count += 1;
  }
  return points;
}

/** Top `limit` categorías; el resto se agrupa en "Otras". */
export function buildCategorySpending(expenses: ChartTransaction[], limit = 5): CategoryPoint[] {
  const map = new Map<string, { total: number; count: number }>();
  for (const t of expenses) {
    const name = t.categoryName?.trim() || 'Sin categoría';
    const entry = map.get(name) ?? { total: 0, count: 0 };
    entry.total += amountOf(t);
    entry.count += 1;
    map.set(name, entry);
  }

  const grand = Array.from(map.values()).reduce((acc, e) => acc + e.total, 0);
  const sorted = Array.from(map.entries())
    .map(([name, e]) => ({ name, ...e, share: grand > 0 ? e.total / grand : 0 }))
    .sort((a, b) => b.total - a.total);

  if (sorted.length <= limit + 1) return sorted;

  const rest = sorted.slice(limit);
  const others = rest.reduce(
    (acc, c) => ({ total: acc.total + c.total, count: acc.count + c.count }),
    { total: 0, count: 0 }
  );
  return [
    ...sorted.slice(0, limit),
    { name: `Otras (${rest.length})`, ...others, share: grand > 0 ? others.total / grand : 0 },
  ];
}

/** Escala "bonita" para el eje Y: devuelve máximo redondeado y ticks. */
export function niceScale(maxValue: number, tickCount = 4) {
  if (maxValue <= 0) return { max: 1, ticks: [0] };
  const rawStep = maxValue / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude;
  const max = Math.ceil(maxValue / step) * step;
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  return { max, ticks };
}

/** Barra con esquinas superiores redondeadas, anclada a la base. */
export function topRoundedBar(x: number, y: number, w: number, h: number, r = 4) {
  if (h <= 0) return '';
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}
