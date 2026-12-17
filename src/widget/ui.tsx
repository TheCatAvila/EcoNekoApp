// Piezas compartidas de los widgets de Android: colores, textos, íconos, montos y la mascota.
//
// Los widgets los dibuja Android, no React Native: la librería convierte este JSX en una imagen del tamaño que
// informa el escritorio. Por eso:
//  - No se usan Fragments (<>…</>): la librería no los entiende y el dibujo falla entero; el widget se queda
//    pegado con la última imagen que sí se pudo dibujar (era el bug de los widgets cortados y sin el avatar).
//  - Todo texto pasa por <Txt>, que ignora el tamaño de letra del sistema (allowFontScaling=false). Con la
//    letra grande del teléfono el texto no cabía en la tarjeta y se cortaba abajo.
//  - Nada de className ni lucide: los íconos son SVG con los mismos trazos de lucide.
import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget, type FlexWidgetStyle } from 'react-native-android-widget';
import type { ComponentProps, ReactNode } from 'react';

/** Paleta de la marca: el gato de la suerte calico (naranjo, negro, blanco), collar rojo, moneda amarilla y billete verde. */
export const W = {
  // Tarjeta: el mismo degradé cálido del fondo de la app (amber-50 → lime-50), un poco más presente
  cardFrom: '#FFF4DE',
  cardTo: '#F1F9E4',
  cardBorder: '#F0DDB8',
  ink: '#1F2430', // el trazo de Neko
  slate: '#3B4456', // la mancha negra de Neko
  muted: '#6F6556',
  subtle: '#A3967F',
  orange: '#F38C39', // la mancha naranja de Neko
  coin: '#FBB504', // la moneda del collar
  coinSoft: '#FFE38A',
  collar: '#FB4A4D', // el collar
  red: '#D92D30',
  redSoft: '#FFE1DC',
  redInk: '#B42318',
  green: '#22C55E',
  greenDark: '#15803D',
  greenSoft: '#DCFCE7',
  white: '#FFFFFF',
  chip: 'rgba(31, 36, 48, 0.06)',
  // Rayita de marca
  red500: '#EF4444',
  yellow: '#FACC15',
} as const;

/** Color en hex, como lo pide la librería. */
export type Hex = `#${string}`;

/** Radio de las tarjetas (rounded-3xl de la app). */
export const CARD_RADIUS = 24;

/**
 * Tarjeta base: el degradé de la app, un borde suave y recorta lo que se asoma (la mascota) en las esquinas.
 * El borde va por fuera (1 dp de color) porque en la librería el degradé pisa al borderColor.
 * overlap: los hijos van uno encima del otro (OverlapWidget) en vez de en fila o columna.
 */
export function Card({
  uri,
  label,
  style,
  overlap,
  children,
}: {
  uri: string;
  label?: string;
  style?: Pick<FlexWidgetStyle, 'flexDirection' | 'alignItems' | 'justifyContent'>;
  overlap?: boolean;
  children?: ReactNode;
}) {
  const inner = {
    height: 'match_parent',
    width: 'match_parent',
    borderRadius: CARD_RADIUS - 1,
    backgroundGradient: { from: W.cardFrom, to: W.cardTo, orientation: 'TL_BR' },
    overflow: 'hidden',
  } as const;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={label}
      style={{ height: 'match_parent', width: 'match_parent', borderRadius: CARD_RADIUS, backgroundColor: W.cardBorder, padding: 1 }}
    >
      {overlap ? (
        <OverlapWidget style={inner}>{children}</OverlapWidget>
      ) : (
        <FlexWidget style={{ ...inner, flexDirection: 'column', ...style }}>{children}</FlexWidget>
      )}
    </FlexWidget>
  );
}

/** Texto que no crece con el tamaño de letra del sistema (si crece, no cabe en la tarjeta y se corta). */
export function Txt(props: ComponentProps<typeof TextWidget>) {
  return <TextWidget maxLines={1} truncate="END" {...props} allowFontScaling={false} />;
}

/** "$185.430" / "-$1.514.667", sin depender de Intl del teléfono (en algunos sale "$-1.514.667"). */
export function money(amount: number) {
  const rounded = Math.round(amount);
  const digits = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${rounded < 0 ? '-' : ''}$${digits}`;
}

type IconName = 'mic' | 'phone' | 'eye' | 'eyeOff' | 'refresh' | 'calendar' | 'alert' | 'wifiOff' | 'copy' | 'check';

/** Trazos de lucide-react-native (24×24). */
const PATHS: Record<IconName, string> = {
  mic: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  phone:
    '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  refresh:
    '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  calendar:
    '<path d="M16 14v2.2l1.6 1"/><path d="M16 2v4"/><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"/><path d="M3 10h5"/><path d="M8 2v4"/><circle cx="16" cy="16" r="6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  wifiOff:
    '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
};

export const iconSvg = (name: IconName, color: string, strokeWidth = 2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;

export function Icon({ name, color, size, strokeWidth }: { name: IconName; color: Hex; size: number; strokeWidth?: number }) {
  return <SvgWidget svg={iconSvg(name, color, strokeWidth)} style={{ width: size, height: size }} />;
}

/** La cara de Neko con el anillo tricolor de la marca (como NekoAvatar en la app). */
const AVATAR_IMAGE = require('../../assets/brand/neko-avatar-ring.png');

export function NekoAvatar({ size }: { size: number }) {
  return <ImageWidget image={AVATAR_IMAGE} imageWidth={size} imageHeight={size} />;
}

/**
 * Neko de medio cuerpo, cortado derecho abajo: se pone apoyado en el borde inferior de la tarjeta y parece que
 * se asoma. Son recortes de assets/illustrations.
 */
const MASCOTS = {
  /** Saludando con la patita: el gato de la suerte. */
  wave: { image: require('../../assets/widget/neko-wave.png'), ratio: 366 / 339 },
  /** Patita en la oreja, escuchando: notas de voz y llamada. */
  listen: { image: require('../../assets/widget/neko-listen.png'), ratio: 386 / 334 },
  /** Mirando hacia abajo, revisando: cuando estás en rojo. */
  docs: { image: require('../../assets/widget/neko-docs.png'), ratio: 344 / 329 },
} as const;

export type MascotName = keyof typeof MASCOTS;

export const mascotWidth = (name: MascotName, height: number) => Math.round(height * MASCOTS[name].ratio);

export function Mascot({ name, height }: { name: MascotName; height: number }) {
  const h = Math.round(height);
  return <ImageWidget image={MASCOTS[name].image} imageWidth={mascotWidth(name, h)} imageHeight={h} />;
}

/** Rayita tricolor de la marca (rojo → amarillo → verde). */
export function BrandPill({ width = 24 }: { width?: number }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', width, height: 4, borderRadius: 2 }}>
      <FlexWidget
        style={{
          flex: 1,
          height: 4,
          borderTopLeftRadius: 2,
          borderBottomLeftRadius: 2,
          backgroundGradient: { from: W.red500, to: W.yellow, orientation: 'LEFT_RIGHT' },
        }}
      />
      <FlexWidget
        style={{
          flex: 1,
          height: 4,
          borderTopRightRadius: 2,
          borderBottomRightRadius: 2,
          backgroundGradient: { from: W.yellow, to: W.green, orientation: 'LEFT_RIGHT' },
        }}
      />
    </FlexWidget>
  );
}

/**
 * Qué hace un botón al tocarlo: abrir un enlace de la app o una acción que resuelve widgetTaskHandler por detrás
 * (ej: copiar los datos de transferencia sin abrir la app).
 */
type ButtonTarget = { uri: string; action?: undefined } | { action: string; uri?: undefined };

const clickProps = (target: ButtonTarget) =>
  target.action
    ? { clickAction: target.action }
    : { clickAction: 'OPEN_URI', clickActionData: { uri: target.uri } };

type ButtonIcon = 'mic' | 'phone' | 'copy' | 'check';

/** Botón redondo (micrófono verde, llamada en el negro de Neko, copiar datos). */
export function RoundButton({
  icon,
  label,
  size,
  color,
  ...target
}: ButtonTarget & {
  icon: ButtonIcon;
  label: string;
  size: number;
  color: Hex;
}) {
  return (
    <FlexWidget
      {...clickProps(target as ButtonTarget)}
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={icon} color={W.white} size={Math.round(size * 0.44)} strokeWidth={2.25} />
    </FlexWidget>
  );
}

/** Píldora con ícono y texto ("Anotar", "Nota de voz", "Llamar", "Mis datos"). */
export function PillButton({
  icon,
  text,
  label,
  color,
  height = 36,
  fontSize = 13,
  grow,
  textColor = W.white,
  ...target
}: ButtonTarget & {
  icon: ButtonIcon;
  text: string;
  label: string;
  color: Hex;
  height?: number;
  fontSize?: number;
  /** Ocupa el espacio que sobra en la fila (botones lado a lado). */
  grow?: boolean;
  /** Color del texto y del ícono (en botones claros). */
  textColor?: Hex;
}) {
  return (
    <FlexWidget
      {...clickProps(target as ButtonTarget)}
      accessibilityLabel={label}
      style={{
        ...(grow ? { flex: 1 } : {}),
        height,
        borderRadius: height / 2,
        backgroundColor: color,
        paddingHorizontal: Math.round(height * 0.36),
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={icon} color={textColor} size={Math.round(fontSize * 1.15)} strokeWidth={2.4} />
      <Txt text={text} style={{ marginLeft: 6, fontSize, fontWeight: '700', color: textColor }} />
    </FlexWidget>
  );
}
