/**
 * Logos de bancos e imágenes de tarjetas (igual que src/lib/assets.ts de la web).
 * La API guarda rutas relativas ("banks/santander.svg", "cards/cmr-falabella.png") o URLs absolutas.
 * Las relativas se resuelven contra EXPO_PUBLIC_ASSETS_BASE_URL (ej: un bucket); sin esa variable, contra
 * econeko.cl, que sirve la carpeta public/ del web.
 */
const ASSETS_BASE = (process.env.EXPO_PUBLIC_ASSETS_BASE_URL || 'https://econeko.cl').replace(/\/+$/, '');

export function assetUrl(path?: string | null): string | null {
  if (!path) return null;
  if (/^https?:\/\//.test(path) || path.startsWith('data:')) return path;
  return `${ASSETS_BASE}/${path.replace(/^\/+/, '')}`;
}

/** true si la imagen es SVG (Image de React Native no los dibuja: van con SvgUri). */
export const isSvg = (url: string) => /\.svg(\?.*)?$/i.test(url);

/* ───────────── Colores ───────────── */

const parseHex = (hex: string) => {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return null;
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
};

const toHex = ({ r, g, b }: { r: number; g: number; b: number }) =>
  `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

/** Aclara (amount > 0) u oscurece (amount < 0) un color hex. amount entre -1 y 1. */
export function shade(hex: string, amount: number): string {
  const rgb = parseHex(hex);
  if (!rgb) return hex;
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  return toHex({
    r: rgb.r + (target - rgb.r) * t,
    g: rgb.g + (target - rgb.g) * t,
    b: rgb.b + (target - rgb.b) * t,
  });
}

/** true si el color es claro (el texto encima debe ser oscuro). */
export function isLight(hex: string): boolean {
  const rgb = parseHex(hex);
  if (!rgb) return false;
  return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255 > 0.72;
}

/** Color por defecto cuando el banco no tiene uno (o es efectivo). */
export const NEUTRAL_CARD_COLOR = '#1f1f1f';
