// Tipos compartidos de finanzas.
// En la versión web, Account/CardItem vivían en CardsPage y DashboardHomeData en
// DashboardHome; aquí se centralizan para que los hooks no dependan de pantallas.
import type { AccountFreshness, BalanceSnapshot } from '../services/guideService';

export interface Card {
  id: number;
  alias: string;
  name?: string;
  accountId: number;
  bankName?: string | null;
  cardModel?: string | null;
  typeName: string;
  // Datos extra que vienen de /Accounts/me (permiten distinguir tarjetas con el mismo alias)
  accountName?: string | null;
  accountTypeName?: string | null; // Checking | Prepaid | Cash | CreditCard | CreditLine | Loan
  isCreditAccount?: boolean;
  cardTypeName?: string | null; // Credit | Debit | Prepaid
  brandName?: string | null; // Unknown | Visa | Mastercard | Amex
  lastFourDigits?: string | null;
  isActive?: boolean;
  /** Cupo disponible (crédito) o saldo (débito/prepago) de la cuenta. */
  availableAmount?: number | null;
}

export interface Summary {
  totalIncome: number;
}

export interface CardItem {
  id: number;
  accountId: number;
  accountName: string;
  bankName?: string | null;
  name: string;
  cardTypeCode: number;
  cardTypeName: string; // Credit | Debit | Prepaid
  brandCode: number;
  brandName: string; // Unknown | Visa | Mastercard | Amex
  lastFourDigits?: string | null;
  /** Diseño del catálogo (null = diseño generado con el color del banco). */
  cardProductId?: number | null;
  productName?: string | null;
  /** Imagen real del plástico (ruta relativa o URL). */
  imageUrl?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface Account {
  id: number;
  bankId?: number | null;
  bankName?: string | null;
  /** Logo del banco (ruta relativa o URL) y color de su marca. */
  bankLogoUrl?: string | null;
  bankColor?: string | null;
  name: string;
  typeCode: number;
  typeName: string; // Checking | Prepaid | Cash | CreditCard | CreditLine | Loan | Savings
  currency: string;
  isCreditAccount: boolean;
  balance: number;
  creditLimit: number | null;
  availableCredit: number | null;
  paymentRequiredThisMonth: number;
  billingDay?: number | null;
  dueDay?: number | null;
  createdAt: string;
  cards: CardItem[];
  /** v2: última foto del saldo o cupo y qué tan actual es. */
  latestSnapshot?: BalanceSnapshot | null;
  freshness?: AccountFreshness | null;
  /** v2 (tarjetas): cuotas que vienen en el próximo estado de cuenta. */
  nextStatementInstallments?: number | null;
  /** v2 (tarjetas): compras del ciclo que aún no salen en un estado de cuenta. */
  unbilledPurchases?: number | null;
}

// Alineado con DashboardHomeDto / SafeToSpendDto del backend (GET /Dashboard/home)
export type CreditHealth = 'Healthy' | 'Warning' | 'Danger';

export interface SafeToSpend {
  safeLiquidBalance: number;
  isInLiquidityDeficit: boolean;
  pendingLiquidSubscriptions: number;
  unpaidBilledStatements: number;
  healthyCreditMargin: number;
  estimatedPaymentCapacity: number;
  /** Abonos al cupo del ciclo en curso hechos este mes (ya descontados de la capacidad de pago). */
  cardPrepaymentsMade?: number;
  openStatementsTotalBilled: number;
  remainingDaysInMonth: number;
  dailySafeLiquidSpend: number;
  dailyHealthyCreditSpend: number;
  /** Cuotas de créditos del mes aún no pagadas. */
  pendingLoanPayments: number;
  /** Cheques emitidos pendientes de cobro. */
  pendingIssuedCheques: number;
}

export interface DashboardHomeData {
  month: number;
  year: number;
  totalMonthlyIncome: number;
  totalMonthlyExpenses: number;
  liquidBalance: number;
  totalCreditUsed: number;
  totalAvailableCredit: number;
  totalCreditLimit: number;
  creditUtilizationRatio: number;
  creditHealthSemaphore: CreditHealth;
  /** Deuda total en créditos (consumo, hipotecario, automotriz). No forma parte del cupo. */
  totalLoanDebt: number;
  safeToSpend: SafeToSpend;
}
