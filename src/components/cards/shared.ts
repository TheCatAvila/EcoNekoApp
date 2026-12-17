import type { Account } from '../../types/finance';

export interface Bank {
  id: number;
  name: string;
  logoUrl?: string | null;
  brandColor?: string | null;
}

// Los tipos de estados de cuenta viven en services/statementsService.ts

export const ACCOUNT_TYPE = {
  Checking: 1,
  Prepaid: 2,
  Cash: 3,
  CreditCard: 4,
  CreditLine: 5,
  Savings: 7,
} as const;

export const ACCOUNT_TYPE_OPTIONS = [
  { value: ACCOUNT_TYPE.Checking as number, label: 'Cuenta corriente / vista' },
  { value: ACCOUNT_TYPE.CreditCard as number, label: 'Tarjeta de crédito' },
  { value: ACCOUNT_TYPE.CreditLine as number, label: 'Línea de crédito' },
  { value: ACCOUNT_TYPE.Prepaid as number, label: 'Prepago' },
  { value: ACCOUNT_TYPE.Cash as number, label: 'Efectivo (billetera)' },
  { value: ACCOUNT_TYPE.Savings as number, label: 'Ahorro (depósito, Fintual, cuenta de ahorro)' },
];

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  Checking: 'Cuenta corriente',
  Prepaid: 'Prepago',
  Cash: 'Efectivo',
  CreditCard: 'Tarjeta de crédito',
  CreditLine: 'Línea de crédito',
  Loan: 'Crédito',
  Savings: 'Ahorro',
};

export const BRAND_OPTIONS = [
  { value: 0, label: 'Sin especificar' },
  { value: 1, label: 'Visa' },
  { value: 2, label: 'Mastercard' },
  { value: 3, label: 'American Express' },
];

export const canHaveCards = (account: Account) =>
  account.typeName !== 'Cash' && account.typeName !== 'Loan' && account.typeName !== 'Savings';

export const isLiquidAccount = (account: Account) =>
  account.typeName === 'Checking' || account.typeName === 'Prepaid' || account.typeName === 'Cash';

/* ───────────── Agrupación por tipo de cuenta ───────────── */

export type AccountGroupKey = 'credit' | 'checking' | 'prepaid' | 'cash' | 'savings' | 'loan' | 'other';

export interface AccountGroup {
  key: AccountGroupKey;
  title: string;
  shortLabel: string;
  description: string;
}

/** Orden en que se muestran los grupos en "Todas". */
export const ACCOUNT_GROUPS: AccountGroup[] = [
  { key: 'credit', title: 'Tarjetas y líneas de crédito', shortLabel: 'Crédito', description: 'Cupos, pagos del mes y estados de cuenta' },
  { key: 'checking', title: 'Cuentas corrientes y vista', shortLabel: 'Cuentas', description: 'Tu dinero disponible en el banco' },
  { key: 'prepaid', title: 'Prepago', shortLabel: 'Prepago', description: 'Tarjetas y cuentas de prepago' },
  { key: 'cash', title: 'Efectivo', shortLabel: 'Efectivo', description: 'Billeteras y dinero en mano' },
  { key: 'savings', title: 'Ahorro', shortLabel: 'Ahorro', description: 'Suma a tu patrimonio, pero no cuenta como plata para gastar' },
  { key: 'loan', title: 'Créditos', shortLabel: 'Créditos', description: 'Consumo, hipotecario y automotriz · no usan cupo de tarjetas' },
  { key: 'other', title: 'Otras cuentas', shortLabel: 'Otras', description: '' },
];

export const getAccountGroupKey = (account: Account): AccountGroupKey => {
  switch (account.typeName) {
    case 'CreditCard':
    case 'CreditLine':
      return 'credit';
    case 'Checking':
      return 'checking';
    case 'Prepaid':
      return 'prepaid';
    case 'Cash':
      return 'cash';
    case 'Savings':
      return 'savings';
    case 'Loan':
      return 'loan';
    default:
      return account.isCreditAccount ? 'credit' : 'other';
  }
};
