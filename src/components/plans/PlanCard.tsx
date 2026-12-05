import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Check, Sparkles } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import {
  formatCredits,
  monthlyEquivalent,
  planPrice,
  yearlySavingsPercent,
  type BillingCycle,
  type Plan,
} from '../../config/plans';
import { colors } from '../ui/theme';

interface Props {
  plan: Plan;
  cycle: BillingCycle;
  isCurrent: boolean;
  ctaLabel: string;
  ctaDisabled?: boolean;
  isLoading?: boolean;
  /** Precio que entrega Google Play para este plan y ciclo (en la moneda del usuario). */
  storePrice?: string | null;
  /** Días de prueba gratis de la oferta que se compraría. */
  trialDays?: number;
  onSelect: () => void;
}

/** Tarjeta de un plan (igual que PlanCard de la web, en una columna). */
export default function PlanCard({
  plan,
  cycle,
  isCurrent,
  ctaLabel,
  ctaDisabled,
  isLoading,
  storePrice,
  trialDays = 0,
  onSelect,
}: Props) {
  const featured = Boolean(plan.highlight);
  const isFree = plan.monthlyPrice === 0;
  const savings = yearlySavingsPercent(plan);
  const { Icon } = plan;

  // Con precio de Google Play se muestra tal cual (es lo que se cobrará); si no, el del catálogo
  const mainPrice = isFree ? '$0' : storePrice || formatCLP(cycle === 'yearly' ? planPrice(plan, 'yearly') : plan.monthlyPrice);
  const period = isFree ? '' : cycle === 'yearly' ? '/año' : '/mes';
  const detail = isFree
    ? 'Para siempre'
    : cycle === 'yearly'
      ? `Equivale a ${formatCLP(monthlyEquivalent(plan, 'yearly'))} al mes · ahorras ${savings}%`
      : 'Se renueva cada mes';

  const iconColor = featured ? colors.yellow400 : plan.id === 'premium' ? colors.red500 : colors.neutral700;

  return (
    <View
      className={`rounded-3xl border p-6 ${
        featured ? 'border-neutral-900 bg-neutral-900 shadow-xl' : 'border-neutral-100 bg-white shadow-sm'
      } ${isCurrent && !featured ? 'border-2 border-green-500' : ''}`}
    >
      {(plan.highlight || isCurrent) && (
        <View className="absolute -top-3 left-6 flex-row gap-2">
          {plan.highlight && (
            <View className="rounded-full bg-yellow-400 px-2.5 py-1">
              <Text className="text-[10px] font-black uppercase tracking-wider text-neutral-900">{plan.highlight}</Text>
            </View>
          )}
          {isCurrent && (
            <View className="rounded-full bg-green-500 px-2.5 py-1">
              <Text className="text-[10px] font-black uppercase tracking-wider text-white">Tu plan</Text>
            </View>
          )}
        </View>
      )}

      <View className="mb-3 flex-row items-center gap-3">
        <View className={`h-10 w-10 items-center justify-center rounded-xl ${featured ? 'bg-white/10' : 'bg-neutral-100'}`}>
          <Icon size={20} color={iconColor} />
        </View>
        <Text className={`text-xl font-black ${featured ? 'text-white' : 'text-neutral-900'}`}>{plan.name}</Text>
      </View>
      <Text className={`mb-5 text-sm ${featured ? 'text-neutral-300' : 'text-neutral-500'}`}>{plan.tagline}</Text>

      {/* Precio */}
      <View className="mb-1 flex-row items-end gap-1.5">
        <Text className={`text-4xl font-black ${featured ? 'text-white' : 'text-neutral-900'}`}>{mainPrice}</Text>
        {!!period && (
          <Text className={`mb-1.5 text-sm ${featured ? 'text-neutral-400' : 'text-neutral-500'}`}>{period}</Text>
        )}
      </View>
      <Text className={`mb-4 text-xs ${featured ? 'text-neutral-400' : 'text-neutral-500'}`}>{detail}</Text>

      {/* Lo que diferencia a los planes: créditos diarios de NekoAI */}
      <View
        className={`mb-6 flex-row items-center gap-2.5 rounded-2xl px-3.5 py-2.5 ${
          featured ? 'bg-white/10' : 'border border-yellow-100 bg-yellow-50'
        }`}
      >
        <Sparkles size={16} color={featured ? colors.yellow400 : colors.amber600} />
        <Text className={`text-lg font-black ${featured ? 'text-white' : 'text-neutral-900'}`}>
          {formatCredits(plan.dailyCredits)}
        </Text>
        <Text className={`flex-1 text-xs ${featured ? 'text-neutral-300' : 'text-neutral-600'}`}>
          créditos de NekoAI cada día
        </Text>
      </View>

      {trialDays > 0 && !ctaDisabled && (
        <Text className={`mb-2 text-center text-xs font-bold ${featured ? 'text-yellow-400' : 'text-green-700'}`}>
          {trialDays} días gratis · cancela cuando quieras
        </Text>
      )}

      <Pressable
        onPress={onSelect}
        disabled={ctaDisabled || isLoading}
        accessibilityRole="button"
        className={`w-full flex-row items-center justify-center gap-2 rounded-xl py-3 ${
          ctaDisabled
            ? featured
              ? 'bg-white/10'
              : 'bg-neutral-100'
            : featured
              ? 'bg-yellow-400 active:bg-yellow-300'
              : plan.id === 'premium'
                ? 'bg-red-500 active:bg-red-600'
                : 'bg-neutral-900 active:bg-neutral-800'
        }`}
      >
        {isLoading && <ActivityIndicator size="small" color={featured ? colors.neutral900 : colors.white} />}
        <Text
          className={`text-sm font-bold ${
            ctaDisabled ? 'text-neutral-400' : featured ? 'text-neutral-900' : 'text-white'
          }`}
        >
          {ctaLabel}
        </Text>
      </Pressable>

      <View className="mt-6 gap-3">
        {plan.features.map((feature) => (
          <View key={feature} className="flex-row items-start gap-2.5">
            <View style={{ marginTop: 2 }}>
              <Check size={16} color={featured ? colors.yellow400 : colors.green600} strokeWidth={3} />
            </View>
            <Text className={`flex-1 text-sm ${featured ? 'text-neutral-200' : 'text-neutral-600'}`}>{feature}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
