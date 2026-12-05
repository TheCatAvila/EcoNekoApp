// Cómo se muestra cada tipo de borrador de NekoAI: ícono, título grande, filas de detalle y
// qué le falta para poder confirmarlo. Es la parte "sin pantalla" de DraftCard de la web,
// separada para que la usen la tarjeta, "Confirmar todo" y la bandeja sin importarse entre sí.
import {
  ArrowLeftRight,
  Banknote,
  CalendarClock,
  CalendarPlus,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Landmark,
  Layers,
  PenLine,
  Repeat,
  Scale,
  ShoppingBag,
  Trash,
  TrendingUp,
} from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { parseLocalDate } from '../../lib/dates';
import { colors } from '../ui/theme';
import {
  ACCOUNT_TYPE_LABELS,
  LOAN_TYPE_LABELS,
  chequeStatusChangeText,
  frequencyText,
  incomeFrequencyText,
  isDocumentDraft,
  recurringIncomeChangeText,
  type AiDraft,
  type AiDraftType,
} from '../../services/aiDraftsService';

type IconComponent = (props: { size?: number; color?: string }) => any;

/** Ícono, fondo (clase) y color del ícono de cada tipo (en la web: iconClass "bg-* text-*"). */
export const TYPE_STYLES: Record<AiDraftType, { Icon: IconComponent; box: string; color: string }> = {
  expense: { Icon: ShoppingBag, box: 'bg-red-100', color: colors.red600 },
  income: { Icon: TrendingUp, box: 'bg-green-100', color: colors.green700 },
  cardPayment: { Icon: CreditCard, box: 'bg-amber-100', color: colors.amber700 },
  transfer: { Icon: ArrowLeftRight, box: 'bg-blue-100', color: colors.blue700 },
  account: { Icon: Landmark, box: 'bg-neutral-100', color: colors.neutral700 },
  statement: { Icon: FileText, box: 'bg-purple-100', color: colors.purple700 },
  movementBatch: { Icon: FileSpreadsheet, box: 'bg-sky-100', color: colors.sky700 },
  cheques: { Icon: Banknote, box: 'bg-emerald-100', color: colors.emerald700 },
  subscription: { Icon: CalendarClock, box: 'bg-pink-100', color: colors.pink700 },
  installmentPlan: { Icon: Layers, box: 'bg-orange-100', color: colors.orange700 },
  loan: { Icon: Landmark, box: 'bg-indigo-100', color: colors.indigo700 },
  loanPayment: { Icon: HandCoins, box: 'bg-indigo-100', color: colors.indigo700 },
  transactionEdit: { Icon: PenLine, box: 'bg-amber-100', color: colors.amber700 },
  transactionDelete: { Icon: Trash, box: 'bg-red-100', color: colors.red600 },
  chequeStatus: { Icon: CheckSquare, box: 'bg-emerald-100', color: colors.emerald700 },
  recurringIncome: { Icon: Repeat, box: 'bg-green-100', color: colors.green700 },
  expectedIncome: { Icon: CalendarPlus, box: 'bg-green-100', color: colors.green700 },
  recurringIncomeChange: { Icon: PenLine, box: 'bg-green-100', color: colors.green700 },
  entityDelete: { Icon: Trash, box: 'bg-red-100', color: colors.red600 },
  balanceAdjustment: { Icon: Scale, box: 'bg-indigo-100', color: colors.indigo700 },
};

/** "Smart Fit, Netflix (se crean al confirmar)": las suscripciones marcadas de un documento. */
function subscriptionsRow(detected?: { include: boolean; name: string }[] | null): { label: string; value: string }[] {
  const names = (detected ?? []).filter((s) => s.include).map((s) => s.name);
  return names.length > 0 ? [{ label: 'Suscripciones', value: `${names.join(', ')} (se crean al confirmar)` }] : [];
}

const formatDate = (iso: string) =>
  parseLocalDate(iso.slice(0, 10)).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });

/** Filas "etiqueta: valor" según el tipo de borrador. */
export function detailRows(draft: AiDraft): { label: string; value: string }[] {
  switch (draft.type) {
    case 'expense': {
      const p = draft.payload;
      return [
        { label: 'Descripción', value: p.description },
        { label: 'Cuenta', value: p.cardName && p.cardName !== p.accountName ? `${p.accountName} · ${p.cardName}` : p.accountName },
        { label: 'Categoría', value: p.categoryName ?? 'Sin categoría' },
        ...(p.installments > 1
          ? [{ label: 'Cuotas', value: `${p.installments} de ${formatCLP(Math.round(p.amount / p.installments))}` }]
          : []),
        { label: 'Fecha', value: formatDate(p.date) },
      ];
    }
    case 'income': {
      const p = draft.payload;
      return [
        { label: 'Descripción', value: p.description },
        { label: 'Cuenta', value: p.accountName },
        { label: 'Categoría', value: p.categoryName ?? 'Sin categoría' },
        { label: 'Fecha', value: formatDate(p.date) },
      ];
    }
    case 'cardPayment': {
      const p = draft.payload;
      return [
        { label: 'Tarjeta', value: p.creditAccountName },
        { label: 'Desde', value: p.sourceAccountName },
        { label: 'Fecha', value: formatDate(p.date) },
      ];
    }
    case 'transfer': {
      const p = draft.payload;
      return [
        { label: 'Desde', value: p.sourceAccountName },
        { label: 'Hacia', value: p.destinationAccountName },
        { label: 'Motivo', value: p.description },
        { label: 'Fecha', value: formatDate(p.date) },
      ];
    }
    case 'account': {
      const p = draft.payload;
      const isCredit = p.accountType === 4 || p.accountType === 5;
      return [
        { label: 'Tipo', value: ACCOUNT_TYPE_LABELS[p.accountType] ?? 'Cuenta' },
        ...(p.bankName ? [{ label: 'Banco', value: p.bankName }] : []),
        { label: isCredit ? 'Cupo utilizado' : 'Saldo', value: formatCLP(p.initialBalance) },
        ...(isCredit && p.creditLimit ? [{ label: 'Cupo total', value: formatCLP(p.creditLimit) }] : []),
        ...(p.cardLastFourDigits ? [{ label: 'Tarjeta', value: `**** ${p.cardLastFourDigits}` }] : []),
      ];
    }
    case 'statement': {
      const p = draft.payload;
      const refunds = p.transactions.filter((t) => t.amount < 0).length;
      const matched = p.transactions.filter((t) => t.matchedTransactionId).length;
      return [
        {
          label: 'Tarjeta',
          value: !p.accountId && p.newAccount ? `${p.newAccount.name} (nueva: se crea al confirmar)` : p.accountName ?? '—',
        },
        { label: 'Período', value: `${String(p.periodMonth).padStart(2, '0')}/${p.periodYear}` },
        {
          label: 'Movimientos',
          value:
            `${p.transactions.length}` +
            (refunds ? ` · ${refunds} devolución${refunds === 1 ? '' : 'es'}` : '') +
            (matched ? ` · ${matched} ya registrados` : ''),
        },
        { label: 'Vence', value: formatDate(p.dueDate) },
        ...subscriptionsRow(p.detectedSubscriptions),
        ...(p.sourceFileName ? [{ label: 'Archivo', value: p.sourceFileName }] : []),
      ];
    }
    case 'movementBatch': {
      const p = draft.payload;
      const included = p.items.filter((i) => i.include);
      const out = included.filter((i) => i.kind === 'expense' || i.kind === 'cardPayment').reduce((s, i) => s + i.amount, 0);
      const inc = included.filter((i) => i.kind === 'income' || i.kind === 'refund').reduce((s, i) => s + i.amount, 0);
      return [
        {
          label: 'Cuenta',
          value: !p.accountId && p.newAccount ? `${p.newAccount.name} (nueva: se crea al confirmar)` : p.accountName ?? '—',
        },
        { label: 'Movimientos', value: `${included.length} de ${p.items.length} marcados` },
        { label: 'Cargos', value: formatCLP(out) },
        { label: 'Abonos', value: formatCLP(inc) },
        ...(p.closingBalance != null
          ? [{ label: 'Saldo final', value: `${formatCLP(p.closingBalance)}${p.setBalanceToClosing ? ' (se ajusta)' : ''}` }]
          : []),
        ...subscriptionsRow(p.detectedSubscriptions),
        ...(p.sourceFileName ? [{ label: 'Archivo', value: p.sourceFileName }] : []),
      ];
    }
    case 'cheques': {
      const p = draft.payload;
      const included = p.items.filter((c) => c.include);
      if (included.length === 1) {
        const c = included[0];
        return [
          { label: 'Tipo', value: c.direction === 2 ? 'Recibido' : 'Emitido' },
          { label: 'N°', value: c.number },
          { label: c.direction === 2 ? 'De' : 'A nombre de', value: c.counterpartName },
          { label: 'Cuenta', value: p.accountName },
          { label: 'Cobro', value: formatDate(c.cashDate) },
          ...(c.cashed
            ? [{ label: c.direction === 2 ? 'Depositado' : 'Cobrado', value: `Sí, el ${formatDate(c.cashedDate ?? c.cashDate)} (mueve el saldo)` }]
            : []),
        ];
      }
      const issued = included.filter((c) => c.direction === 1).length;
      const cashed = included.filter((c) => c.cashed);
      return [
        { label: 'Cuenta', value: p.accountName },
        { label: 'Cheques', value: `${included.length} de ${p.items.length} marcados` },
        { label: 'Emitidos / recibidos', value: `${issued} / ${included.length - issued}` },
        ...(cashed.length > 0
          ? [{ label: 'Ya cobrados', value: `${cashed.length} · ${formatCLP(cashed.reduce((s, c) => s + c.amount, 0))} (mueven el saldo)` }]
          : []),
        ...(p.sourceFileName ? [{ label: 'Archivo', value: p.sourceFileName }] : []),
      ];
    }
    case 'subscription': {
      const p = draft.payload;
      return [
        { label: 'Servicio', value: p.name },
        { label: 'Frecuencia', value: frequencyText(p.frequency, p.interval) },
        { label: 'Se cobra en', value: p.cardName && p.cardName !== p.accountName ? `${p.accountName} · ${p.cardName}` : p.accountName },
        { label: 'Primer cobro', value: formatDate(p.firstBillingDate) },
        { label: 'Categoría', value: p.categoryName ?? 'Sin categoría' },
        ...(p.detectedReason ? [{ label: 'Detectada', value: p.detectedReason }] : []),
      ];
    }
    case 'installmentPlan': {
      const p = draft.payload;
      const remaining = p.totalInstallments - p.currentInstallment + 1;
      return [
        { label: 'Compra', value: p.description },
        { label: 'Cuotas', value: `de la ${p.currentInstallment} a la ${p.totalInstallments} (${remaining} por pagar)` },
        { label: 'Tarjeta', value: p.cardName ?? p.accountName },
        { label: 'Deuda que falta', value: formatCLP(remaining * p.monthlyAmount) + (p.impactAccountBalance ? '' : ' (ya en el cupo)') },
        ...(p.nextInstallmentDate ? [{ label: 'Próxima cuota', value: formatDate(p.nextInstallmentDate) }] : []),
      ];
    }
    case 'loan': {
      const p = draft.payload;
      return [
        { label: 'Crédito', value: `${p.name} · ${LOAN_TYPE_LABELS[p.loanType] ?? 'Otro'}` },
        ...(p.bankName ? [{ label: 'Institución', value: p.bankName }] : []),
        { label: 'Cuotas', value: `${p.paidInstallments} de ${p.totalInstallments} pagadas` },
        { label: 'Día de pago', value: String(p.paymentDay) },
        {
          label: 'Deuda pendiente',
          value: formatCLP(p.outstandingBalance ?? (p.totalInstallments - p.paidInstallments) * p.monthlyPayment),
        },
        ...(p.payFromAccountName ? [{ label: 'Se paga desde', value: p.payFromAccountName }] : []),
      ];
    }
    case 'transactionEdit': {
      const p = draft.payload;
      const rows = [{ label: p.transactionTypeLabel, value: `${p.originalDescription} · ${formatDate(p.originalDate)}` }];
      if (p.amount != null) rows.push({ label: 'Monto', value: `${formatCLP(p.originalAmount)} → ${formatCLP(p.amount)}` });
      if (p.description) rows.push({ label: 'Descripción', value: `${p.originalDescription} → ${p.description}` });
      if (p.date) rows.push({ label: 'Fecha', value: `${formatDate(p.originalDate)} → ${formatDate(p.date)}` });
      if (p.categoryName)
        rows.push({ label: 'Categoría', value: `${p.originalCategoryName ?? 'Sin categoría'} → ${p.categoryName}` });
      if (p.accountName) rows.push({ label: 'Cuenta', value: `${p.originalAccountName} → ${p.cardName ?? p.accountName}` });
      return rows;
    }
    case 'chequeStatus': {
      const p = draft.payload;
      return [
        { label: 'Cambio', value: chequeStatusChangeText(p) },
        { label: p.direction === 2 ? 'De' : 'A nombre de', value: p.counterpartName },
        { label: 'Cuenta', value: p.accountName },
      ];
    }
    case 'transactionDelete': {
      const p = draft.payload;
      return [
        { label: p.transactionTypeLabel, value: p.description },
        { label: 'Cuenta', value: p.accountName },
        { label: 'Fecha', value: formatDate(p.date) },
        ...(p.installmentCount && p.installmentCount > 1 ? [{ label: 'Cuotas', value: `${p.installmentCount} (todas)` }] : []),
        ...(p.note ? [{ label: 'Además', value: p.note }] : []),
      ];
    }
    case 'balanceAdjustment': {
      const p = draft.payload;
      return [
        { label: 'Cuenta', value: p.accountName },
        p.isBaseline
          ? { label: p.balanceLabel, value: `${formatCLP(p.currentBalance)} (queda como punto de partida)` }
          : { label: p.balanceLabel, value: `${formatCLP(p.currentBalance)} → ${formatCLP(p.newBalance)}` },
      ];
    }
    case 'entityDelete': {
      const p = draft.payload;
      return [
        { label: p.targetLabel, value: p.name },
        ...(p.detail ? [{ label: 'Detalle', value: p.detail }] : []),
        ...(p.willArchive ? [{ label: 'Se archiva', value: 'Tiene historial: no se pierde nada' }] : []),
      ];
    }
    case 'recurringIncome': {
      const p = draft.payload;
      const changes = [...(p.amountChanges ?? [])].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      return [
        { label: 'Descripción', value: p.description },
        {
          label: 'Frecuencia',
          value: incomeFrequencyText(p.frequency) + (p.frequency === 3 && p.executionDay ? `, el día ${p.executionDay}` : ''),
        },
        { label: 'Primer pago', value: `${formatDate(p.firstPaymentDate)} · ${formatCLP(p.amount)}` },
        // Una sola fila (las filas usan la etiqueta como key)
        ...(changes.length > 0
          ? [
              {
                label: 'Después',
                value: changes.map((c) => `desde el ${formatDate(c.effectiveFrom)}: ${formatCLP(c.amount)}`).join(' · '),
              },
            ]
          : []),
        { label: 'Cuenta', value: p.accountName },
        { label: 'Categoría', value: p.categoryName ?? 'Sin categoría' },
      ];
    }
    case 'expectedIncome': {
      const p = draft.payload;
      return [
        { label: 'Descripción', value: p.description },
        { label: 'Se espera el', value: formatDate(p.expectedDate) },
        { label: 'Cuenta', value: p.accountName },
        { label: 'Categoría', value: p.categoryName ?? 'Sin categoría' },
      ];
    }
    case 'recurringIncomeChange': {
      const p = draft.payload;
      return [
        { label: p.isOneTime ? 'Ingreso por recibir' : 'Ingreso fijo', value: `${p.description} · ${p.accountName}` },
        { label: 'Cambio', value: recurringIncomeChangeText(p, formatCLP) },
        ...(p.currentNextPaymentDate && p.action !== 2
          ? [{ label: 'Próximo pago', value: formatDate(p.currentNextPaymentDate) }]
          : []),
      ];
    }
    case 'loanPayment': {
      const p = draft.payload;
      return [
        {
          label: 'Crédito',
          value: p.loanName + (p.installmentNumber ? ` · cuota ${p.installmentNumber}${p.totalInstallments ? `/${p.totalInstallments}` : ''}` : ''),
        },
        { label: 'Desde', value: p.sourceAccountName },
        { label: 'Fecha', value: formatDate(p.date) },
      ];
    }
  }
}

export function headline(draft: AiDraft): string {
  switch (draft.type) {
    case 'account':
      return draft.payload.name;
    case 'statement':
      return formatCLP(draft.payload.officialTotalBilled);
    case 'movementBatch': {
      const count = draft.payload.items.filter((i) => i.include).length;
      return `${count} movimiento${count === 1 ? '' : 's'}`;
    }
    case 'cheques':
      return formatCLP(draft.payload.items.filter((c) => c.include).reduce((s, c) => s + c.amount, 0));
    case 'subscription':
      return `${formatCLP(draft.payload.amount)} ${frequencyText(draft.payload.frequency, draft.payload.interval)}`;
    case 'installmentPlan':
      return `${formatCLP(draft.payload.monthlyAmount)} al mes`;
    case 'loan':
      return `${formatCLP(draft.payload.monthlyPayment)} al mes`;
    case 'transactionEdit':
      return draft.payload.amount != null ? formatCLP(draft.payload.amount) : formatCLP(draft.payload.originalAmount);
    case 'transactionDelete':
      return `-${formatCLP(draft.payload.amount)}`;
    case 'entityDelete':
      return draft.payload.name;
    case 'balanceAdjustment':
      return draft.payload.isBaseline ? formatCLP(draft.payload.currentBalance) : formatCLP(draft.payload.newBalance);
    case 'chequeStatus':
      return `N° ${draft.payload.number} · ${formatCLP(draft.payload.amount)}`;
    case 'recurringIncome':
      return `${formatCLP(draft.payload.amount)} ${incomeFrequencyText(draft.payload.frequency)}`;
    case 'recurringIncomeChange': {
      const p = draft.payload;
      if (p.action === 2) return p.isOneTime ? `Cancelar ${p.description}` : `Pausar ${p.description}`;
      if (p.action === 3) return `Reactivar ${p.description}`;
      return p.newAmount != null ? formatCLP(p.newAmount) : p.description;
    }
    default:
      return formatCLP(draft.payload.amount);
  }
}

/** Faltan datos para confirmar sin abrir el editor (ej: cupo o banco de la tarjeta nueva). */
export function missingData(draft: AiDraft): string | null {
  if (draft.type === 'subscription' && !draft.payload.categoryId) return 'Elige la categoría de la suscripción antes de confirmar.';
  if (draft.type === 'cheques' && draft.payload.items.some((c) => c.include && c.counterpartName === 'Sin indicar'))
    return 'Completa a nombre de quién están los cheques antes de confirmar.';
  if (!isDocumentDraft(draft)) return null;
  const p = draft.payload;
  const account = p.accountId ? null : p.newAccount;
  if (account && !account.bankId) return 'Elige el banco de la cuenta nueva antes de confirmar.';
  if (account && (account.accountType === 4 || account.accountType === 5) && account.creditLimit == null)
    return 'Completa el cupo total de la tarjeta nueva antes de confirmar.';
  if (draft.type === 'movementBatch' && draft.payload.items.some((i) => i.include && i.kind === 'cardPayment' && !i.creditAccountId))
    return 'Elige qué tarjeta se pagó en los pagos de tarjeta marcados.';
  return null;
}
