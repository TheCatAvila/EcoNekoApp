import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Check, FileText, Mail, MessageCircle, Phone, Sparkles, type LucideIcon } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import {
  callLength,
  formatCredits,
  monthlyEquivalent,
  planPrice,
  yearlySavingsPercent,
  type BillingCycle,
  type Plan,
  type PlanHighlightKey,
} from '../../config/plans';
import { Gradient } from '../ui/Gradient';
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

const HIGHLIGHT_ICONS: Record<PlanHighlightKey, LucideIcon> = {
  messages: MessageCircle,
  documents: FileText,
  call: Phone,
  reports: Mail,
};

/** Dorado de Premium (tarjeta, ícono, botón y etiqueta "N× más"). */
const GOLD_CARD = [colors.amber50, colors.white, colors.white] as const;
const GOLD_ICON = [colors.amber300, colors.yellow500] as const;
const GOLD_BUTTON = [colors.amber400, colors.yellow400, colors.amber500] as const;

/**
 * Colores de cada plan (igual que la web). Gratis va sobrio (gris) para que Plus y Premium se lean como el salto:
 * Plus es el destacado (oscuro con amarillo) y Premium va en dorado (el rojo se leía como un error).
 */
const THEME = {
  free: {
    card: 'border-neutral-200 bg-white shadow-sm',
    title: 'text-neutral-900',
    tagline: 'text-neutral-500',
    muted: 'text-neutral-500',
    rowIcon: colors.neutral400,
    rowLabel: 'text-neutral-500',
    rowValue: 'font-semibold text-neutral-700',
    divider: 'border-neutral-100',
    sectionTitle: 'text-neutral-400',
    perkCheck: colors.green600,
    perkText: 'text-neutral-600',
  },
  plus: {
    card: 'border-neutral-900 bg-neutral-900 shadow-xl',
    title: 'text-white',
    tagline: 'text-neutral-300',
    muted: 'text-neutral-400',
    rowIcon: colors.yellow400,
    rowLabel: 'text-neutral-300',
    rowValue: 'font-black text-white',
    divider: 'border-white/10',
    sectionTitle: 'text-neutral-400',
    perkCheck: colors.yellow400,
    perkText: 'text-neutral-200',
  },
  premium: {
    card: 'border-amber-300 shadow-md',
    title: 'text-neutral-900',
    tagline: 'text-neutral-500',
    muted: 'text-neutral-500',
    rowIcon: colors.amber500,
    rowLabel: 'text-neutral-600',
    rowValue: 'font-black text-neutral-900',
    divider: 'border-amber-200',
    sectionTitle: 'text-amber-600',
    perkCheck: colors.amber500,
    perkText: 'text-neutral-700',
  },
} as const;

/**
 * Tarjeta de un plan (igual que PlanCard de la web, en una columna). Los tres tienen la MISMA estructura (precio,
 * botón y cuatro filas: mensajes, documentos, llamada y reportes) para que la diferencia se vea de un vistazo.
 * Lo que tienen todos va en una franja aparte ("Todos los planes incluyen"), no repetido en cada tarjeta.
 */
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
  const theme = THEME[plan.id];
  const featured = plan.id === 'plus';
  const isFree = plan.id === 'free';
  const isPremium = plan.id === 'premium';
  const savings = yearlySavingsPercent(plan);
  const { Icon } = plan;

  // Con precio de Google Play se muestra tal cual (es lo que se cobrará); si no, el del catálogo
  const mainPrice = isFree ? '$0' : storePrice || formatCLP(cycle === 'yearly' ? planPrice(plan, 'yearly') : plan.monthlyPrice);
  const period = cycle === 'yearly' && !isFree ? '/año' : '/mes';
  const detail = isFree
    ? 'Para siempre'
    : cycle === 'yearly'
      ? `Equivale a ${formatCLP(monthlyEquivalent(plan, 'yearly'))} al mes · ahorras ${savings}%`
      : 'Se renueva cada mes';

  const content = (
    <>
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
        {isPremium ? (
          <Gradient colors={GOLD_ICON} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={20} color={colors.white} />
          </Gradient>
        ) : (
          <View className={`h-10 w-10 items-center justify-center rounded-xl ${featured ? 'bg-white/10' : 'bg-neutral-100'}`}>
            <Icon size={20} color={featured ? colors.yellow400 : colors.neutral500} />
          </View>
        )}
        <Text className={`text-xl font-black ${theme.title}`}>{plan.name}</Text>
      </View>
      <Text className={`mb-5 text-sm ${theme.tagline}`}>{plan.tagline}</Text>

      {/* Precio */}
      <View className="mb-1 flex-row items-end gap-1.5">
        <Text className={`text-4xl font-black ${theme.title}`}>{mainPrice}</Text>
        <Text className={`mb-1.5 text-sm ${theme.muted}`}>{period}</Text>
      </View>
      <Text className={`mb-4 text-xs ${theme.muted}`}>{detail}</Text>

      {/* Pagados: sus créditos y cuánto más que Gratis. Gratis no lleva este bloque (no usa créditos). */}
      {!isFree && (
        <View
          className={`mb-6 flex-row items-center gap-2.5 rounded-2xl px-3.5 py-2.5 ${
            featured ? 'bg-white/10' : 'border border-amber-200 bg-amber-50'
          }`}
        >
          <Sparkles size={16} color={featured ? colors.yellow400 : colors.amber500} />
          <Text className={`text-lg font-black ${theme.title}`}>{formatCredits(plan.dailyCredits)}</Text>
          <Text className={`flex-1 text-xs ${featured ? 'text-neutral-300' : 'text-neutral-600'}`}>créditos de NekoAI al día</Text>
          {plan.timesFree !== null && plan.timesFree > 1 && (
            <View
              accessibilityLabel={`Unas ${plan.timesFree} veces los mensajes diarios del plan Gratis`}
              className={`rounded-full px-2 py-0.5 ${featured ? 'bg-yellow-400' : 'bg-amber-400'}`}
            >
              <Text className="text-[11px] font-black text-neutral-900">{plan.timesFree}× más</Text>
            </View>
          )}
        </View>
      )}

      {trialDays > 0 && !ctaDisabled && (
        <Text className={`mb-2 text-center text-xs font-bold ${featured ? 'text-yellow-400' : 'text-amber-700'}`}>
          {trialDays} días gratis · cancela cuando quieras
        </Text>
      )}

      <Pressable
        onPress={onSelect}
        disabled={ctaDisabled || isLoading}
        accessibilityRole="button"
        className={`w-full overflow-hidden rounded-xl ${
          ctaDisabled
            ? featured
              ? 'bg-white/10'
              : 'bg-neutral-100'
            : featured
              ? 'bg-yellow-400 active:bg-yellow-300'
              : isPremium
                ? 'active:opacity-80'
                : 'border border-neutral-300 bg-white active:bg-neutral-50'
        }`}
      >
        {isPremium && !ctaDisabled && (
          <Gradient
            colors={GOLD_BUTTON}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          />
        )}
        <View className="flex-row items-center justify-center gap-2 py-3">
          {isLoading && <ActivityIndicator size="small" color={colors.neutral900} />}
          <Text className={`text-sm font-bold ${ctaDisabled ? 'text-neutral-400' : 'text-neutral-900'}`}>{ctaLabel}</Text>
        </View>
      </Pressable>

      {/* Las mismas cuatro filas en los tres planes */}
      <View className={`mt-6 border-t pt-5 ${theme.divider}`}>
        <Text className={`mb-3 text-[11px] font-bold uppercase tracking-wider ${theme.sectionTitle}`}>
          {isFree ? 'NekoAI incluye' : 'Cada día, a tu elección'}
        </Text>
        <View className="gap-2.5">
          {plan.highlights.map((h) => {
            const RowIcon = HIGHLIGHT_ICONS[h.key];
            return (
              <View key={h.key} className="flex-row items-center gap-2.5">
                <RowIcon size={16} color={theme.rowIcon} />
                <Text className={`flex-1 text-sm ${theme.rowLabel}`}>{h.label}</Text>
                <Text className={`text-right text-sm ${theme.rowValue}`}>{h.value}</Text>
              </View>
            );
          })}
        </View>

        {plan.perks.length > 0 && (
          <View className="mt-4 gap-2">
            {plan.perks.map((perk) => (
              <View key={perk} className="flex-row items-start gap-2.5">
                <View style={{ marginTop: 2 }}>
                  <Check size={16} color={theme.perkCheck} strokeWidth={3} />
                </View>
                <Text className={`flex-1 text-sm ${theme.perkText}`}>{perk}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Gratis: la bienvenida en una línea chica, no como una característica más */}
        {plan.freeLimits && (
          <Text className="mt-4 text-xs text-neutral-400">
            Tu primera semana: {plan.freeLimits.welcomeDocuments} documentos y una llamada de{' '}
            {callLength(plan.freeLimits.welcomeCallSeconds)}.
          </Text>
        )}
      </View>
    </>
  );

  const ring = isCurrent && !featured ? 'border-2 border-green-500' : '';

  // Premium: fondo con un degradado dorado suave arriba
  if (isPremium) {
    return (
      <View className={`rounded-3xl border bg-white ${theme.card} ${ring}`}>
        <Gradient colors={GOLD_CARD} locations={[0, 0.35, 1]} style={{ borderRadius: 24, padding: 24 }}>
          {content}
        </Gradient>
      </View>
    );
  }
  return <View className={`rounded-3xl border p-6 ${theme.card} ${ring}`}>{content}</View>;
}
