// Colores de Tailwind usados en props que no aceptan className
// (iconos de lucide, placeholderTextColor, ActivityIndicator, gradientes).
export const colors = {
  white: '#ffffff',
  neutral50: '#fafafa',
  neutral100: '#f5f5f5',
  neutral300: '#d4d4d4',
  neutral400: '#a3a3a3',
  neutral500: '#737373',
  neutral700: '#404040',
  neutral800: '#262626',
  neutral900: '#171717',
  red400: '#f87171',
  red500: '#ef4444',
  red600: '#dc2626',
  amber50: '#fffbeb',
  amber200: '#fde68a',
  amber300: '#fcd34d',
  amber400: '#fbbf24',
  amber500: '#f59e0b',
  yellow300: '#fde047',
  yellow400: '#facc15',
  yellow500: '#eab308',
  yellow600: '#ca8a04',
  green400: '#4ade80',
  green500: '#22c55e',
  green600: '#16a34a',
  lime50: '#f7fee7',
  blue600: '#2563eb',
  purple600: '#9333ea',
  // Íconos de los tipos de borrador de NekoAI (text-*-700 en la web)
  neutral200: '#e5e5e5',
  neutral600: '#525252',
  red700: '#b91c1c',
  amber600: '#d97706',
  amber700: '#b45309',
  amber800: '#92400e',
  green700: '#15803d',
  blue700: '#1d4ed8',
  purple700: '#7e22ce',
  sky700: '#0369a1',
  emerald700: '#047857',
  pink700: '#be185d',
  orange700: '#c2410c',
  indigo700: '#4338ca',
  teal700: '#0f766e',
  // Tarjetas del inicio por estado (franja de color y degradé suave, igual que la web)
  emerald50: '#ecfdf5',
  emerald100: '#d1fae5',
  emerald500: '#10b981',
  yellow50: '#fefce8',
  yellow100: '#fef9c3',
  amber100: '#fef3c7',
  red50: '#fef2f2',
  red100: '#fee2e2',
  // Paleta de Neko (igual que tailwind.config.js → neko.*)
  nekoCoin: '#FBB504',
  nekoInk: '#1F2430',
  nekoSlate: '#3B4456',
  nekoMuted: '#6F6556',
  nekoOrange: '#F38C39',
  nekoCream: '#FFF4DE',
  nekoLime: '#F1F9E4',
  nekoLine: '#F0DDB8',
} as const;

/** Tarjetas cálidas (la guía de gasto, la invitación a llamar): degradé crema → lima, como los widgets. */
export const warmCardGradient = [colors.nekoCream, colors.nekoLime] as const;

/** Gradiente de marca (from-red-500 via-yellow-400 to-green-500). */
export const brandGradient = [colors.red500, colors.yellow400, colors.green500] as const;

/** Fondo de las pantallas (from-amber-50 via-white to-lime-50). */
export const backgroundGradient = [colors.amber50, colors.white, colors.lime50] as const;
