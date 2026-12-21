import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { NekoFace } from '../brand/Brand';
import { useOptionalNekoMascot } from '../../context/NekoMascotContext';
import type { NekoPose } from './mascot/mascotConfig';

/*
 * Botón de ayuda de una sección: al tocarlo, Neko (el asistente flotante, abajo a la derecha) lo explica en su globo.
 * Así las explicaciones, "Lo que aprendimos" y las advertencias no ocupan espacio fijo en la pantalla. Igual que la web.
 *
 *   <NekoHelpButton id="cupo" label="¿Qué es el uso del cupo?" title="Uso de tu cupo"
 *     text="..." points={['...', '...']} ctaLabel="Ir a cuentas" onCtaPress={() => router.push('/tarjetas')} />
 */

export interface NekoHelp {
  /** Único en la pantalla: sirve para marcar el botón mientras su globo está abierto. */
  id: string;
  title?: string;
  text?: string;
  points?: string[];
  ctaLabel?: string;
  onCtaPress?: () => void;
  pose?: NekoPose;
  /** Punto amarillo: Neko tiene algo nuevo que contar en esta sección (ej. aprendizajes del periodo). */
  hasNews?: boolean;
}

interface Props extends NekoHelp {
  /** Para lectores de pantalla (ej. "¿Qué significa esto?"). */
  label?: string;
  size?: number;
}

export default function NekoHelpButton({ label = 'Neko te lo explica', size = 32, hasNews, ...help }: Props) {
  const mascot = useOptionalNekoMascot();

  // Fuera del layout con sesión (sin Neko flotante) o sin nada que decir, no hay botón
  if (!mascot || (!help.text && !help.points?.length)) return null;

  const bubbleId = `help-${help.id}`;
  const active = mascot.bubble?.id === bubbleId;

  const handlePress = () => {
    Haptics.selectionAsync().catch(() => undefined);
    if (active) {
      mascot.dismissBubble('close');
      return;
    }
    mascot.showBubble({
      id: bubbleId,
      source: 'event',
      title: help.title,
      text: help.text ?? '',
      points: help.points,
      pose: help.pose ?? 'talking',
      priority: 'normal',
      ctaLabel: help.ctaLabel,
      onCtaPress: help.onCtaPress,
      // Lo pediste tú: queda hasta que lo cierres
      durationMs: Infinity,
    });
  };

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      hitSlop={8}
      className={`items-center justify-center rounded-full border bg-white/90 active:scale-95 ${
        active ? 'border-neko-coin' : 'border-neko-line'
      }`}
      style={[{ width: size, height: size }, active && { borderWidth: 2 }]}
    >
      <NekoFace size={size - 8} />
      {/* El "?" chiquito: deja claro que es ayuda y no un adorno */}
      <View
        className="absolute items-center justify-center rounded-full bg-neutral-900"
        style={{ width: 14, height: 14, right: -2, bottom: -2 }}
      >
        <Text className="text-[9px] font-black text-white">?</Text>
      </View>
      {hasNews && !active && (
        <View
          className="absolute rounded-full border-2 border-white bg-neko-coin"
          style={{ width: 10, height: 10, right: -2, top: -2 }}
        />
      )}
    </Pressable>
  );
}
