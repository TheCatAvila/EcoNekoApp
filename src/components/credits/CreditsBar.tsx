import { Text, View } from 'react-native';
import { useCredits } from '../../context/CreditsContext';
import { formatCredits, getPlan } from '../../config/plans';
import type { CreditBalance } from '../../services/creditsService';

/** Porcentaje usado del día (0–100). */
export const usedPercent = (b: CreditBalance) =>
  b.dailyCredits > 0 ? Math.min(100, Math.round((Math.min(b.used, b.dailyCredits) / b.dailyCredits) * 100)) : 0;

/** La barra se llena a medida que se usa: verde → amarillo → rojo (los colores de EcoNeko). */
const fillColor = (percent: number) => (percent >= 90 ? 'bg-red-500' : percent >= 60 ? 'bg-yellow-400' : 'bg-green-500');

/** "en 5 h 20 min" hasta la recarga. */
export function resetsInLabel(resetsAt: string) {
  const minutes = Math.max(0, Math.round((new Date(resetsAt).getTime() - Date.now()) / 60_000));
  if (minutes < 1) return 'en un momento';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `en ${h} h${m > 0 ? ` ${m} min` : ''}` : `en ${m} min`;
}

export function CreditsMeter({ balance, className = 'h-2' }: { balance: CreditBalance; className?: string }) {
  const percent = usedPercent(balance);
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Créditos de NekoAI usados hoy"
      accessibilityValue={{ min: 0, max: balance.dailyCredits, now: Math.min(balance.used, balance.dailyCredits) }}
      className={`flex-1 overflow-hidden rounded-full bg-neutral-100 ${className}`}
    >
      <View className={`h-full rounded-full ${fillColor(percent)}`} style={{ width: `${percent}%` }} />
    </View>
  );
}

/**
 * Créditos de NekoAI del día sobre el cuadro de texto (variante "panel" de la web): la barra se va
 * llenando a medida que se usa la IA y avisa cuando se acaban.
 * (La tarjeta completa de la página de planes llega con la migración de Planes).
 */
export default function CreditsBar() {
  const { balance, costOf } = useCredits();
  if (!balance) return null;

  const exhausted = balance.remaining < costOf('ChatMessage');
  const usedLabel = `${formatCredits(Math.min(balance.used, balance.dailyCredits))} de ${formatCredits(balance.dailyCredits)}`;
  const nextPlan = balance.nextPlan ? getPlan(balance.nextPlan.planId) : null;

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2.5">
        <Text className="text-[11px] font-bold text-neutral-500">Créditos de hoy</Text>
        <CreditsMeter balance={balance} className="h-1.5" />
        <Text className={`text-[11px] font-bold ${exhausted ? 'text-red-600' : 'text-neutral-500'}`}>{usedLabel}</Text>
      </View>
      {exhausted && (
        <View className="rounded-xl border border-red-100 bg-red-50 px-3 py-2">
          <Text className="text-xs text-red-700">
            Usaste tus créditos de hoy. Se recargan {resetsInLabel(balance.resetsAt)}.
            {nextPlan ? ` Con ${nextPlan.name} tendrías ${formatCredits(balance.nextPlan!.dailyCredits)} al día.` : ''}
          </Text>
        </View>
      )}
    </View>
  );
}
