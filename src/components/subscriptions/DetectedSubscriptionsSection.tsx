import { Pressable, Text, TextInput, View } from 'react-native';
import { Check, Repeat } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { parseLocalDate } from '../../lib/dates';
import { colors } from '../ui/theme';
import type { DetectedSubscription } from '../../services/subscriptionDetectionService';

interface Props {
  items: DetectedSubscription[];
  onChange: (items: DetectedSubscription[]) => void;
  /** 'card' = estado de cuenta (se cobra en la tarjeta); 'account' = cartola (se cobra de la cuenta). */
  chargedIn?: 'card' | 'account';
}

const shortDate = (iso: string) =>
  parseLocalDate(iso.slice(0, 10)).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });

/**
 * "Suscripciones detectadas" en la revisión de un estado de cuenta o cartola: una casilla por servicio.
 * Las marcadas se crean como egreso fijo al confirmar (el cobro del documento queda como gasto normal).
 */
export default function DetectedSubscriptionsSection({ items, onChange, chargedIn = 'card' }: Props) {
  if (items.length === 0) return null;

  const update = (index: number, patch: Partial<DetectedSubscription>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  const selected = items.filter((i) => i.include).length;
  const allSelected = selected === items.length;

  return (
    <View className="gap-3 rounded-2xl border border-pink-100 bg-pink-50/40 p-4">
      <View className="flex-row items-start gap-2.5">
        <View className="h-8 w-8 items-center justify-center rounded-lg bg-pink-100">
          <Repeat size={16} color={colors.pink700} />
        </View>
        <View className="flex-1">
          <Text className="text-sm font-bold text-neutral-800">
            Suscripciones detectadas ({selected} de {items.length})
          </Text>
          <Text className="text-xs text-neutral-500">
            Las marcadas se crean como egreso fijo y se cobran solas desde el próximo ciclo
            {chargedIn === 'card' ? ' en esta tarjeta' : ' en esta cuenta'}. El cobro de este documento no se duplica.
          </Text>
        </View>
      </View>
      <Pressable onPress={() => onChange(items.map((i) => ({ ...i, include: !allSelected })))} hitSlop={6} className="self-end">
        <Text className="text-xs font-bold text-neutral-600">{allSelected ? 'Desmarcar todas' : 'Marcar todas'}</Text>
      </Pressable>

      <View className="gap-2">
        {items.map((item, index) => (
          <View
            key={`${item.description}-${index}`}
            className={`flex-row items-start gap-3 rounded-xl border px-3 py-2.5 ${
              item.include ? 'border-pink-200 bg-white' : 'border-neutral-100 bg-white/60'
            }`}
          >
            <Pressable
              onPress={() => update(index, { include: !item.include })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.include }}
              accessibilityLabel={`Crear ${item.name} como egreso fijo`}
              hitSlop={8}
              className={`mt-2 h-5 w-5 items-center justify-center rounded border ${
                item.include ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-300 bg-white'
              }`}
            >
              {item.include && <Check size={14} color={colors.white} strokeWidth={3} />}
            </Pressable>
            <View className="flex-1 gap-1">
              <TextInput
                value={item.name}
                maxLength={100}
                editable={item.include}
                onChangeText={(name: string) => update(index, { name })}
                accessibilityLabel="Nombre de la suscripción"
                className={`rounded-lg border border-neutral-200 px-2 py-1.5 text-sm font-semibold ${
                  item.include ? 'bg-white text-neutral-900' : 'bg-neutral-50 text-neutral-400'
                }`}
              />
              <Text className="text-sm font-black text-neutral-900">{formatCLP(item.amount)} al mes</Text>
              <Text className="text-[11px] text-neutral-500">
                {item.description} · {item.reason}
                {item.categoryName ? ` · ${item.categoryName}` : ''}
              </Text>
              {item.include && (
                <Text className="text-[11px] font-semibold text-pink-700">
                  Próximo cobro: {shortDate(item.firstBillingDate)} (día {item.executionDay} de cada mes)
                </Text>
              )}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}
