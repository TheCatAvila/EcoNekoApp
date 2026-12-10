// Piezas compartidas de los widgets de Android: colores, íconos y la marca (anillo tricolor de NekoAI).
// Los widgets los dibuja Android, no React Native: no hay className ni lucide, así que los íconos son SVG
// con los mismos trazos de lucide y los colores son los de src/components/ui/theme.ts.
import { FlexWidget, SvgWidget } from 'react-native-android-widget';

export const W = {
  card: '#171717', // neutral-900, como la tarjeta "Te quedan" del inicio
  surface: '#262626', // neutral-800
  white: '#ffffff',
  text: '#e5e5e5', // neutral-200
  muted: '#a3a3a3', // neutral-400
  subtle: '#737373', // neutral-500
  yellow: '#facc15', // yellow-400: "no gastes más de"
  amber: '#fbbf24', // amber-400: el gato de NekoAI
  green: '#22c55e', // green-500
  red: '#f87171', // red-400: en rojo
  redSoft: '#fecaca', // red-200
  redBox: 'rgba(239, 68, 68, 0.16)',
  red500: '#ef4444',
} as const;

/** Radio de las tarjetas (rounded-3xl de la app). */
export const CARD_RADIUS = 24;

type IconName = 'mic' | 'phone' | 'eye' | 'eyeOff' | 'refresh' | 'calendar' | 'alert' | 'cat';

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
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M8 14v.5"/><path d="M16 14v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
};

export const iconSvg = (name: IconName, color: string, strokeWidth = 2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;

export function Icon({ name, color, size, strokeWidth }: { name: IconName; color: string; size: number; strokeWidth?: number }) {
  return <SvgWidget svg={iconSvg(name, color, strokeWidth)} style={{ width: size, height: size }} />;
}

/** El gato de NekoAI con el anillo tricolor de la marca (como NekoAvatar en la app). */
const AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><defs><linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${W.red500}"/><stop offset="0.5" stop-color="${W.yellow}"/><stop offset="1" stop-color="${W.green}"/></linearGradient></defs><circle cx="20" cy="20" r="20" fill="url(#ring)"/><circle cx="20" cy="20" r="17.5" fill="${W.card}"/><g transform="translate(10 10) scale(0.8333)" fill="none" stroke="${W.amber}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS.cat}</g></svg>`;

export function NekoAvatar({ size }: { size: number }) {
  return <SvgWidget svg={AVATAR_SVG} style={{ width: size, height: size }} />;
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
