import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { MessageCircle, X } from 'lucide-react-native';
import { NekoFace, NekoPeek, type NEKO_PEEK } from '../brand/Brand';
import { colors } from '../ui/theme';
import { useNekoChat } from '../../context/NekoChatContext';

/*
 * Botón de ayuda de una sección: al tocarlo, Neko se asoma desde abajo y lo explica en un globo de diálogo.
 * Así las explicaciones, "Lo que aprendimos" y las advertencias no ocupan espacio fijo en la pantalla
 * (en la web lo dice el asistente flotante; en la app no hay gato flotante, así que aparece al pedirlo).
 *
 *   <NekoHelpButton id="cupo" label="¿Qué es el uso del cupo?" title="Uso de tu cupo"
 *     text="..." points={['...', '...']} ctaLabel="Ir a cuentas" onCtaPress={() => router.push('/tarjetas')} />
 */

export interface NekoHelp {
  title?: string;
  text?: string;
  points?: string[];
  ctaLabel?: string;
  onCtaPress?: () => void;
  /** Cómo se asoma Neko: saludando (por defecto) o revisando la cuenta (para avisos). */
  mood?: keyof typeof NEKO_PEEK;
  /** Punto amarillo: Neko tiene algo nuevo que contar en esta sección (ej. aprendizajes del periodo). */
  hasNews?: boolean;
}

interface Props extends NekoHelp {
  /** Para lectores de pantalla (ej. "¿Qué significa esto?"). */
  label?: string;
  size?: number;
}

export default function NekoHelpButton({ label = 'Neko te lo explica', size = 32, hasNews, ...help }: Props) {
  const [open, setOpen] = useState(false);

  if (!help.text && !help.points?.length) return null;

  return (
    <>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => undefined);
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={8}
        className="items-center justify-center rounded-full border border-neko-line bg-white/90 active:scale-95"
        style={{ width: size, height: size }}
      >
        <NekoFace size={size - 8} />
        {/* El "?" chiquito: deja claro que es ayuda y no un adorno */}
        <View
          className="absolute items-center justify-center rounded-full bg-neutral-900"
          style={{ width: 14, height: 14, right: -2, bottom: -2 }}
        >
          <Text className="text-[9px] font-black text-white">?</Text>
        </View>
        {hasNews && (
          <View
            className="absolute rounded-full border-2 border-white bg-neko-coin"
            style={{ width: 10, height: 10, right: -2, top: -2 }}
          />
        )}
      </Pressable>

      <NekoSpeechBubble open={open} onClose={() => setOpen(false)} {...help} />
    </>
  );
}

/** Neko asomándose desde abajo con su globo de diálogo. Tocar fuera, la X o "Atrás" lo cierran. */
export function NekoSpeechBubble({
  open,
  onClose,
  title,
  text,
  points,
  ctaLabel,
  onCtaPress,
  mood = 'wave',
}: NekoHelp & { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { openPanel } = useNekoChat();
  const rise = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!open) return;
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
  }, [open, rise]);

  // Cierra el globo antes de navegar (dos Modal a la vez se pisan)
  const closeThen = (action: () => void) => {
    onClose();
    setTimeout(action, 220);
  };

  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] });

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View className="flex-1 bg-neutral-900/30">
        <Pressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Cerrar" />

        <Animated.View
          pointerEvents="box-none"
          style={{ position: 'absolute', left: 16, right: 12, bottom: 0, transform: [{ translateY }], opacity: rise }}
        >
          {/* El globo */}
          <View
            accessibilityViewIsModal
            accessibilityLiveRegion="polite"
            className="rounded-3xl rounded-br-md border border-neutral-200 bg-white p-4 pr-10 shadow-2xl"
            style={{ marginRight: 44, elevation: 12 }}
          >
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              hitSlop={8}
              className="absolute right-3 top-3 rounded-lg p-1 active:bg-neutral-100"
            >
              <X size={16} color={colors.neutral400} />
            </Pressable>

            {!!title && <Text className="text-base font-bold text-neutral-900">{title}</Text>}
            <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
              {!!text && <Text className={`text-sm leading-5 text-neutral-600 ${title ? 'mt-1' : ''}`}>{text}</Text>}
              {!!points?.length && (
                <View className={`gap-2 ${title || text ? 'mt-2.5' : ''}`}>
                  {points.map((point) => (
                    <View key={point} className="flex-row gap-2">
                      <View className="mt-[7px] h-1.5 w-1.5 rounded-full bg-neko-coin" />
                      <Text className="flex-1 text-sm leading-5 text-neutral-700">{point}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            <View className="mt-3 flex-row flex-wrap items-center gap-2">
              {!!ctaLabel && !!onCtaPress ? (
                <Pressable
                  onPress={() => closeThen(onCtaPress)}
                  accessibilityRole="button"
                  className="rounded-xl bg-neutral-900 px-4 py-2.5 active:bg-neutral-800"
                >
                  <Text className="text-sm font-bold text-white">{ctaLabel}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => closeThen(openPanel)}
                  accessibilityRole="button"
                  className="flex-row items-center gap-1.5 rounded-xl bg-neutral-100 px-3.5 py-2.5 active:bg-neutral-200"
                >
                  <MessageCircle size={15} color={colors.neutral700} />
                  <Text className="text-sm font-semibold text-neutral-700">Hablar con Neko</Text>
                </Pressable>
              )}
            </View>

            {/* La colita del globo, hacia Neko */}
            <View
              className="absolute border-b border-r border-neutral-200 bg-white"
              style={{ width: 16, height: 16, right: 18, bottom: -8, transform: [{ rotate: '45deg' }] }}
            />
          </View>

          {/* Neko asomándose desde el borde de abajo */}
          {/* Pegado al borde: el corte recto de abajo queda detrás de la barra del sistema */}
          <View className="items-end" style={{ marginTop: 2 }}>
            <NekoPeek name={mood} height={96 + Math.min(insets.bottom, 24)} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
