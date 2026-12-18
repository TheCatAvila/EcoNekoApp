import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Phone } from 'lucide-react-native';
import { NekoFace } from '../brand/Brand';
import { Gradient } from '../ui/Gradient';
import { brandGradient, colors, warmCardGradient } from '../ui/theme';
import { useCredits } from '../../context/CreditsContext';
import { voiceMinutesLabel } from '../../lib/credits/creditState';

/*
 * Accesos a la llamada con NekoAI dentro de la app (la llamada es la forma más rápida de anotar):
 *   - CallNekoFab: botón flotante en todas las pestañas, sobre la barra de navegación: Neko grande con un
 *     teléfono chico (los borradores pendientes están en la campanita del inicio).
 *   - CallNekoCard: invitación al final del inicio.
 * Fuera de la app: widget del escritorio y atajo del ícono (ambos abren econeko://llamar).
 */

export function startNekoCall() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  router.push('/llamar');
}

/** Alto de la barra de pestañas (sin la zona segura): el botón queda justo encima. */
const TAB_BAR_HEIGHT = 56;

/** Tamaño del botón flotante: Neko con el anillo de marca. */
const FAB = 64;
const FAB_RING = 3;

export function CallNekoFab() {
  const insets = useSafeAreaInsets();
  const ring = useRef(new Animated.Value(0)).current;

  // Un latido suave cada pocos segundos para que se note sin molestar
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.delay(2600),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ring]);

  return (
    <View
      pointerEvents="box-none"
      className="absolute right-4"
      style={{ bottom: insets.bottom + TAB_BAR_HEIGHT + 12 }}
    >
      <Animated.View
        pointerEvents="none"
        className="absolute rounded-full bg-amber-400"
        style={{
          width: FAB,
          height: FAB,
          opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
        }}
      />
      <Pressable
        onPress={startNekoCall}
        accessibilityRole="button"
        accessibilityLabel="Llamar a NekoAI"
        className="active:scale-95"
        style={{ width: FAB, height: FAB, borderRadius: FAB / 2, elevation: 8 }}
      >
        <Gradient
          colors={brandGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: FAB, height: FAB, borderRadius: FAB / 2, padding: FAB_RING, alignItems: 'center', justifyContent: 'center' }}
        >
          <NekoFace size={FAB - FAB_RING * 2} />
        </Gradient>
        {/* El teléfono chico, abajo a la derecha */}
        <View
          className="absolute items-center justify-center rounded-full border-2 border-white bg-green-500"
          style={{ width: 26, height: 26, right: -3, bottom: -3 }}
        >
          <Phone size={13} color={colors.white} strokeWidth={2.5} />
        </View>
      </Pressable>
    </View>
  );
}

export function CallNekoCard() {
  // Antes de llamar se sabe para cuánto alcanza (si es 0, la pantalla de la llamada lo explica)
  const { voiceMinutes } = useCredits();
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
      {voiceMinutes !== null && voiceMinutes > 0 && (
        <Text className="mt-1.5 text-center text-[11px] text-neko-muted">{voiceMinutesLabel(voiceMinutes)}</Text>
      )}
    </Gradient>
  );
}
