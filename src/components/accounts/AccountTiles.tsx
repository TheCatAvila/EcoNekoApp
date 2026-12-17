import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight, FileText, Plus, RefreshCw, Share2, Wallet } from 'lucide-react-native';
import type { Account } from '../../types/finance';
import { formatCLP } from '../../lib/currency';
import { NEUTRAL_CARD_COLOR } from '../../lib/assets';
import { formatGuideDate } from '../../services/guideService';
import { FreshnessBadge } from '../guide/FreshnessBadge';
import { canHaveCards } from '../cards/shared';
import { colors } from '../ui/theme';
import BankLogo from './BankLogo';
import CardArt from './CardArt';
import { ACCOUNT_KIND_LABELS, canReceiveTransfers, creditUsage } from './accountHelpers';

/* ───────────── Botones de los tiles: ícono + texto, nunca solo ícono ───────────── */

type ButtonTone = 'primary' | 'secondary';

export function TileButton({
  icon,
  label,
  onPress,
  tone = 'secondary',
  className = '',
}: {
  icon: (color: string) => ReactNode;
  label: string;
  onPress: () => void;
  tone?: ButtonTone;
  className?: string;
}) {
  const primary = tone === 'primary';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-center justify-center gap-1.5 rounded-xl px-2.5 py-3 ${
        primary ? 'bg-neutral-900 active:bg-neutral-800' : 'bg-neutral-100 active:bg-neutral-200'
      } ${className}`}
    >
      {icon(primary ? colors.white : colors.neutral800)}
      <Text numberOfLines={1} className={`text-xs font-bold ${primary ? 'text-white' : 'text-neutral-800'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Contenedor del tile (los botones van dentro, como hermanos de la zona que abre el detalle). */
function TileShell({ children }: { children: ReactNode }) {
  return <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">{children}</View>;
}

/**
 * Zona del tile que abre el detalle. No envuelve los botones: en Android un Pressable agrupa a sus hijos y
 * TalkBack ya no llegaría a "Ya pagué" o "Estados de cuenta".
 */
function OpenArea({ onOpen, label, children }: { onOpen: () => void; label: string; children: ReactNode }) {
  return (
    <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={label} className="active:opacity-90">
      {children}
    </Pressable>
  );
}

/* ───────────── Crédito: la tarjeta es la protagonista ───────────── */

interface CreditTileProps {
  account: Account;
  onOpen: () => void;
  onPay: () => void;
  onStatements: () => void;
}

export function CreditAccountTile({ account, onOpen, onPay, onStatements }: CreditTileProps) {
  const cards = account.cards;
  const primary = cards[0];
  const extra = cards.length - 1;
  const isLine = account.typeName === 'CreditLine';
  const { pct, tone } = creditUsage(account);
  const due = account.latestSnapshot?.dueDate;
  const toPay = account.paymentRequiredThisMonth ?? 0;

  return (
    <TileShell>
      <View className="p-4">
        <OpenArea onOpen={onOpen} label={`Ver detalle de ${account.name}`}>
          {isLine ? (
            <View className="flex-row items-center gap-3">
              <BankLogo bankName={account.bankName} logoUrl={account.bankLogoUrl} color={account.bankColor} size={44} />
              <View className="flex-1">
                <Text numberOfLines={1} className="font-bold text-neutral-900">
                  {account.name}
                </Text>
                <Text numberOfLines={1} className="text-xs text-neutral-500">
                  {[account.bankName, 'Línea de crédito'].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.neutral300} />
            </View>
          ) : (
            <>
              {/* Plástico (con las adicionales asomando detrás) */}
              <View style={{ paddingTop: extra > 0 ? 12 : 0 }}>
                {extra > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      left: 16,
                      right: 16,
                      top: 0,
                      height: 40,
                      borderRadius: 16,
                      opacity: 0.6,
                      backgroundColor: account.bankColor ?? NEUTRAL_CARD_COLOR,
                    }}
                  />
                )}
                <CardArt
                  card={primary ?? { name: account.name, cardTypeName: 'Credit', brandName: 'Unknown' }}
                  bankName={account.bankName}
                  bankColor={account.bankColor}
                  bankLogoUrl={account.bankLogoUrl}
                  size="lg"
                />
                {extra > 0 && (
                  <View className="absolute right-3 top-0 rounded-full border border-neutral-100 bg-white px-2 py-0.5">
                    <Text className="text-[10px] font-bold text-neutral-700">
                      +{extra} {extra === 1 ? 'tarjeta' : 'tarjetas'}
                    </Text>
                  </View>
                )}
              </View>
              <View className="mt-3 flex-row items-center justify-between gap-2 px-1">
                <Text numberOfLines={1} className="flex-1 font-bold text-neutral-900">
                  {account.name}
                </Text>
                <ChevronRight size={16} color={colors.neutral300} />
              </View>
            </>
          )}

          {/* Cupo */}
          <View className="mt-3 gap-2 px-1">
            <View className="flex-row items-end justify-between gap-2">
              <View className="flex-1">
                <Text className="text-[11px] font-bold text-neutral-500">Disponible</Text>
                <Text numberOfLines={1} adjustsFontSizeToFit className="text-2xl font-black text-neutral-900">
                  {formatCLP(account.availableCredit ?? 0)}
                </Text>
              </View>
              <Text className="text-[11px] text-neutral-400">de {formatCLP(account.creditLimit ?? 0)}</Text>
            </View>
            <View
              className="h-2 overflow-hidden rounded-full bg-neutral-100"
              accessibilityRole="progressbar"
              accessibilityLabel={`Cupo utilizado ${Math.round(pct)}%`}
            >
              <View className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
            </View>
            <Text className="text-[11px] text-neutral-500">
              Usado {formatCLP(account.balance)} · {Math.round(pct)}%
            </Text>
          </View>

          {/* Lo que hay que pagar */}
          <View className="mx-1 mt-3 flex-row items-center justify-between gap-2 rounded-2xl bg-neutral-50 px-3 py-2.5">
            <View className="flex-1">
              <Text className="text-[11px] font-bold text-neutral-500">A pagar</Text>
              <Text numberOfLines={1} className="text-sm font-black text-neutral-900">
                {toPay > 0 ? formatCLP(toPay) : 'Nada pendiente'}
              </Text>
            </View>
            {toPay > 0 && !!due && (
              <View className="rounded-lg border border-neutral-200 bg-white px-2 py-1">
                <Text className="text-[11px] font-bold text-neutral-600">Vence {formatGuideDate(due)}</Text>
              </View>
            )}
          </View>

          <View className="mt-2 px-1">
            <FreshnessBadge freshness={account.freshness} />
          </View>
        </OpenArea>

        <View className="mt-4 flex-row gap-2">
          <TileButton
            className="flex-[2]"
            tone={toPay > 0 ? 'primary' : 'secondary'}
            icon={(c) => <Wallet size={16} color={c} />}
            label="Ya pagué"
            onPress={onPay}
          />
          <TileButton
            className="flex-[3]"
            icon={(c) => <FileText size={16} color={c} />}
            label="Estados de cuenta"
            onPress={onStatements}
          />
        </View>
      </View>
    </TileShell>
  );
}

/* ───────────── Dinero: el banco es el protagonista, las tarjetas van adentro ───────────── */

interface MoneyTileProps {
  account: Account;
  onOpen: () => void;
  onUpdateBalance: () => void;
  onTransferInfo: () => void;
  onAddCard: () => void;
}

export function MoneyAccountTile({ account, onOpen, onUpdateBalance, onTransferInfo, onAddCard }: MoneyTileProps) {
  const isSavings = account.typeName === 'Savings';
  const allowsCards = canHaveCards(account);
  const transfers = canReceiveTransfers(account);
  const accent =
    account.bankColor ?? (account.typeName === 'Cash' ? '#f59e0b' : isSavings ? '#0ea5e9' : NEUTRAL_CARD_COLOR);

  return (
    <TileShell>
      <View style={{ height: 6, backgroundColor: accent }} />
      <View className="p-5">
        <OpenArea onOpen={onOpen} label={`Ver detalle de ${account.name}`}>
          <View className="flex-row items-center gap-3">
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
                {[account.bankName, ACCOUNT_KIND_LABELS[account.typeName] ?? account.typeName]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <ChevronRight size={16} color={colors.neutral300} />
          </View>

          <View className="mt-5">
            <Text className="text-[11px] font-bold text-neutral-500">{isSavings ? 'Ahorrado' : 'Saldo'}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="text-3xl font-black text-neutral-900">
              {formatCLP(account.balance)}
            </Text>
            <View className="mt-1">
              <FreshnessBadge freshness={account.freshness} />
            </View>
          </View>
        </OpenArea>

        {/* Tarjetas de la cuenta, como miniaturas */}
        {allowsCards && (
          <View className="mt-4 flex-row flex-wrap items-center gap-2">
            {account.cards.map((card) => (
              <View key={card.id} style={{ width: 64 }}>
                <CardArt card={card} bankColor={account.bankColor} size="sm" />
              </View>
            ))}
            <Pressable
              onPress={onAddCard}
              accessibilityRole="button"
              accessibilityLabel={`Agregar tarjeta a ${account.name}`}
              style={{ width: 64, aspectRatio: 1.586, borderRadius: 6 }}
              className="items-center justify-center border-2 border-dashed border-neutral-200 active:border-neutral-400"
            >
              <Plus size={16} color={colors.neutral400} />
            </Pressable>
            {account.cards.length === 0 && <Text className="text-[11px] text-neutral-400">Sin tarjetas</Text>}
          </View>
        )}

        <View className="mt-5 flex-row gap-2">
          {transfers && (
            <TileButton
              className="flex-1"
              icon={(c) => <Share2 size={16} color={c} />}
              label="Compartir datos"
              onPress={onTransferInfo}
            />
          )}
          <TileButton
            className="flex-1"
            icon={(c) => <RefreshCw size={16} color={c} />}
            label="Actualizar saldo"
            onPress={onUpdateBalance}
          />
        </View>
      </View>
    </TileShell>
  );
}
