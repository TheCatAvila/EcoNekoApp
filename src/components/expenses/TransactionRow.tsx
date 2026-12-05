import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowDownRight, Banknote, Receipt, Repeat } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { formatShortDate } from '../../lib/dates';
import { getCategoryStyle, txDay } from '../../lib/expenseCategories';
import { getExpenseNature, type ExpenseNature, type ExpenseTransaction } from '../../services/expensesService';
import { canOpenTransaction } from '../../services/transactionsService';
import { useTransactionActions } from '../transactions/TransactionActions';

type IconComponent = (props: { size?: number; color?: string }) => any;

const NATURE: Record<ExpenseNature, { Icon: IconComponent; label: string; chip: string; color: string }> = {
  installment: { Icon: Receipt, label: 'Compra en cuotas', chip: 'bg-red-50', color: '#ef4444' },
  subscription: { Icon: Repeat, label: 'Suscripción', chip: 'bg-green-50', color: '#16a34a' },
  cheque: { Icon: Banknote, label: 'Cheque', chip: 'bg-sky-50', color: '#0284c7' },
  variable: { Icon: ArrowDownRight, label: 'Gasto', chip: 'bg-neutral-100', color: '#737373' },
};

function Badge({ children, box, text }: { children: ReactNode; box: string; text: string }) {
  return (
    <View className={`rounded px-1.5 py-0.5 ${box}`}>
      <Text className={`text-[10px] font-bold uppercase tracking-wider ${text}`}>{children}</Text>
    </View>
  );
}

function Badges({ tx, nature }: { tx: ExpenseTransaction; nature: ExpenseNature }) {
  return (
    <>
      {nature === 'installment' && tx.installmentCurrent != null && (
        <Badge box="bg-red-50" text="text-red-600">
          Cuota {tx.installmentCurrent}/{tx.installmentTotal}
        </Badge>
      )}
      {nature === 'subscription' && (
        <Badge box="bg-green-50" text="text-green-700">
          Suscripción
        </Badge>
      )}
      {nature === 'cheque' && (
        <Badge box="bg-sky-50" text="text-sky-700">
          Cheque
        </Badge>
      )}
      {tx.isPending && (
        <Badge box="bg-amber-100" text="text-amber-700">
          Programado
        </Badge>
      )}
    </>
  );
}

interface Props {
  tx: ExpenseTransaction;
  /** En la vista por categoría el grupo ya dice la categoría: se muestra el tipo de gasto. */
  showCategory?: boolean;
  showDate?: boolean;
  /** Separador superior (las filas van una bajo otra dentro de una tarjeta). */
  divider?: boolean;
}

export default function TransactionRow({ tx, showCategory = true, showDate = true, divider = false }: Props) {
  const openTransaction = useTransactionActions();
  // Movimientos reales (no las suscripciones proyectadas): se abren para editar o eliminar
  const clickable = !!openTransaction && !tx.isProjected && canOpenTransaction(tx);
  const nature = getExpenseNature(tx);
  const natureInfo = NATURE[nature];
  const category = getCategoryStyle(tx.categoryIcon, tx.categoryName);
  const Icon = showCategory ? category.Icon : natureInfo.Icon;
  const chip = showCategory ? category.chip : natureInfo.chip;
  const iconColor = showCategory ? category.iconColor : natureInfo.color;

  const meta = [
    showDate ? formatShortDate(txDay(tx)) : null,
    showCategory ? tx.categoryName || 'Sin categoría' : null,
    tx.cardName && tx.cardName !== tx.accountName ? `${tx.accountName} · ${tx.cardName}` : tx.accountName,
  ].filter(Boolean);

  const hasBadges = (nature === 'installment' && tx.installmentCurrent != null) || nature !== 'variable' || tx.isPending;

  return (
    <Pressable
      disabled={!clickable}
      onPress={clickable ? () => openTransaction!(tx) : undefined}
      accessibilityRole={clickable ? 'button' : undefined}
      accessibilityHint={clickable ? 'Editar o eliminar' : undefined}
      className={`flex-row items-center gap-3 px-4 py-3 active:bg-neutral-50 ${divider ? 'border-t border-neutral-100' : ''}`}
    >
      <View className={`h-8 w-8 items-center justify-center rounded-lg ${chip}`}>
        <Icon size={16} color={iconColor} />
      </View>

      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-sm font-bold text-neutral-900">
          {tx.description || 'Gasto'}
        </Text>
        {hasBadges && (
          <View className="mt-0.5 flex-row flex-wrap gap-1">
            <Badges tx={tx} nature={nature} />
          </View>
        )}
        <Text numberOfLines={1} className="text-xs text-neutral-500">
          {meta.join(' · ')}
        </Text>
      </View>

      <Text className={`text-sm font-black ${tx.isPending ? 'text-neutral-400' : 'text-neutral-900'}`}>
        -{formatCLP(tx.amount)}
      </Text>
    </Pressable>
  );
}
