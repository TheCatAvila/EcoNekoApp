import type { Account } from '../../types/finance';

export const ACCOUNT_KIND_LABELS: Record<string, string> = {
  Checking: 'Cuenta corriente / vista',
  Prepaid: 'Prepago',
  Cash: 'Efectivo',
  CreditCard: 'Tarjeta de crédito',
  CreditLine: 'Línea de crédito',
  Savings: 'Ahorro',
};

/** Cuentas que pueden recibir transferencias (las que tienen datos de transferencia). */
export const canReceiveTransfers = (account: Account) =>
  account.typeName === 'Checking' || account.typeName === 'Prepaid' || account.typeName === 'Savings';

/** Uso del cupo: verde < 50 %, amarillo < 80 %, rojo desde 80 %. */
export function creditUsage(account: Account) {
  const limit = account.creditLimit ?? 0;
  const pct = limit > 0 ? Math.min(100, Math.max(0, (account.balance / limit) * 100)) : 0;
  const tone = pct >= 80 ? 'bg-red-500' : pct >= 50 ? 'bg-yellow-400' : 'bg-green-500';
  return { pct, tone };
}
