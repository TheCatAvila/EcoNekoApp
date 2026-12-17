import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronRight, FileText, Palette, Pencil, Plus, RefreshCw, Share2, Trash2, Wallet, X } from 'lucide-react-native';
import type { Account, CardItem } from '../../types/finance';
import { formatCLP } from '../../lib/currency';
import { formatGuideDate } from '../../services/guideService';
import { FreshnessNotice } from '../guide/FreshnessBadge';
import { canHaveCards } from '../cards/shared';
import { colors } from '../ui/theme';
import BankLogo from './BankLogo';
import CardArt from './CardArt';
import { ACCOUNT_KIND_LABELS, canReceiveTransfers, creditUsage } from './accountHelpers';

interface Props {
  account: Account | null;
  onClose: () => void;
  onPay: (account: Account) => void;
  onStatements: (account: Account) => void;
  onUpdateBalance: (account: Account) => void;
  onTransferInfo: (account: Account) => void;
  onEdit: (account: Account) => void;
  onDelete: (account: Account) => void;
  onAddCard: (account: Account) => void;
  onEditCard: (card: CardItem, account: Account) => void;
  onDeleteCard: (card: CardItem, account: Account) => void;
}

function Row({ label, value, strong, valueClass }: { label: string; value: string; strong?: boolean; valueClass?: string }) {
  return (
    <View className="flex-row items-center justify-between gap-3 py-2">
      <Text className="flex-1 text-sm text-neutral-500">{label}</Text>
      <Text className={`text-sm ${strong ? 'font-black' : 'font-bold'} ${valueClass ?? 'text-neutral-900'}`}>{value}</Text>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  hint,
  onPress,
  highlight,
}: {
  icon: (color: string) => ReactNode;
  title: string;
  hint?: string;
  onPress: () => void;
  highlight?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-center gap-3 rounded-2xl p-3 ${
        highlight ? 'bg-neutral-900 active:bg-neutral-800' : 'active:bg-neutral-50'
      }`}
    >
      <View className={`h-10 w-10 items-center justify-center rounded-xl ${highlight ? 'bg-white/10' : 'bg-neutral-100'}`}>
        {icon(highlight ? colors.yellow400 : colors.neutral700)}
      </View>
      <View className="flex-1">
        <Text className={`text-sm font-bold ${highlight ? 'text-white' : 'text-neutral-900'}`}>{title}</Text>
        {!!hint && (
          <Text numberOfLines={1} className={`text-xs ${highlight ? 'text-neutral-400' : 'text-neutral-500'}`}>
            {hint}
          </Text>
        )}
      </View>
      <ChevronRight size={16} color={highlight ? colors.neutral500 : colors.neutral300} />
    </Pressable>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View>
      <View className="mb-2 flex-row items-center justify-between px-1">
        <Text className="text-xs font-bold uppercase tracking-wide text-neutral-400">{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/**
 * Detalle de una cuenta en una hoja que sube desde abajo: números, acciones y tarjetas.
 * Las acciones abren sus modales encima, sin cerrar la hoja (como el panel lateral de la web).
 */
export default function AccountDrawer({
  account,
  onClose,
  onPay,
  onStatements,
  onUpdateBalance,
  onTransferInfo,
  onEdit,
  onDelete,
  onAddCard,
  onEditCard,
  onDeleteCard,
}: Props) {
  const insets = useSafeAreaInsets();
  if (!account) return null;

  const isCredit = account.isCreditAccount;
  const isCardAccount = account.typeName === 'CreditCard';
  const allowsCards = canHaveCards(account);
  const { pct, tone } = creditUsage(account);
  const due = account.latestSnapshot?.dueDate;
  const toPay = account.paymentRequiredThisMonth ?? 0;
  const primary = account.cards[0];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-neutral-900/30">
        <Pressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Cerrar detalle" />

        <View className="max-h-[92%] rounded-t-3xl bg-white" style={{ paddingBottom: insets.bottom }}>
          {/* Manija y encabezado */}
          <View className="items-center pt-2">
            <View className="h-1.5 w-10 rounded-full bg-neutral-200" />
          </View>
          <View className="flex-row items-center gap-3 border-b border-neutral-100 px-5 pb-4 pt-3">
            <BankLogo
              bankName={account.bankName}
              logoUrl={account.bankLogoUrl}
              color={account.bankColor}
              typeName={account.typeName}
              size={44}
            />
            <View className="flex-1">
              <Text numberOfLines={1} className="font-bold text-neutral-900">
                {account.name}
              </Text>
              <Text numberOfLines={1} className="text-xs text-neutral-500">
                {[account.bankName, ACCOUNT_KIND_LABELS[account.typeName] ?? account.typeName].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar detalle"
              hitSlop={8}
              className="rounded-full p-2 active:bg-neutral-100"
            >
              <X size={20} color={colors.neutral400} />
            </Pressable>
          </View>

          <ScrollView contentContainerClassName="gap-6 p-5" keyboardShouldPersistTaps="handled">
            {/* Protagonista */}
            {isCardAccount ? (
              <View className="px-2">
                <CardArt
                  card={primary ?? { name: account.name, cardTypeName: 'Credit', brandName: 'Unknown' }}
                  bankName={account.bankName}
                  bankColor={account.bankColor}
                  bankLogoUrl={account.bankLogoUrl}
                  size="lg"
                />
              </View>
            ) : (
              !isCredit && (
                <View className="rounded-3xl bg-neutral-50 p-5">
                  <Text className="text-xs font-bold text-neutral-500">
                    {account.typeName === 'Savings' ? 'Ahorrado' : 'Saldo actual'}
                  </Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit className="text-4xl font-black text-neutral-900">
                    {formatCLP(account.balance)}
                  </Text>
                </View>
              )
            )}

            {isCredit && (
              <Section title="Cupo">
                <View className="rounded-3xl border border-neutral-100 p-4">
                  <View className="flex-row items-end justify-between">
                    <View className="flex-1">
                      <Text className="text-xs font-bold text-neutral-500">Disponible</Text>
                      <Text numberOfLines={1} adjustsFontSizeToFit className="text-3xl font-black text-neutral-900">
                        {formatCLP(account.availableCredit ?? 0)}
                      </Text>
                    </View>
                    <Text className="text-xs text-neutral-400">{Math.round(pct)}% usado</Text>
                  </View>
                  <View className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
                    <View className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
                  </View>
                  <View className="mt-2">
                    <Row label="Cupo total" value={formatCLP(account.creditLimit ?? 0)} />
                    <View className="h-px bg-neutral-100" />
                    <Row label="Utilizado" value={formatCLP(account.balance)} valueClass="text-red-500" />
                  </View>
                </View>
              </Section>
            )}

            {isCredit && (
              <Section title="Este mes">
                <View className="rounded-3xl border border-neutral-100 px-4 py-2">
                  <Row
                    label={due ? `A pagar · vence ${formatGuideDate(due)}` : 'A pagar'}
                    value={toPay > 0 ? formatCLP(toPay) : 'Nada pendiente'}
                    strong
                  />
                  {(account.unbilledPurchases ?? 0) > 0 && (
                    <Row label="Compras aún no facturadas" value={formatCLP(account.unbilledPurchases ?? 0)} />
                  )}
                  {(account.nextStatementInstallments ?? 0) > 0 && (
                    <Row label="Cuotas del próximo estado" value={formatCLP(account.nextStatementInstallments ?? 0)} />
                  )}
                </View>
              </Section>
            )}

            <FreshnessNotice
              freshness={account.freshness}
              onAction={() => (account.freshness?.missingStatement ? onStatements(account) : onUpdateBalance(account))}
              actionLabel={account.freshness?.missingStatement ? 'Subir estado de cuenta' : 'Actualizar'}
            />

            <Section title="Acciones">
              <View className="gap-1">
                {isCredit && (
                  <>
                    <ActionRow
                      icon={(c) => <Wallet size={20} color={c} />}
                      title="Ya pagué"
                      hint="Registra el pago desde una de tus cuentas"
                      onPress={() => onPay(account)}
                      highlight={toPay > 0}
                    />
                    <ActionRow
                      icon={(c) => <FileText size={20} color={c} />}
                      title="Estados de cuenta"
                      hint="Revisa los cargados, sube un PDF o ingrésalo a mano"
                      onPress={() => onStatements(account)}
                    />
                  </>
                )}
                {canReceiveTransfers(account) && (
                  <ActionRow
                    icon={(c) => <Share2 size={20} color={c} />}
                    title="Datos para transferir"
                    hint="Cópialos o compártelos sin abrir la app del banco"
                    onPress={() => onTransferInfo(account)}
                  />
                )}
                <ActionRow
                  icon={(c) => <RefreshCw size={20} color={c} />}
                  title={isCredit ? 'Actualizar cupo' : 'Actualizar saldo'}
                  hint="Anota lo que dice tu banco hoy"
                  onPress={() => onUpdateBalance(account)}
                />
                <ActionRow
                  icon={(c) => <Pencil size={20} color={c} />}
                  title="Editar cuenta"
                  hint={isCredit ? 'Nombre, cupo y días de facturación' : 'Nombre y saldo'}
                  onPress={() => onEdit(account)}
                />
              </View>
            </Section>

            {allowsCards && (
              <Section
                title={`Tarjetas (${account.cards.length})`}
                action={
                  <Pressable
                    onPress={() => onAddCard(account)}
                    accessibilityRole="button"
                    className="flex-row items-center gap-1 rounded-lg px-2 py-1 active:bg-neutral-100"
                  >
                    <Plus size={14} color={colors.neutral700} />
                    <Text className="text-xs font-bold text-neutral-700">Agregar</Text>
                  </Pressable>
                }
              >
                {account.cards.length === 0 ? (
                  <Pressable
                    onPress={() => onAddCard(account)}
                    className="rounded-2xl border-2 border-dashed border-neutral-200 p-4 active:border-neutral-400"
                  >
                    <Text className="text-center text-sm text-neutral-500">
                      Agrega la tarjeta de esta cuenta para elegirla al registrar gastos
                    </Text>
                  </Pressable>
                ) : (
                  <View className="gap-2">
                    {account.cards.map((card) => (
                      <View key={card.id} className="flex-row items-center gap-3 rounded-2xl border border-neutral-100 p-2.5">
                        <View style={{ width: 80 }}>
                          <CardArt
                            card={card}
                            bankName={account.bankName}
                            bankColor={account.bankColor}
                            bankLogoUrl={account.bankLogoUrl}
                            size="sm"
                          />
                        </View>
                        <View className="flex-1">
                          <Text numberOfLines={1} className="text-sm font-bold text-neutral-900">
                            {card.name}
                          </Text>
                          <Text numberOfLines={1} className="text-xs text-neutral-500">
                            {[card.brandName !== 'Unknown' ? card.brandName : null, card.lastFourDigits ? `•••• ${card.lastFourDigits}` : null]
                              .filter(Boolean)
                              .join(' ') || (card.productName ?? 'Sin detalles')}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => onEditCard(card, account)}
                          accessibilityRole="button"
                          accessibilityLabel={`Editar la tarjeta ${card.name}`}
                          hitSlop={6}
                          className="rounded-xl p-2 active:bg-neutral-100"
                        >
                          <Palette size={18} color={colors.neutral500} />
                        </Pressable>
                        <Pressable
                          onPress={() => onDeleteCard(card, account)}
                          accessibilityRole="button"
                          accessibilityLabel={`Eliminar la tarjeta ${card.name}`}
                          hitSlop={6}
                          className="rounded-xl p-2 active:bg-red-50"
                        >
                          <Trash2 size={18} color={colors.neutral400} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </Section>
            )}

            {/* Zona de peligro, separada */}
            <View className="border-t border-neutral-100 pt-2">
              <Pressable
                onPress={() => onDelete(account)}
                accessibilityRole="button"
                className="flex-row items-center justify-center gap-2 rounded-2xl py-3 active:bg-red-50"
              >
                <Trash2 size={16} color={colors.red500} />
                <Text className="text-sm font-bold text-red-500">Eliminar cuenta</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
