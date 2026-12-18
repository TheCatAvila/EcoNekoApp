import type { CreditAction, CreditCosts } from '../../config/plans';
import type { CreditBalance } from '../../services/creditsService';

/*
 * Cómo se muestran los créditos de NekoAI dentro de la app: se hacen visibles de a poco a medida que se acercan
 * al límite, para que usar NekoAI no se sienta como gastar. Todo se calcula con lo que devuelve la API
 * (remaining, dailyCredits, costs): aquí no hay números escritos a mano salvo los porcentajes de cada nivel.
 * Regla: dentro de la app nunca se muestra cuántos mensajes quedan; la única estimación es en minutos de llamada.
 */

/**
 * - ok: más de 30 % disponible → no se muestra nada (salvo en /planes).
 * - low: 30 % o menos → indicador discreto en la cabecera del chat.
 * - warning: 10 % o menos (30 % en Gratis), o no alcanza para la acción más cara del chat → aviso sobre el cuadro de texto.
 * - blocked: no alcanza ni para un mensaje → el chat queda deshabilitado con un mensaje amable.
 */
export type CreditLevel = 'ok' | 'low' | 'warning' | 'blocked';

/** Desde aquí (fracción disponible) aparece el indicador de la cabecera. */
const LOW_RATIO = 0.3;
/** Desde aquí aparece el aviso sobre el cuadro de texto. En Gratis aparece antes, como oportunidad de mejorar. */
const WARNING_RATIO = 0.1;
const WARNING_RATIO_FREE = 0.3;

/** Fracción disponible del día (0–1). */
export const availableRatio = (balance: CreditBalance) =>
  balance.dailyCredits > 0 ? Math.min(1, Math.max(0, balance.remaining / balance.dailyCredits)) : 0;

/** ¿Alcanza para hacer esta acción una vez? */
export const canAffordAction = (balance: CreditBalance, costs: CreditCosts, action: CreditAction) =>
  balance.remaining >= costs[action];

export function creditLevel(balance: CreditBalance, costs: CreditCosts): CreditLevel {
  if (!canAffordAction(balance, costs, 'ChatMessage')) return 'blocked';

  const ratio = availableRatio(balance);
  const warningRatio = balance.planId === 'free' ? WARNING_RATIO_FREE : WARNING_RATIO;
  const priciestChatAction = Math.max(costs.DocumentRead, costs.ChatMessage);
  if (ratio <= warningRatio || balance.remaining < priciestChatAction) return 'warning';

  return ratio <= LOW_RATIO ? 'low' : 'ok';
}

/** Hora de la recarga en la hora del dispositivo, ej: "00:00". */
export const resetTimeLabel = (resetsAt: string) => {
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return '00:00';
  return date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
};

/** Minutos de llamada que alcanzan con lo que queda (la única estimación que se muestra). */
export const voiceMinutesFor = (balance: CreditBalance, costs: CreditCosts) =>
  costs.VoiceMinute > 0 ? Math.floor(balance.remaining / costs.VoiceMinute) : 0;

/** "Te alcanza para unos 5 minutos" / "alrededor de 1 minuto". */
export const voiceMinutesLabel = (minutes: number) =>
  minutes === 1 ? 'Te alcanza para alrededor de 1 minuto' : `Te alcanza para unos ${minutes} minutos`;

/** Cuántas veces más créditos diarios da el plan siguiente, con un decimal ("3,5"). null si no hay plan siguiente. */
export const upgradeMultiplier = (balance: CreditBalance): string | null => {
  if (!balance.nextPlan || balance.dailyCredits <= 0) return null;
  const ratio = Math.round((balance.nextPlan.dailyCredits / balance.dailyCredits) * 10) / 10;
  if (ratio <= 1) return null;
  return ratio.toLocaleString('es-CL', { maximumFractionDigits: 1 });
};

/** "Con Plus tendrías 3,5 veces más créditos cada día". null si ya tiene el plan más alto. */
export const upgradeMessage = (balance: CreditBalance, nextPlanName: string | null) => {
  const multiplier = upgradeMultiplier(balance);
  if (!multiplier || !nextPlanName) return null;
  return `Con ${nextPlanName} tendrías ${multiplier} veces más créditos cada día`;
};

// ------------------------------------------------------------------ textos

/** Chat bloqueado (no alcanza para un mensaje). No dice "0": puede quedar un saldo menor al costo. */
export const blockedText = (resetTime: string) => `Ya usaste tus créditos de hoy, se recargan a las ${resetTime}.`;

export const lowCreditsText = (resetTime: string) => `Te quedan pocos créditos hoy. Se recargan a las ${resetTime}.`;

/** Una acción puntual que no alcanza (el resto del chat sigue funcionando). */
const ACTION_BLOCKED_TEXT: Record<CreditAction, string> = {
  ChatMessage: 'enviar un mensaje',
  AudioMessage: 'una nota de voz',
  DocumentRead: 'leer un documento',
  VoiceMinute: 'una llamada',
};

export const actionBlockedText = (action: CreditAction, resetTime: string) =>
  action === 'ChatMessage'
    ? blockedText(resetTime)
    : `Hoy no te alcanzan los créditos para ${ACTION_BLOCKED_TEXT[action]}. Se recargan a las ${resetTime}.`;
