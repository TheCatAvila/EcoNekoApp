import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Phone } from 'lucide-react-native';
import { NekoFace } from '../brand/Brand';
import { Gradient } from '../ui/Gradient';
import { brandGradient, colors, warmCardGradient } from '../ui/theme';
import { useCredits } from '../../context/CreditsContext';

/*
 * Accesos a la llamada con NekoAI dentro de la app (la llamada es la forma más rápida de anotar):
 *   - El Neko flotante (NekoFloatingAssistant): al tocarlo ofrece chat, nota de voz o llamada.
 *   - CallNekoCard: invitación al final del inicio.
 * Fuera de la app: widget del escritorio y atajo del ícono (ambos abren econeko://llamar).
 */

export function startNekoCall() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  router.push('/llamar');
}

export function CallNekoCard() {
  // Antes de llamar se sabe para cuánto alcanza (si es 0, la pantalla de la llamada lo explica)
  const { voiceLabel } = useCredits();
  return (
    <Gradient
      colors={warmCardGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, borderWidth: 1, borderColor: colors.nekoLine, padding: 20 }}
    >
      <View className="flex-row items-center gap-4">
        <Gradient colors={brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 60, height: 60, borderRadius: 30, padding: 2 }}>
          <NekoFace size={56} />
        </Gradient>
        <View className="flex-1">
          <Text className="text-base font-bold text-neko-ink">¿Compraste algo?</Text>
          <Text className="text-xs text-neko-muted">
            Llama a NekoAI y díselo en voz alta. Te deja el gasto listo para confirmar.
          </Text>
        </View>
      </View>

      <Pressable
        onPress={startNekoCall}
        accessibilityRole="button"
        className="mt-4 flex-row items-center justify-center gap-2 rounded-2xl bg-green-500 py-3.5 active:bg-green-600"
      >
        <Phone size={18} color={colors.white} />
        <Text className="text-sm font-bold text-white">Llamar a NekoAI</Text>
      </Pressable>
      {!!voiceLabel && <Text className="mt-1.5 text-center text-[11px] text-neko-muted">{voiceLabel}</Text>}
    </Gradient>
  );
}
