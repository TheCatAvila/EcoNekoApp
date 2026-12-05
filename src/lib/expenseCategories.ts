import {
  Car,
  CircleHelp,
  Ellipsis,
  Gamepad2,
  GraduationCap,
  HeartPulse,
  House,
  Cat,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Tv,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import { getExpenseNature, type ExpenseTransaction } from '../services/expensesService';
import type { FixedExpense } from '../services/fixedExpensesService';
import { parseLocalDate, toISODate } from './dates';

/* ───────────── Estilo por categoría ───────────── */

export interface CategoryStyle {
  Icon: LucideIcon;
  /** Clases del chip del icono (fondo + color). */
  chip: string;
  /** Color del ícono (en RN el color va como prop, no como clase). */
  iconColor: string;
  /** Color sólido para barras y leyenda. */
  color: string;
}

/** Claves = `Icon` que guarda el backend en TransactionCategory (seed de categorías globales). */
const STYLE_BY_ICON: Record<string, CategoryStyle> = {
  'shopping-cart': { Icon: ShoppingCart, chip: 'bg-green-100 text-green-700', iconColor: '#15803d', color: '#16a34a' },
  utensils: { Icon: Utensils, chip: 'bg-orange-100 text-orange-600', iconColor: '#ea580c', color: '#f97316' },
  car: { Icon: Car, chip: 'bg-sky-100 text-sky-600', iconColor: '#0284c7', color: '#0ea5e9' },
  home: { Icon: House, chip: 'bg-amber-100 text-amber-700', iconColor: '#b45309', color: '#f59e0b' },
  'heart-pulse': { Icon: HeartPulse, chip: 'bg-rose-100 text-rose-600', iconColor: '#e11d48', color: '#f43f5e' },
  'gamepad-2': { Icon: Gamepad2, chip: 'bg-violet-100 text-violet-600', iconColor: '#7c3aed', color: '#8b5cf6' },
  tv: { Icon: Tv, chip: 'bg-fuchsia-100 text-fuchsia-600', iconColor: '#c026d3', color: '#d946ef' },
  'shopping-bag': { Icon: ShoppingBag, chip: 'bg-indigo-100 text-indigo-600', iconColor: '#4f46e5', color: '#6366f1' },
  cat: { Icon: Cat, chip: 'bg-yellow-100 text-yellow-700', iconColor: '#a16207', color: '#eab308' },
  'graduation-cap': { Icon: GraduationCap, chip: 'bg-teal-100 text-teal-600', iconColor: '#0d9488', color: '#14b8a6' },
  'more-horizontal': { Icon: Ellipsis, chip: 'bg-neutral-100 text-neutral-500', iconColor: '#737373', color: '#a3a3a3' },
};

/** Categorías personalizadas (icono "tag"): color estable según su nombre. */
const CUSTOM_STYLES: CategoryStyle[] = [
  { Icon: Tag, chip: 'bg-cyan-100 text-cyan-700', iconColor: '#0e7490', color: '#06b6d4' },
  { Icon: Tag, chip: 'bg-lime-100 text-lime-700', iconColor: '#4d7c0f', color: '#84cc16' },
  { Icon: Tag, chip: 'bg-emerald-100 text-emerald-700', iconColor: '#047857', color: '#10b981' },
  { Icon: Tag, chip: 'bg-blue-100 text-blue-600', iconColor: '#2563eb', color: '#3b82f6' },
  { Icon: Tag, chip: 'bg-purple-100 text-purple-600', iconColor: '#9333ea', color: '#a855f7' },
  { Icon: Tag, chip: 'bg-red-100 text-red-600', iconColor: '#dc2626', color: '#ef4444' },
];

const UNCATEGORIZED_STYLE: CategoryStyle = {
  Icon: CircleHelp,
  chip: 'bg-neutral-100 text-neutral-400', iconColor: '#a3a3a3',
  color: '#d4d4d4',
};

const hash = (text: string) => [...text].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 7);

export function getCategoryStyle(icon?: string | null, name?: string | null): CategoryStyle {
  if (!name) return UNCATEGORIZED_STYLE;
  if (icon && STYLE_BY_ICON[icon]) return STYLE_BY_ICON[icon];
  return CUSTOM_STYLES[hash(name) % CUSTOM_STYLES.length];
}

/* ───────────── Filtros ───────────── */

export type NatureFilter = 'all' | 'variable' | 'fixed';
export type TransactionSort = 'date' | 'amount';

export interface TransactionQuery {
  search?: string;
  accountId?: number | null;
  categoryKey?: string | null;
  nature?: NatureFilter;
}

export const UNCATEGORIZED_KEY = 'sin-categoria';

export const categoryKeyOf = (tx: ExpenseTransaction) =>
  tx.categoryId != null ? `cat-${tx.categoryId}` : UNCATEGORIZED_KEY;

export const isFixedExpense = (tx: ExpenseTransaction) => {
  const nature = getExpenseNature(tx);
  return nature === 'installment' || nature === 'subscription';
};

const normalize = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function filterTransactions(
  list: ExpenseTransaction[],
  { search = '', accountId = null, categoryKey = null, nature = 'all' }: TransactionQuery
): ExpenseTransaction[] {
  const term = normalize(search);
  return list.filter((tx) => {
    if (accountId != null && tx.accountId !== accountId) return false;
    if (categoryKey && categoryKeyOf(tx) !== categoryKey) return false;
    if (nature === 'fixed' && !isFixedExpense(tx)) return false;
    if (nature === 'variable' && isFixedExpense(tx)) return false;
    if (term) {
      const haystack = normalize(
        [tx.description, tx.categoryName, tx.accountName, tx.cardName].filter(Boolean).join(' ')
      );
      if (!haystack.includes(term)) return false;
    }
    return true;
  });
}

/* ───────────── Fechas ───────────── */

/** El backend guarda la fecha en UTC: la parte YYYY-MM-DD es el día real del movimiento. */
export const txDay = (tx: ExpenseTransaction) => tx.transactionDate.slice(0, 10);

const SORTERS: Record<TransactionSort, (a: ExpenseTransaction, b: ExpenseTransaction) => number> = {
  date: (a, b) => txDay(b).localeCompare(txDay(a)) || b.id - a.id,
  amount: (a, b) => b.amount - a.amount,
};

export const sortTransactions = (list: ExpenseTransaction[], sort: TransactionSort) =>
  [...list].sort(SORTERS[sort]);

/* ───────────── Agrupaciones ───────────── */

export interface CategoryGroup {
  key: string;
  name: string;
  style: CategoryStyle;
  /** Gastado (sin cuotas programadas). */
  spent: number;
  /** Cuotas del mes aún no facturadas. */
  scheduled: number;
  /** spent + scheduled: base del porcentaje. */
  total: number;
  share: number;
  items: ExpenseTransaction[];
}

/** Agrupa por categoría, de mayor a menor monto. */
export function groupByCategory(
  list: ExpenseTransaction[],
  sort: TransactionSort = 'date'
): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();

  for (const tx of list) {
    const key = categoryKeyOf(tx);
    const name = tx.categoryName?.trim() || 'Sin categoría';
    const group = groups.get(key) ?? {
      key,
      name,
      style: getCategoryStyle(tx.categoryIcon, tx.categoryName),
      spent: 0,
      scheduled: 0,
      total: 0,
      share: 0,
      items: [],
    };
    group.items.push(tx);
    if (tx.isPending) group.scheduled += tx.amount;
    else group.spent += tx.amount;
    group.total += tx.amount;
    groups.set(key, group);
  }

  const grand = list.reduce((acc, tx) => acc + tx.amount, 0);
  return Array.from(groups.values())
    .map((g) => ({ ...g, share: grand > 0 ? g.total / grand : 0, items: sortTransactions(g.items, sort) }))
    .sort((a, b) => b.total - a.total);
}

export interface DayGroup {
  day: string; // YYYY-MM-DD
  label: string;
  total: number;
  items: ExpenseTransaction[];
}

const todayKey = () => toISODate(new Date());

export function dayLabel(day: string): string {
  const today = todayKey();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === today) return 'Hoy';
  if (day === toISODate(yesterday)) return 'Ayer';
  const label = parseLocalDate(day).toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Agrupa por día, del más reciente al más antiguo. */
export function groupByDay(list: ExpenseTransaction[]): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const tx of sortTransactions(list, 'date')) {
    const day = txDay(tx);
    const group = groups.get(day) ?? { day, label: dayLabel(day), total: 0, items: [] };
    group.items.push(tx);
    group.total += tx.amount;
    groups.set(day, group);
  }
  return Array.from(groups.values());
}

/* ───────────── Resumen del mes ───────────── */

export interface MonthSummary {
  spent: number;
  spentCount: number;
  scheduled: number;
  scheduledCount: number;
  /** spent + scheduled */
  total: number;
  fixedTotal: number;
  variableTotal: number;
  incomePercentage: number | null;
  topCategory: CategoryGroup | null;
}

export function calculateMonthSummary(
  list: ExpenseTransaction[],
  monthIncome: number | null
): MonthSummary {
  const effective = list.filter((tx) => !tx.isPending);
  const scheduledList = list.filter((tx) => tx.isPending);
  const spent = effective.reduce((acc, tx) => acc + tx.amount, 0);
  const scheduled = scheduledList.reduce((acc, tx) => acc + tx.amount, 0);
  const fixedTotal = list.filter(isFixedExpense).reduce((acc, tx) => acc + tx.amount, 0);
  const total = spent + scheduled;

  return {
    spent,
    spentCount: effective.length,
    scheduled,
    scheduledCount: scheduledList.length,
    total,
    fixedTotal,
    variableTotal: total - fixedTotal,
    incomePercentage: monthIncome && monthIncome > 0 ? Math.round((spent / monthIncome) * 100) : null,
    topCategory: groupByCategory(list)[0] ?? null,
  };
}

/* ───────────── Suscripciones proyectadas ───────────── */

/**
 * Desde la etapa 4 el backend registra cada cobro de suscripción cuando llega su fecha. Para que la
 * vista muestre también los cobros que AÚN no llegan, cada suscripción activa se agrega al mes actual
 * y a los futuros (no a los pasados). Si el mes ya trae el cobro real (mismo nombre), no se duplica.
 */
export function projectSubscriptions(
  fixedExpenses: FixedExpense[],
  period: { month: number; year: number },
  existing: ExpenseTransaction[]
): ExpenseTransaction[] {
  const today = new Date();
  const monthsFromNow = (period.year - today.getFullYear()) * 12 + (period.month - (today.getMonth() + 1));
  if (monthsFromNow < 0) return [];

  const alreadyRecorded = new Set(
    existing
      .filter((tx) => getExpenseNature(tx) === 'subscription')
      .map((tx) => normalize(tx.description))
  );
  const lastDay = new Date(period.year, period.month, 0).getDate();
  const todayIso = toISODate(today);

  return fixedExpenses
    .filter((e) => e.type === 'subscription' && !alreadyRecorded.has(normalize(e.name)))
    .map((e) => {
      const chargeDay = Math.min(Number(e.nextChargeDate.slice(8, 10)) || 1, lastDay);
      const day = `${period.year}-${String(period.month).padStart(2, '0')}-${String(chargeDay).padStart(2, '0')}`;
      return {
        id: -1_000_000 - e.id, // negativo: nunca choca con ids reales
        accountId: e.accountId ?? 0,
        accountName: e.accountName ?? e.cardAlias,
        cardId: e.cardId > 0 ? e.cardId : null,
        cardName: e.cardName ?? null,
        categoryId: e.categoryId ?? null,
        categoryName: e.categoryName ?? null,
        categoryIcon: e.categoryIcon ?? null,
        amount: e.monthlyAmount,
        description: e.name,
        transactionDate: day,
        isPending: day > todayIso,
        isCommittedExpense: true,
        isProjected: true,
      };
    });
}
