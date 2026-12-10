import { Text, View } from 'react-native';
import { FileText, MessageCircle, Mic, Phone } from 'lucide-react-native';
import { useCredits } from '../../context/CreditsContext';
import { CREDIT_ACTION_LABELS, actionsFor, formatCredits, getPlan, type CreditAction } from '../../config/plans';
import { colors } from '../ui/theme';
import { CreditsMeter, resetsInLabel, usedPercent } from './CreditsBar';

const ACTIONS: CreditAction[] = ['ChatMessage', 'AudioMessage', 'DocumentRead', 'VoiceMinute'];
const ACTION_ICONS = { ChatMessage: MessageCircle, AudioMessage: Mic, DocumentRead: FileText, VoiceMinute: Phone } as const;

/** Créditos de NekoAI de hoy en detalle (variante "detail" de CreditsBar en la web, en la pantalla de planes). */
export default function CreditsDetailCard() {
  const { balance, costOf } = useCredits();
  if (!balance) return null;

  const percent = usedPercent(balance);
  const usedLabel = `${formatCredits(Math.min(balance.used, balance.dailyCredits))} de ${formatCredits(balance.dailyCredits)}`;
  const nextPlan = balance.nextPlan ? getPlan(balance.nextPlan.planId) : null;

  return (
    <View className="rounded-3xl border border-neutral-100 bg-white p-6 shadow-sm">
      <Text className="text-xs font-bold uppercase tracking-wider text-neutral-400">Tus créditos de NekoAI hoy</Text>
      <Text className="mt-1 text-3xl font-black text-neutral-900">
        {formatCredits(balance.remaining)}
        <Text className="text-base font-bold text-neutral-400"> disponibles de {formatCredits(balance.dailyCredits)}</Text>
      </Text>
      <Text className="mt-1 text-sm text-neutral-500">Se recargan {resetsInLabel(balance.resetsAt)} (a medianoche).</Text>

      <View className="mt-4 flex-row">
        <CreditsMeter balance={balance} className="h-3" />
      </View>
      <Text className="mt-1.5 text-xs text-neutral-400">
        {usedLabel} usados ({percent}%)
      </Text>

      <View className="mt-5 gap-3">
        {ACTIONS.map((action) => {
          const Icon = ACTION_ICONS[action];
          const cost = costOf(action);
          const left = cost > 0 ? Math.floor(balance.remaining / cost) : 0;
          return (
            <View key={action} className="flex-row items-start gap-3 rounded-2xl bg-neutral-50 p-3.5">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-white shadow-sm">
                <Icon size={16} color={colors.neutral700} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-neutral-800">
                  {formatCredits(cost)}{' '}
                  <Text className="font-medium text-neutral-500">{CREDIT_ACTION_LABELS[action].unit}</Text>
                </Text>
                <Text className="text-xs text-neutral-500">
                  Hoy te alcanza para {left} {left === 1 ? CREDIT_ACTION_LABELS[action].singular : CREDIT_ACTION_LABELS[action].plural}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {balance.nextPlan && nextPlan && (
        <Text className="mt-5 text-sm text-neutral-600">
          Con <Text className="font-bold">{nextPlan.name}</Text> tendrías{' '}
          <Text className="font-bold">{formatCredits(balance.nextPlan.dailyCredits)} créditos al día</Text> (unos{' '}
          {actionsFor(balance.nextPlan.dailyCredits, 'ChatMessage')} mensajes o{' '}
          {actionsFor(balance.nextPlan.dailyCredits, 'VoiceMinute')} minutos de llamada).
        </Text>
      )}
    </View>
  );
}
