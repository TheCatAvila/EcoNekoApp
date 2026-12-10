import { Pressable, Text, View } from 'react-native';
import { CreditCard, Landmark, Pencil, PiggyBank, Plus, RefreshCw, Send, Trash2, UploadCloud, Wallet } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import type { Account, CardItem } from '../../types/finance';
import { colors } from '../ui/theme';
import { ACCOUNT_TYPE_LABELS, canHaveCards } from './shared';
import { FreshnessBadge, FreshnessNotice } from '../guide/FreshnessBadge';
import { formatGuideDate } from '../../services/guideService';

interface Props {
  account: Account;
  onEdit: () => void;
  onAddCard: () => void;
  onPay: () => void;
  /** Abre los estados de cuenta (subir uno nuevo, historial, editar, eliminar). */
  onStatements: () => void;
  /** v2: "Actualizar saldo" (foto de lo que dice el banco). */
  onUpdate: () => void;
  onDelete: () => void;
  onDeleteCard: (card: CardItem) => void;
  /** Datos para recibir transferencias (solo cuentas corriente, vista/prepago y ahorro). */
  onTransferInfo?: () => void;
}

function Row({
  label,
  value,
  labelClass,
  valueClass,
}: {
  label: string;
  value: string;
  labelClass: string;
  valueClass: string;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <Text className={`text-sm ${labelClass}`}>{label}</Text>
      <Text className={`text-sm ${valueClass}`}>{value}</Text>
    </View>
  );
}

export default function AccountCard({
  account,
  onEdit,
  onAddCard,
  onPay,
  onStatements,
  onUpdate,
  onDelete,
  onDeleteCard,
  onTransferInfo,
}: Props) {
  const isCredit = account.isCreditAccount;
  const allowsCards = canHaveCards(account);

  return (
    <View
      className={`rounded-3xl border p-6 shadow-sm ${
        isCredit ? 'border-neutral-800 bg-neutral-900' : 'border-neutral-100 bg-white'
      }`}
    >
      <View className="mb-6 flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            {isCredit ? (
              <CreditCard size={18} color={colors.yellow400} />
            ) : account.typeName === 'Savings' ? (
              <PiggyBank size={18} color={colors.sky700} />
            ) : (
              <Landmark size={18} color={colors.green600} />
            )}
            <Text className={`flex-1 text-lg font-bold ${isCredit ? 'text-white' : 'text-neutral-800'}`}>
              {account.name}
            </Text>
          </View>
          {!!account.bankName && (
            <Text className={`mt-0.5 text-xs ${isCredit ? 'text-neutral-400' : 'text-neutral-500'}`}>
              {account.bankName}
            </Text>
          )}
          <View
            className={`mt-2 self-start rounded-md px-2 py-1 ${
              isCredit ? 'bg-neutral-800' : 'bg-neutral-100'
            }`}
          >
            <Text
              className={`text-[10px] font-bold uppercase tracking-wider ${
                isCredit ? 'text-neutral-400' : 'text-neutral-500'
              }`}
            >
              {ACCOUNT_TYPE_LABELS[account.typeName] ?? account.typeName}
            </Text>
          </View>
          <View className="mt-2">
            <FreshnessBadge freshness={account.freshness} dark={isCredit} />
          </View>
        </View>

        <View className="flex-row items-center gap-1.5">
          {onTransferInfo && (
            <Pressable
              onPress={onTransferInfo}
              accessibilityLabel={`Datos de transferencia de ${account.name}`}
              className="h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 active:bg-green-50"
            >
              <Send size={16} color={colors.neutral500} />
            </Pressable>
          )}
          <Pressable
            onPress={onUpdate}
            accessibilityLabel={`Actualizar ${account.name}`}
            className={`h-10 w-10 items-center justify-center rounded-xl ${
              isCredit ? 'bg-neutral-800 active:bg-neutral-700' : 'bg-neutral-100 active:bg-green-50'
            }`}
          >
            <RefreshCw size={16} color={isCredit ? colors.neutral400 : colors.neutral500} />
          </Pressable>
          <Pressable
            onPress={onEdit}
            accessibilityLabel={isCredit ? 'Editar cupo y datos' : 'Editar cuenta'}
            className={`h-10 w-10 items-center justify-center rounded-xl ${
              isCredit ? 'bg-neutral-800 active:bg-neutral-700' : 'bg-neutral-100 active:bg-neutral-200'
            }`}
          >
            <Pencil size={16} color={isCredit ? colors.neutral400 : colors.neutral500} />
          </Pressable>
          <Pressable
            onPress={onDelete}
            accessibilityLabel={`Eliminar la cuenta ${account.name}`}
            className={`h-10 w-10 items-center justify-center rounded-xl ${
              isCredit ? 'bg-neutral-800 active:bg-neutral-700' : 'bg-neutral-100 active:bg-red-50'
            }`}
          >
            <Trash2 size={16} color={isCredit ? colors.neutral400 : colors.neutral500} />
          </Pressable>
        </View>
      </View>

      <View className="mb-6 gap-2">
        {isCredit ? (
          <>
            <Row label="Cupo total" value={formatCLP(account.creditLimit)} labelClass="text-neutral-400" valueClass="font-medium text-neutral-300" />
            <Row label="Cupo disponible" value={formatCLP(account.availableCredit)} labelClass="text-neutral-400" valueClass="font-bold text-green-400" />
            <Row label="Cupo utilizado" value={formatCLP(account.balance)} labelClass="text-neutral-400" valueClass="font-bold text-red-400" />
            <View className="border-t border-neutral-800 pt-1">
              <Row
                label={`A pagar${account.latestSnapshot?.dueDate ? ` (vence el ${formatGuideDate(account.latestSnapshot.dueDate)})` : ''}`}
                value={formatCLP(account.paymentRequiredThisMonth)}
                labelClass="text-neutral-400"
                valueClass="font-bold text-white"
              />
            </View>
            {(account.unbilledPurchases ?? 0) > 0 && (
              <Row label="Compras aún no facturadas" value={formatCLP(account.unbilledPurchases ?? 0)} labelClass="text-neutral-400" valueClass="font-medium text-neutral-300" />
            )}
            {(account.nextStatementInstallments ?? 0) > 0 && (
              <Row
                label="Cuotas del próximo estado de cuenta"
                value={formatCLP(account.nextStatementInstallments ?? 0)}
                labelClass="text-neutral-400"
                valueClass="font-medium text-neutral-300"
              />
            )}
          </>
        ) : (
          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-neutral-500">{account.typeName === 'Savings' ? 'Ahorrado' : 'Saldo actual'}</Text>
            <Text className="text-xl font-bold text-neutral-800">{formatCLP(account.balance)}</Text>
          </View>
        )}
      </View>

      {!!account.freshness?.message && account.freshness.status !== 'fresh' && (
        <View className="mb-4 -mt-2">
          <FreshnessNotice
            freshness={account.freshness}
            dark={isCredit}
            onAction={account.freshness.missingStatement ? onStatements : onUpdate}
            actionLabel={account.freshness.missingStatement ? 'Subir estado de cuenta' : 'Actualizar'}
          />
        </View>
      )}

      {/* Tarjetas vinculadas a la cuenta */}
      {allowsCards && (
        <View className={`gap-2 border-t pt-4 ${isCredit ? 'border-neutral-800' : 'border-neutral-100'}`}>
          {account.cards.map((card) => (
            <View
              key={card.id}
              className={`flex-row items-center justify-between rounded-xl px-3 py-2 ${
                isCredit ? 'bg-neutral-800' : 'bg-neutral-50'
              } ${card.isActive ? '' : 'opacity-50'}`}
            >
              <Text
                numberOfLines={1}
                className={`flex-1 text-sm font-bold ${isCredit ? 'text-white' : 'text-neutral-800'}`}
              >
                {card.name}
              </Text>
              <Text className={`ml-3 text-xs ${isCredit ? 'text-neutral-400' : 'text-neutral-500'}`}>
                {card.brandName !== 'Unknown' ? `${card.brandName} ` : ''}
                {card.lastFourDigits ? `•••• ${card.lastFourDigits}` : ''}
              </Text>
              <Pressable
                onPress={() => onDeleteCard(card)}
                accessibilityLabel={`Eliminar la tarjeta ${card.name}`}
                hitSlop={8}
                className={`ml-2 rounded-lg p-1 ${isCredit ? 'active:bg-neutral-700' : 'active:bg-red-50'}`}
              >
                <Trash2 size={14} color={isCredit ? colors.neutral500 : colors.neutral400} />
              </Pressable>
            </View>
          ))}

          <Pressable
            onPress={onAddCard}
            className={`w-full flex-row items-center justify-center gap-2 rounded-xl py-2 ${
              isCredit ? 'active:bg-neutral-800' : 'active:bg-neutral-100'
            }`}
          >
            <Plus size={14} color={isCredit ? colors.neutral300 : colors.neutral500} />
            <Text className={`text-xs font-bold ${isCredit ? 'text-neutral-300' : 'text-neutral-500'}`}>
              Agregar tarjeta
            </Text>
          </Pressable>
        </View>
      )}

      {/* Acciones de cuenta de crédito */}
      {isCredit && (
        <View className="mt-4 gap-2 border-t border-neutral-800 pt-4">
          <Pressable
            onPress={onPay}
            className="w-full flex-row items-center justify-center gap-2 rounded-xl border border-neutral-700 px-4 py-2.5 active:bg-neutral-800"
          >
            <Wallet size={16} color={colors.green400} />
            <Text className="text-sm font-bold text-green-400">Ya pagué</Text>
          </Pressable>

          <Pressable
            onPress={onStatements}
            className="w-full flex-row items-center justify-center gap-2 rounded-xl bg-neutral-800 px-4 py-2.5 active:bg-neutral-700"
          >
            <UploadCloud size={16} color={colors.neutral300} />
            <Text className="text-sm font-bold text-white">Estados de cuenta</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
