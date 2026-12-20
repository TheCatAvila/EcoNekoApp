// modules/voice-note-keep-alive/index.ts
/*
 * Servicio en primer plano de Android mientras se envía una nota de voz del widget (ver VoiceNoteSendService.kt).
 * Si el módulo no está en el build (Expo Go, o un build anterior a este cambio), las funciones no hacen nada:
 * el envío funciona igual que antes.
 */
import { requireOptionalNativeModule } from 'expo';

interface VoiceNoteKeepAliveModule {
  start(title: string, body: string): boolean;
  stop(): void;
}

const native = requireOptionalNativeModule<VoiceNoteKeepAliveModule>('VoiceNoteKeepAlive');

/** Llamar con la tarjeta todavía visible (antes de cerrarla). */
export function startVoiceNoteKeepAlive(
  title = 'Enviando tu nota de voz…',
  body = 'NekoAI la está anotando.',
): boolean {
  try {
    return native?.start(title, body) ?? false;
  } catch {
    return false;
  }
}

export function stopVoiceNoteKeepAlive() {
  try {
    native?.stop();
  } catch {
    // nada: sin módulo no hay servicio que detener
  }
}
