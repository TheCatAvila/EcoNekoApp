import { Text, View } from 'react-native';
import { FileText, MessageCircle, Mic, Phone, type LucideIcon } from 'lucide-react-native';
import { useCredits } from '../../context/CreditsContext';
import { usePlanCatalog } from '../../context/PlanCatalogContext';
import { CREDIT_ACTIONS, CREDIT_ACTION_LABELS, formatCredits, type CreditAction } from '../../config/plans';
import { colors } from '../ui/theme';

const ACTION_ICONS: Record<CreditAction, LucideIcon> = {
  ChatMessage: MessageCircle,
  AudioMessage: Mic,
  DocumentRead: FileText,
  VoiceMinute: Phone,
};

/** Porcentaje usado del día (0–100). */
const usedPercent = (used: number, daily: number) =>
  daily > 0 ? Math.min(100, Math.round((Math.min(used, daily) / daily) * 100)) : 0;

/** La barra se llena a medida que se usa: verde → amarillo → rojo (los colores de EcoNeko). */
const fillColor = (percent: number) => (percent >= 90 ? 'bg-red-500' : percent >= 70 ? 'bg-yellow-400' : 'bg-green-500');

/**
 * Detalle de créditos en Planes (igual que la web): el único lugar con el saldo completo (usados / total), la hora
 * de recarga, el plan actual y cuánto cuesta cada acción. No se traduce a cantidad de mensajes.
 */
export default function CreditsDetailCard() {
  const { balance, costOf, resetTime, upgradeText } = useCredits();
  const { getPlan } = usePlanCatalog();
  if (!balance) return null;

  const used = Math.min(balance.used, balance.dailyCredits);
  const percent = usedPercent(balance.used, balance.dailyCredits);

  return (
    <View className="rounded-3xl border border-neutral-100 bg-white p-6 shadow-sm">
      <Text className="text-xs font-bold uppercase tracking-wider text-neutral-400">
        Tus créditos de NekoAI hoy · Plan {getPlan(balance.planId).name}
      </Text>
      <Text className="mt-1 text-3xl font-black text-neutral-900">
        {formatCredits(used)}
        <Text className="text-base font-bold text-neutral-400"> usados de {formatCredits(balance.dailyCredits)}</Text>
      </Text>
      <Text className="mt-1 text-sm text-neutral-500">Se recargan a las {resetTime} y no se acumulan.</Text>

      <View
        accessibilityRole="progressbar"
        accessibilityLabel="Créditos de NekoAI usados hoy"
        accessibilityValue={{ min: 0, max: balance.dailyCredits, now: used }}
        className="mt-4 h-3 overflow-hidden rounded-full bg-neutral-100"
      >
        <View className={`h-full rounded-full ${fillColor(percent)}`} style={{ width: `${percent}%` }} />
      </View>
      <Text className="mt-1.5 text-xs text-neutral-400">Te quedan {formatCredits(balance.remaining)} créditos hoy.</Text>

      <Text className="mt-6 text-xs font-bold uppercase tracking-wider text-neutral-400">Cuánto usa cada acción</Text>
      <View className="mt-2 gap-3">
        {CREDIT_ACTIONS.map((action) => {
          const Icon = ACTION_ICONS[action];
          return (
            <View key={action} className="flex-row items-center gap-3 rounded-2xl bg-neutral-50 p-3.5">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-white shadow-sm">
                <Icon size={16} color={colors.neutral700} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-neutral-800">{CREDIT_ACTION_LABELS[action].name}</Text>
                <Text className="text-xs text-neutral-500">
                  {formatCredits(costOf(action))} créditos {CREDIT_ACTION_LABELS[action].unit}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {!!upgradeText && <Text className="mt-5 text-sm text-neutral-600">{upgradeText}.</Text>}
    </View>
  );
}
