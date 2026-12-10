import { request } from '../lib/apiClient';
import { buildMultipartBody } from '../lib/voice/voiceNote';
import type { AiDraft } from './aiDraftsService';
import type { MessageAttachment } from './documentsService';

/*
 * NekoAI (etapa 1): las conversaciones se guardan en el servidor.
 *   POST   /AiChat/ask                          { message, conversationId?, attachmentIds? }
 *   POST   /AiChat/ask-audio                    multipart: audio (WAV 16 kHz), conversationId?, durationSeconds?
 *   GET    /AiChat/conversations                mis conversaciones (más recientes primero)
 *   GET    /AiChat/conversations/{id}/messages  mensajes en orden cronológico
 *   DELETE /AiChat/conversations/{id}
 * El historial ya no se envía desde el navegador: el backend lo lee de la conversación.
 */

export type MessageRole = 'user' | 'assistant';

/** Mensaje enviado como nota de voz: el texto del mensaje es la transcripción (el audio no se guarda). */
export interface VoiceNoteInfo {
  /** Solo en notas recién grabadas: el servidor no guarda la duración. */
  durationSeconds?: number;
  status: 'sending' | 'sent' | 'failed';
  /** Mensaje de error que se mostró al fallar (se quita al reintentar). */
  errorMessageId?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  /** Hora (o fecha y hora si no es de hoy) ya formateada para mostrar. */
  createdAt: string;
  suggestedFollowUps?: string[];
  /** Borradores que NekoAI propuso en esta respuesta (etapa 2). */
  drafts?: AiDraft[];
  /** Documentos que el usuario adjuntó a este mensaje (etapa 3). */
  attachments?: MessageAttachment[];
  /** Si el usuario lo envió como nota de voz. */
  voiceNote?: VoiceNoteInfo;
  /** Tarjetas que NekoAI dejó en pantalla (p. ej. datos de transferencia). Solo traen referencias: los datos se piden aparte. */
  cards?: AiUiCard[];
}

/** Tarjeta de interfaz que acompaña una respuesta de NekoAI. Gemini nunca ve su contenido. */
export interface AiUiCard {
  kind: 'transferInfo' | string;
  accountIds: number[];
}

export interface SendChatMessageResponseDto {
  reply: string;
  suggestedFollowUps?: string[];
  conversationId: number;
  conversationTitle: string;
  messageId: number;
  userMessageId?: number;
  drafts?: AiDraft[];
  attachments?: MessageAttachment[];
  /** Solo en notas de voz: lo que se entendió del audio. */
  transcript?: string | null;
  cards?: AiUiCard[];
}

export interface ConversationSummary {
  id: number;
  title: string;
  createdAt: string;
  lastMessageAt: string;
  messageCount: number;
  lastMessagePreview: string | null;
}

interface StoredMessageDto {
  id: number;
  role: MessageRole;
  content: string;
  suggestedFollowUps: string[];
  createdAt: string;
  drafts?: AiDraft[];
  attachments?: MessageAttachment[];
  isVoiceNote?: boolean;
  cards?: AiUiCard[];
}

const isSameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "14:32" si es de hoy; "28 nov, 14:32" si es de otro día. */
export const formatMessageTime = (date: Date) => {
  const time = date.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  if (isSameDay(date, new Date())) return time;
  return `${date.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}, ${time}`;
};

/** "Hoy", "Ayer" o "28 nov" para la lista de conversaciones. */
export const formatConversationDate = (iso: string) => {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(date, today)) return 'Hoy';
  if (isSameDay(date, yesterday)) return 'Ayer';
  return date.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
};

export const sendChatMessageApi = (message: string, conversationId: number | null, attachmentIds: number[] = []) =>
  request<SendChatMessageResponseDto>('/AiChat/ask', {
    method: 'POST',
    body: { message: message.trim(), conversationId, attachmentIds: attachmentIds.length ? attachmentIds : undefined },
    auth: true,
  });

/** Nota de voz (WAV de hasta 30 s): el backend la transcribe y NekoAI responde igual que a un mensaje. */
export function sendVoiceNoteApi(wav: Uint8Array, conversationId: number | null, durationSeconds: number) {
  const fields: Record<string, string> = {
    // Entero: el binding de formularios de .NET depende de la cultura del servidor para los decimales
    durationSeconds: String(Math.ceil(durationSeconds)),
  };
  if (conversationId) fields.conversationId = String(conversationId);

  const { body, contentType } = buildMultipartBody(fields, {
    field: 'audio',
    fileName: 'nota-de-voz.wav',
    contentType: 'audio/wav',
    data: wav,
  });
  return request<SendChatMessageResponseDto>('/AiChat/ask-audio', {
    method: 'POST',
    auth: true,
    rawBody: { data: body, contentType },
  });
}

export const getConversations = async (): Promise<ConversationSummary[]> =>
  (await request<ConversationSummary[]>('/AiChat/conversations', { auth: true })) ?? [];

export async function getConversationMessages(conversationId: number): Promise<ChatMessage[]> {
  const list = await request<StoredMessageDto[]>(`/AiChat/conversations/${conversationId}/messages`, {
    auth: true,
  });

  return (list ?? []).map((m) => ({
    id: `srv-${m.id}`,
    role: m.role,
    content: m.content,
    createdAt: formatMessageTime(new Date(m.createdAt)),
    suggestedFollowUps: m.suggestedFollowUps?.length ? m.suggestedFollowUps : undefined,
    drafts: m.drafts?.length ? m.drafts : undefined,
    attachments: m.attachments?.length ? m.attachments : undefined,
    voiceNote: m.isVoiceNote ? { status: 'sent' as const } : undefined,
    cards: m.cards?.length ? m.cards : undefined,
  }));
}

export const deleteConversation = (conversationId: number) =>
  request<boolean>(`/AiChat/conversations/${conversationId}`, { method: 'DELETE', auth: true });
