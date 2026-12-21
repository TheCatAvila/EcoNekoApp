// src/components/neko/mascot/mascotConfig.ts
/*
 * Configuración de Neko, el asistente flotante (igual que mascotConfig.ts de la web): sprites, tiempos,
 * mapeo de ánimos y reglas anti-spam. Todo lo ajustable está aquí.
 */
import type { ImageSourcePropType } from 'react-native';
import type { TipMood, TipSeverity } from '../../../services/habitService';

export const NEKO_POSES = ['idle', 'talking', 'listening', 'thinking', 'pointing', 'ok'] as const;
export type NekoPose = (typeof NEKO_POSES)[number];

/** Sprites 1:1 con fondo transparente, mismo encuadre y anclaje inferior (los mismos de la web). */
export const NEKO_SPRITES: Record<NekoPose, ImageSourcePropType> = {
  idle: require('../../../../assets/neko/neko-idle.png'),
  talking: require('../../../../assets/neko/neko-talking.png'),
  listening: require('../../../../assets/neko/neko-listening.png'),
  thinking: require('../../../../assets/neko/neko-thinking.png'),
  pointing: require('../../../../assets/neko/neko-pointing.png'),
  ok: require('../../../../assets/neko/neko-ok.png'),
};

/** Ánimo de un consejo del backend (GET /habit) → pose. */
export function poseForMood(mood: TipMood, hasAction: boolean): NekoPose {
  switch (mood) {
    case 'happy':
    case 'proud':
      return 'ok';
    case 'worried':
      return 'pointing';
    case 'neutral':
    default:
      return hasAction ? 'pointing' : 'talking';
  }
}

export type BubblePriority = 'urgent' | 'normal' | 'low';

export function priorityForSeverity(severity: TipSeverity): BubblePriority {
  if (severity === 'danger') return 'urgent';
  if (severity === 'warning') return 'normal';
  return 'low';
}

/** Coral de alertas (punto de aviso y acento del globo). */
export const NEKO_CORAL = '#FF4E4E';

export const MASCOT_TIMING = {
  /** Espera antes del primer globo automático (al azar entre estos dos valores). */
  firstBubbleMinMs: 18_000,
  firstBubbleMaxMs: 25_000,
  /** Mínimo entre globos automáticos. */
  autoCooldownMs: 4 * 60_000,
  /** Cada cuánto se revisa si toca mostrar un globo. */
  schedulerTickMs: 5_000,
  /** Duración por defecto de un globo (se pausa mientras lo tocas). */
  bubbleDurationMs: 9_000,
  /** Duración de la pose "ok" después de algo que salió bien. */
  okPoseMs: 3_800,
  /** Cuántos consejos recientes no se repiten. */
  recentTipsToAvoid: 6,
  /** Probabilidad de usar un consejo de la pantalla (capa 2) cuando no hay uno real del backend. */
  routeTipChance: 0.45,
} as const;

/** Claves de AsyncStorage (lo de "esta sesión" vive en memoria: dura lo que dura la app abierta). */
export const MASCOT_STORAGE = {
  /** Consejos automáticos silenciados. */
  muted: 'econeko_neko_tips_muted',
  /** Ya saludó la primera vez. */
  welcomed: 'econeko_neko_welcomed',
} as const;
