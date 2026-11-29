import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Cat, Inbox, Phone } from 'lucide-react-native';
import { Gradient } from '../ui/Gradient';
import { brandGradient, colors } from '../ui/theme';
import { openDraftsInbox, usePendingDraftsCount } from '../ai/DraftsInbox';

/*
 * Accesos a la llamada con NekoAI dentro de la app (la llamada es la forma más rápida de anotar):
 *   - CallNekoFab: botón flotante en todas las pestañas, sobre la barra de navegación.
 *   - CallNekoCard: tarjeta destacada en el inicio, con el aviso de borradores pendientes.
 * Fuera de la app: widget del escritorio y atajo del ícono (ambos abren econeko://llamar).
 */

export function startNekoCall() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  router.push('/llamar');
}

/** Alto de la barra de pestañas (sin la zona segura): el botón queda justo encima. */
const TAB_BAR_HEIGHT = 56;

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
        className="absolute h-16 w-16 rounded-full bg-green-500"
        style={{
          opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }],
        }}
      />
      <Pressable
        onPress={startNekoCall}
        accessibilityRole="button"
        accessibilityLabel="Llamar a NekoAI"
        className="h-16 w-16 items-center justify-center rounded-full bg-green-500 shadow-lg active:scale-95 active:bg-green-600"
        style={{ elevation: 8 }}
      >
        <Phone size={26} color={colors.white} />
        <View className="absolute -right-1 -top-1 h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-neutral-900">
          <Cat size={14} color={colors.white} />
        </View>
      </Pressable>
    </View>
  );
}

export function CallNekoCard() {
  const { count } = usePendingDraftsCount();

  return (
    <Gradient colors={brandGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} className="rounded-3xl p-0.5">
      <View className="rounded-[22px] bg-neutral-900 p-5">
        <View className="flex-row items-center gap-4">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-white/10">
            <Cat size={30} color={colors.white} strokeWidth={1.5} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-bold text-white">¿Compraste algo?</Text>
            <Text className="text-xs text-neutral-300">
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

        {count > 0 && (
          <Pressable
            onPress={openDraftsInbox}
            accessibilityRole="button"
            className="mt-3 flex-row items-center justify-center gap-2 rounded-2xl bg-white/10 py-3 active:bg-white/20"
          >
            <Inbox size={16} color={colors.amber400} />
            <Text className="text-sm font-bold text-amber-300">
              {count === 1 ? '1 borrador por confirmar' : `${count} borradores por confirmar`}
            </Text>
          </Pressable>
        )}
      </View>
    </Gradient>
  );
}
