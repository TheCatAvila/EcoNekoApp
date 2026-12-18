// src/services/voiceService.ts
import { API_BASE_URL, getValidAccessToken } from '../lib/apiClient';
import type { AiDraft } from './aiDraftsService';
import type { AiUiCard } from './chatService';

/*
 * Llamada de voz con NekoAI (igual que la web): WebSocket a /AiVoice/ws.
 * En móvil la sesión va como Bearer en el handshake (React Native permite headers en WebSocket).
 *   App → API: binario = audio PCM 16 kHz. Texto = { type: 'end' } (colgar) | { type: 'audio_end' } (silenciar).
 *   API → App: binario = audio de NekoAI (PCM 24 kHz). Texto = VoiceServerMessage.
 */

export function getVoiceSocketUrl(): string {
  const base = API_BASE_URL.replace(/\/+$/, '');
  return `${base.replace(/^http/, 'ws')}/AiVoice/ws`;
}

/** Abre el WebSocket con el token de la sesión. */
export async function openVoiceSocket(): Promise<WebSocket> {
  // Renueva el JWT si está por vencer: el WebSocket no puede reintentar como las peticiones normales
  const token = await getValidAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  // El tercer parámetro (headers) es propio de React Native
  const Socket = WebSocket as unknown as new (
    url: string,
    protocols?: string | string[] | null,
    options?: { headers: Record<string, string> },
  ) => WebSocket;
  return new Socket(getVoiceSocketUrl(), null, { headers });
}

export type VoiceEndReason =
  | 'user'
  | 'assistant'
  | 'time_limit'
  | 'disconnected'
  | 'gemini_closed'
  | 'gemini_error'
  | 'setup_failed'
  | 'credits_limit'
  // Plan Gratis: terminó su llamada corta, o ya no le quedan llamadas esta semana
  | 'plan_limit'
  | 'no_credits'
  | 'error';

export type VoiceServerMessage =
  | { type: 'ready'; conversationId: number; maxSeconds: number; limitedByCredits?: boolean }
  | { type: 'transcript'; role: 'user' | 'assistant'; text: string }
  | { type: 'interrupted' }
  | { type: 'turn_complete' }
  | { type: 'tool'; name: string }
  | { type: 'drafts'; drafts: AiDraft[] }
  | { type: 'cards'; cards: AiUiCard[] }
  // 'plan': terminó la llamada corta del plan Gratis
  | { type: 'hangup'; reason?: 'time' | 'credits' | 'plan' | null }
  | { type: 'ending'; reason: 'time' | 'credits' | 'plan'; secondsLeft: number }
  | { type: 'error'; message: string; code?: string; resetsAt?: string }
  | { type: 'summary'; conversationId: number | null; reason: VoiceEndReason; drafts: AiDraft[]; cards?: AiUiCard[] };

export type VoiceClientMessage = { type: 'end' } | { type: 'audio_end' };

/** Qué está haciendo NekoAI mientras corre una herramienta (se muestra bajo el gato). */
export function toolStatusLabel(name: string): string {
  if (name.startsWith('proponer_') || name === 'descartar_borrador') return 'Preparando el borrador…';
  if (name === 'analizar_documento') return 'Revisando tu documento…';
  if (name.includes('cheque')) return 'Revisando tus cheques…';
  if (name === 'listar_cuentas') return 'Revisando tus cuentas…';
  if (name === 'proximos_pagos') return 'Revisando lo que viene por pagar…';
  if (name === 'ingresos_fijos') return 'Revisando tus ingresos fijos…';
  if (name === 'ingresos_esperados') return 'Revisando tus ingresos…';
  if (name === 'ver_borradores_pendientes') return 'Revisando tus borradores…';
  // v2 (etapa 6)
  if (name === 'cuanto_me_queda') return 'Calculando cuánto te queda…';
  if (name === 'resumen_del_periodo') return 'Revisando cómo te fue…';
  if (name === 'mis_datos_de_transferencia') return 'Buscando tus datos de transferencia…';
  return 'Revisando tus números…';
}

/**
 * Se emite al terminar una llamada. La llamada se abre fuera del layout con sesión (pantalla completa),
 * así que el chat de NekoAI se entera por aquí y recarga la lista: la llamada queda como una conversación más.
 */
export const VOICE_CALL_ENDED_EVENT = 'econeko:voice-call-ended';
