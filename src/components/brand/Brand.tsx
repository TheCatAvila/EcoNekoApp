import { Image, type ImageStyle, type StyleProp } from 'react-native';

/** Imágenes de marca: el logo (Neko en la billetera), la cara de Neko y las ilustraciones. */
export const BRAND_IMAGES = {
  logo: require('../../../assets/brand/econeko-logo.png'),
  face: require('../../../assets/brand/neko-face.png'),
} as const;

export const ILLUSTRATIONS = {
  /** Patita alzada sobre billetes y tarjeta: bienvenida. */
  hero: require('../../../assets/illustrations/neko-hero.png'),
  /** Revisando una cartola: documentos y estados de cuenta. */
  documentos: require('../../../assets/illustrations/neko-documentos.png'),
  /** Patita en la oreja escuchando un audio: chat, notas de voz y llamada. */
  voz: require('../../../assets/illustrations/neko-voz.png'),
  /** Pulgar arriba con check: todo confirmado. */
  ok: require('../../../assets/illustrations/neko-ok.png'),
} as const;

/**
 * Neko de medio cuerpo, cortado derecho abajo, para que se asome detrás del borde de una tarjeta.
 * Son los mismos recortes de los widgets.
 */
export const NEKO_PEEK = {
  /** Saludando con la patita: el gato de la suerte. */
  wave: { source: require('../../../assets/widget/neko-wave.png'), ratio: 366 / 339 },
  /** Mirando hacia abajo, revisando la cuenta. */
  docs: { source: require('../../../assets/widget/neko-docs.png'), ratio: 344 / 329 },
  /** Patita en la oreja, escuchando. */
  listen: { source: require('../../../assets/widget/neko-listen.png'), ratio: 386 / 334 },
} as const;

/** Proporción ancho / alto de cada ilustración (para no deformarlas). */
const ILLUSTRATION_RATIO: Record<keyof typeof ILLUSTRATIONS, number> = {
  hero: 690 / 900,
  documentos: 884 / 900,
  voz: 850 / 900,
  ok: 799 / 900,
};

/** Logo de EcoNeko. Fondo transparente: sobre oscuro conviene ponerlo en una tarjeta blanca. */
export function EcoNekoLogo({ size = 40 }: { size?: number }) {
  return (
    <Image
      source={BRAND_IMAGES.logo}
      accessibilityLabel="EcoNeko"
      style={{ width: size, height: size }}
      resizeMode="contain"
    />
  );
}

/** Cara de Neko en círculo blanco (avatar de NekoAI). */
export function NekoFace({ size, style }: { size: number; style?: StyleProp<ImageStyle> }) {
  return (
    <Image
      source={BRAND_IMAGES.face}
      accessibilityIgnoresInvertColors
      style={[{ width: size, height: size, borderRadius: size / 2 }, style]}
      resizeMode="cover"
    />
  );
}

/** Ilustración de Neko a la altura indicada, sin deformar. */
export function NekoIllustration({
  name,
  height,
  label,
}: {
  name: keyof typeof ILLUSTRATIONS;
  height: number;
  /** Texto para lectores de pantalla; sin texto se considera decorativa. */
  label?: string;
}) {
  return (
    <Image
      source={ILLUSTRATIONS[name]}
      accessible={!!label}
      accessibilityLabel={label}
      style={{ height, width: Math.round(height * ILLUSTRATION_RATIO[name]) }}
      resizeMode="contain"
    />
  );
}

/** Neko asomándose: se pone detrás de una tarjeta, con la parte de abajo tapada por ella. */
export function NekoPeek({ name, height, style }: { name: keyof typeof NEKO_PEEK; height: number; style?: StyleProp<ImageStyle> }) {
  const { source, ratio } = NEKO_PEEK[name];
  return (
    <Image
      source={source}
      accessibilityIgnoresInvertColors
      style={[{ width: Math.round(height * ratio), height }, style]}
      resizeMode="contain"
    />
  );
}
