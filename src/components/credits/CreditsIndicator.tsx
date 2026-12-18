import { View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { useCredits } from '../../context/CreditsContext';
import { availableRatio, freeRatio } from '../../lib/credits/creditState';
import { colors } from '../ui/theme';

/**
 * Indicador discreto de créditos en la cabecera del chat (igual que la web). No aparece mientras quede más del
 * 30 %: un medidor siempre visible hace sentir que cada mensaje cuesta. Nunca muestra números ni mensajes restantes.
 */
export default function CreditsIndicator() {
  const { balance, level, resetTime, free } = useCredits();
  if (!balance || level === 'ok') return null;

  const percent = Math.round((free ? freeRatio(free) : availableRatio(balance)) * 100);
  const low = level === 'low';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        free ? `Mensajes con NekoAI de hoy · Se renuevan a las ${resetTime}` : `Créditos de hoy · Se recargan a las ${resetTime}`
      }
      className="h-8 flex-row items-center gap-1.5 px-2"
    >
      <Sparkles size={14} color={low ? colors.yellow500 : colors.red500} />
      <View className="h-1.5 w-8 overflow-hidden rounded-full bg-neutral-100">
        <View className={`h-full rounded-full ${low ? 'bg-yellow-400' : 'bg-red-500'}`} style={{ width: `${percent}%` }} />
      </View>
    </View>
  );
}
