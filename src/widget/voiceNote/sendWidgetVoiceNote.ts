// src/widget/voiceNote/sendWidgetVoiceNote.ts
/*
 * Envío de una nota de voz del widget, fuera de React: la tarjeta se cierra apenas se graba y esto sigue
 * corriendo por detrás. Al terminar avisa con una notificación; sin permiso de notificaciones, con un aviso corto (Toast).
 *
 * Mientras se envía corre un servicio en primer plano (modules/voice-note-keep-alive): desde Android 15 el sistema
 * le corta la red a la app ~5 s después de pasar a segundo plano, y la respuesta de NekoAI tarda más que eso.
 * Sin el servicio la API creaba el borrador pero la app avisaba "No se pudo enviar tu nota de voz".
 *
 * Las notas del widget de un mismo día van a la misma conversación de NekoAI, para no llenar el historial.
 * Los borradores NO se confirman aquí: quedan en la bandeja (nada se registra sin que el usuario lo confirme).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ToastAndroid } from 'react-native';
import { startVoiceNoteKeepAlive, stopVoiceNoteKeepAlive } from '../../../modules/voice-note-keep-alive';
import { ApiError, isCreditsExhausted } from '../../lib/apiClient';
import { todayISO } from '../../lib/dates';
import { showVoiceNoteNotification, type NotificationAction } from '../../lib/notifications';
import { notifyDraftsChanged } from '../../services/aiDraftsService';
import { sendVoiceNoteApi, type SendChatMessageResponseDto } from '../../services/chatService';

const CONVERSATION_KEY = 'econeko_widget_voice_conversation';

async function getTodayConversation(): Promise<number | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(CONVERSATION_KEY)) ?? 'null') as { id: number; date: string } | null;
    return saved && saved.date === todayISO() ? saved.id : null;
  } catch {
    return null;
  }
}

const saveConversation = (id: number) =>
  AsyncStorage.setItem(CONVERSATION_KEY, JSON.stringify({ id, date: todayISO() })).catch(() => undefined);

/** Texto de NekoAI sin markdown, en una línea y corto (la notificación lo muestra completo al expandirla). */
const plainText = (text: string, max = 280) => {
  const clean = text
    .replace(/\*\*|__|`/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

async function notify(title: string, body: string, action: NotificationAction) {
  const shown = await showVoiceNoteNotification({ title, body, action });
  if (!shown) ToastAndroid.show(title, ToastAndroid.LONG);
}

const draftsTitle = (count: number) =>
  count === 1 ? 'Quedó un borrador en tu bandeja' : `Quedaron ${count} borradores en tu bandeja`;

async function send(wav: Uint8Array, durationSeconds: number): Promise<SendChatMessageResponseDto> {
  const conversationId = await getTodayConversation();
  try {
    return await sendVoiceNoteApi(wav, conversationId, durationSeconds);
  } catch (err) {
    // La conversación del día se eliminó desde el chat: se empieza otra
    if (conversationId && err instanceof ApiError && err.status === 404) return sendVoiceNoteApi(wav, null, durationSeconds);
    throw err;
  }
}

/**
 * Llamar con la tarjeta todavía visible: el servicio en primer plano parte aquí, antes del primer await
 * (Android no lo deja partir con la app ya en segundo plano).
 */
export async function sendWidgetVoiceNote(wav: Uint8Array, durationSeconds: number): Promise<void> {
  startVoiceNoteKeepAlive();
  try {
    const response = await send(wav, durationSeconds);
    await saveConversation(response.conversationId);

    const drafts = response.drafts?.length ?? 0;
    // Si la app está abierta, el aviso de la bandeja se actualiza al tiro
    if (drafts) notifyDraftsChanged();

    await notify(
      drafts ? draftsTitle(drafts) : 'NekoAI respondió tu nota de voz',
      plainText(response.reply) || (response.transcript ?? ''),
      drafts ? 'open-drafts' : 'open-chat',
    );
  } catch (err) {
    // Sin respuesta (status 0) no se sabe si la API alcanzó a anotarla: mejor revisar la bandeja que duplicarla
    if (err instanceof ApiError && err.status === 0) {
      await notify(
        'No supimos si llegó tu nota de voz',
        `${err.message} Revisa tu bandeja antes de grabarla de nuevo: puede que NekoAI sí la haya anotado.`,
        'open-drafts',
      );
      return;
    }
    const reason = isCreditsExhausted(err)
      ? err.message
      : err instanceof Error && err.message
        ? err.message
        : 'No pude conectarme con el servidor.';
    await notify('No se pudo enviar tu nota de voz', `${reason} Toca para grabarla de nuevo.`, 'record-again');
  } finally {
    stopVoiceNoteKeepAlive();
  }
}
