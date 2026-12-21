// src/context/NekoChatContext.tsx
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import {
  deleteConversation as deleteConversationApi,
  formatMessageTime,
  getConversationMessages,
  getConversations,
  sendChatMessageApi,
  sendVoiceNoteApi,
  type ChatMessage,
  type ConversationSummary,
  type SendChatMessageResponseDto,
} from '../services/chatService';
import { notifyDraftsChanged, type AiDraft } from '../services/aiDraftsService';
import { notifyNekoOk } from '../lib/nekoEvents';
import { isCreditsExhausted, isPlanLimitReached, type PickedFile } from '../lib/apiClient';
import { useCredits } from './CreditsContext';
import { actionBlockedText, resetTimeLabel } from '../lib/credits/creditState';
import type { CreditAction } from '../config/plans';
import {
  DOCUMENT_MIME_TYPES,
  MAX_ATTACHMENTS,
  MAX_DOCUMENT_BYTES,
  deleteDocument,
  notifyDocumentsChanged,
  uploadDocument,
} from '../services/documentsService';
import { VOICE_CALL_ENDED_EVENT } from '../services/voiceService';
import { onAppEvent } from '../lib/events';

/*
 * Estado del chat con NekoAI compartido por toda la app (port de la web, etapa 6a).
 * En la web lo usaban el panel flotante y la página /asistente; en el teléfono lo usa la pestaña
 * NekoAI y cualquier pantalla que quiera abrir el chat o el selector de documentos.
 */

/** Archivo adjunto en el cuadro de texto: se sube apenas se elige y se envía con el mensaje. */
export interface PendingAttachment {
  localId: string;
  fileName: string;
  sizeBytes: number;
  status: 'uploading' | 'ready' | 'error';
  documentId?: number;
  error?: string;
}

/** Extensiones que NekoAI sabe leer. */
const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'csv', 'xlsx'];

const isAcceptedFile = (file: PickedFile) => {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return (
    ACCEPTED_EXTENSIONS.includes(ext) ||
    file.mimeType === 'application/pdf' ||
    !!file.mimeType?.startsWith('image/')
  );
};

interface NekoChatContextValue {
  // Conversación
  messages: ChatMessage[];
  conversationId: number | null;
  conversations: ConversationSummary[];
  loadingConversations: boolean;
  loadingHistory: boolean;
  isLoading: boolean;
  sendingDocuments: boolean;
  input: string;
  setInput: (value: string) => void;
  ensureLoaded: () => void;
  openConversation: (id: number) => Promise<void>;
  resetChat: () => void;
  deleteConversation: (id: number) => Promise<void>;
  send: (text?: string) => Promise<void>;
  /** Envía una nota de voz ya convertida a WAV (la transcripción aparece en la burbuja del usuario). */
  sendVoiceNote: (audio: Uint8Array, durationSeconds: number) => Promise<void>;
  /** Vuelve a enviar una nota de voz que falló (el audio se guarda en memoria solo hasta enviarse). */
  retryVoiceNote: (messageId: string) => void;

  // Borradores dentro de los mensajes
  updateDraft: (updated: AiDraft) => void;
  replaceDraft: (oldId: number, replacements: AiDraft[]) => void;

  // Adjuntos
  attachments: PendingAttachment[];
  readyAttachments: PendingAttachment[];
  uploadingAttachments: boolean;
  canAttachMore: boolean;
  /** Agrega archivos ya elegidos. Devuelve un aviso si alguno no se pudo agregar. */
  addFiles: (files: PickedFile[]) => string | null;
  /** Aviso temporal bajo el cuadro de texto (formato o cantidad de archivos, o una acción sin créditos). */
  attachNotice: string | null;
  /** Muestra un aviso temporal bajo el cuadro de texto (ej: no alcanzan los créditos para una nota de voz). */
  flashNotice: (text: string | null) => void;
  removeAttachment: (attachment: PendingAttachment) => void;
  /** Abre el selector de archivos del teléfono. */
  pickFiles: () => Promise<void>;

  /** Lleva a la pestaña NekoAI (en la web abría el panel flotante). */
  openPanel: () => void;
  /** Abre NekoAI y el selector de documentos (desde tips y estados vacíos). */
  openUpload: () => void;
  /** Abre la llamada de voz a pantalla completa. */
  openCall: () => void;
  /** Recarga la lista de conversaciones (la llamada queda guardada como una conversación más). */
  refreshConversations: () => Promise<void>;
}

const NekoChatContext = createContext<NekoChatContextValue | null>(null);

/**
 * Mensaje de NekoAI cuando el envío falla. Sin créditos (402): si todavía alcanza para un mensaje, lo que no alcanzó
 * fue la acción puntual (leer los documentos o la nota de voz) y solo se avisa eso; si no, que ya usó los de hoy
 * (el chat queda bloqueado con CreditsNotice).
 */
const buildErrorMessage = (err: unknown, creditAction: CreditAction = 'ChatMessage', chatMessageCost = 0): ChatMessage => ({
  id: `err-${Date.now()}`,
  role: 'assistant',
  // Gratis sin cupo: la API ya dice qué se acabó y cuándo vuelve
  content: isPlanLimitReached(err)
    ? err.message
    : isCreditsExhausted(err)
    ? actionBlockedText(
        typeof err.details?.remaining === 'number' && err.details.remaining >= chatMessageCost ? creditAction : 'ChatMessage',
        resetTimeLabel(typeof err.details?.resetsAt === 'string' ? err.details.resetsAt : ''),
      )
    : err instanceof Error && err.message
      ? `No pude procesar tu consulta en este momento: ${err.message}`
      : 'No pude conectarme con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  createdAt: formatMessageTime(new Date()),
});

export function NekoChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [sendingDocuments, setSendingDocuments] = useState(false);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [attachNotice, setAttachNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Créditos en una ref: addFiles y pickFiles se usan desde varios lugares y no deben cambiar en cada saldo
  const credits = useCredits();
  const creditsRef = useRef(credits);
  creditsRef.current = credits;

  const loadStartedRef = useRef(false);
  /** El usuario ya eligió qué ver (envió, abrió otra o pidió un chat nuevo): no se pisa al terminar de cargar. */
  const userChoseRef = useRef(false);
  const attachmentsRef = useRef<PendingAttachment[]>([]);
  attachmentsRef.current = attachments;
  /** Audio de las notas de voz que fallaron, para reintentar sin volver a grabar (solo en memoria). */
  const failedVoiceNotesRef = useRef(new Map<string, { audio: Uint8Array; durationSeconds: number }>());

  const readyAttachments = useMemo(
    () => attachments.filter((a) => a.status === 'ready' && a.documentId),
    [attachments],
  );
  const uploadingAttachments = attachments.some((a) => a.status === 'uploading');
  const canAttachMore = attachments.filter((a) => a.status !== 'error').length < MAX_ATTACHMENTS;

  // ------------------------------------------------------------------ conversaciones

  const loadConversation = useCallback(async (id: number) => {
    setLoadingHistory(true);
    try {
      const history = await getConversationMessages(id);
      setMessages(history);
      setConversationId(id);
    } catch {
      // Si se eliminó (o venció) en otro dispositivo, se saca de la lista
      setConversations((prev) => prev.filter((c) => c.id !== id));
      setMessages([]);
      setConversationId(null);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  const openConversation = useCallback(
    async (id: number) => {
      userChoseRef.current = true;
      await loadConversation(id);
    },
    [loadConversation],
  );

  /** Carga la lista una sola vez (al entrar a NekoAI) y abre la más reciente. */
  const ensureLoaded = useCallback(() => {
    if (loadStartedRef.current) return;
    loadStartedRef.current = true;
    setLoadingConversations(true);
    getConversations()
      .then((list) => {
        setConversations(list);
        if (list.length > 0 && !userChoseRef.current) loadConversation(list[0].id);
      })
      .catch(() => {
        // Sin historial el chat funciona igual; se reintenta la próxima vez
        loadStartedRef.current = false;
      })
      .finally(() => setLoadingConversations(false));
  }, [loadConversation]);

  /** Nuevo chat: el próximo mensaje crea otra conversación; la anterior queda guardada. */
  const resetChat = useCallback(() => {
    if (isLoading) return;
    userChoseRef.current = true;
    setMessages([]);
    setConversationId(null);
  }, [isLoading]);

  const deleteConversation = useCallback(
    async (id: number) => {
      await deleteConversationApi(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (id === conversationId) {
        setMessages([]);
        setConversationId(null);
      }
    },
    [conversationId],
  );

  // ------------------------------------------------------------------ adjuntos

  const flashNotice = useCallback((text: string | null) => {
    clearTimeout(noticeTimerRef.current);
    setAttachNotice(text);
    if (text) noticeTimerRef.current = setTimeout(() => setAttachNotice(null), 7000);
  }, []);

  /** Si no alcanzan los créditos para leer un documento se avisa y no se sube nada (el resto del chat sigue). */
  const documentBlocked = useCallback((): string | null => {
    const { canAfford, blockedTextFor } = creditsRef.current;
    if (canAfford('DocumentRead')) return null;
    const text = blockedTextFor('DocumentRead');
    flashNotice(text);
    return text;
  }, [flashNotice]);

  const addFiles = useCallback((list: PickedFile[]): string | null => {
    if (list.length === 0) return null;
    const blocked = documentBlocked();
    if (blocked) return blocked;

    const used = attachmentsRef.current.filter((a) => a.status !== 'error').length;
    const free = Math.max(0, MAX_ATTACHMENTS - used);
    const accepted = list.filter(isAcceptedFile);
    const selected = accepted.slice(0, free);

    let warning: string | null = null;
    if (accepted.length < list.length) warning = 'Solo leo PDF, fotos (JPG, PNG, HEIC), CSV o Excel.';
    if (accepted.length > free)
      warning = `Puedo leer hasta ${MAX_ATTACHMENTS} documentos por mensaje. Envía estos y luego adjunta el resto.`;
    flashNotice(warning);

    for (const file of selected) {
      const localId = `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const size = file.size ?? 0;
      if (size > MAX_DOCUMENT_BYTES) {
        setAttachments((prev) => [
          ...prev,
          { localId, fileName: file.name, sizeBytes: size, status: 'error', error: 'Máximo 10 MB' },
        ]);
        continue;
      }

      setAttachments((prev) => [...prev, { localId, fileName: file.name, sizeBytes: size, status: 'uploading' }]);
      uploadDocument(file)
        .then((doc) =>
          setAttachments((prev) =>
            prev.map((a) =>
              a.localId === localId
                ? { ...a, status: 'ready', documentId: doc.id, sizeBytes: a.sizeBytes || doc.sizeBytes }
                : a,
            ),
          ),
        )
        .catch((err) =>
          setAttachments((prev) =>
            prev.map((a) =>
              a.localId === localId
                ? { ...a, status: 'error', error: err instanceof Error && err.message ? err.message : 'No se pudo subir' }
                : a,
            ),
          ),
        );
    }
    return warning;
  }, [documentBlocked, flashNotice]);

  const removeAttachment = useCallback((attachment: PendingAttachment) => {
    setAttachments((prev) => prev.filter((a) => a.localId !== attachment.localId));
    // Se borra del servidor (si no, se limpia solo al día siguiente)
    if (attachment.documentId) deleteDocument(attachment.documentId).catch(() => undefined);
  }, []);

  const pickFiles = useCallback(async () => {
    if (documentBlocked()) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: DOCUMENT_MIME_TYPES,
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.length) return;
      addFiles(
        result.assets.map((asset: { uri: string; name: string; mimeType?: string; size?: number }) => ({
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType,
          size: asset.size,
        })),
      );
    } catch {
      flashNotice('No pude abrir tus archivos. Inténtalo de nuevo.');
    }
  }, [addFiles, documentBlocked, flashNotice]);

  // ------------------------------------------------------------------ envío

  /** Agrega la respuesta de NekoAI y deja la conversación primera en la lista. */
  const applyReply = useCallback((response: SendChatMessageResponseDto) => {
    const assistantMessage: ChatMessage = {
      id: `srv-${response.messageId}`,
      role: 'assistant',
      content: response.reply,
      createdAt: formatMessageTime(new Date()),
      suggestedFollowUps: response.suggestedFollowUps?.length ? response.suggestedFollowUps : undefined,
      drafts: response.drafts?.length ? response.drafts : undefined,
      cards: response.cards?.length ? response.cards : undefined,
    };

    setMessages((prev) => [...prev, assistantMessage]);
    // Borradores nuevos: el aviso de la bandeja se actualiza
    if (response.drafts?.length) {
      notifyDraftsChanged();
      notifyNekoOk(); // borrador listo para tu OK
    }
    setConversationId(response.conversationId);

    // La conversación queda primera en la lista (nueva o continuada)
    setConversations((prev) => [
      {
        id: response.conversationId,
        title: response.conversationTitle,
        createdAt: prev.find((c) => c.id === response.conversationId)?.createdAt ?? new Date().toISOString(),
        lastMessageAt: new Date().toISOString(),
        messageCount: (prev.find((c) => c.id === response.conversationId)?.messageCount ?? 0) + 2,
        lastMessagePreview: response.reply.replace(/\*\*/g, '').slice(0, 90),
      },
      ...prev.filter((c) => c.id !== response.conversationId),
    ]);
  }, []);

  const send = useCallback(
    async (textToSend?: string) => {
      const query = (textToSend ?? input).trim();
      const sentAttachments = attachmentsRef.current.filter((a) => a.status === 'ready' && a.documentId);
      const stillUploading = attachmentsRef.current.some((a) => a.status === 'uploading');
      if ((!query && sentAttachments.length === 0) || isLoading || stillUploading) return;

      userChoseRef.current = true;
      const userMessage: ChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: query || (sentAttachments.length === 1 ? 'Te adjunto este documento.' : 'Te adjunto estos documentos.'),
        createdAt: formatMessageTime(new Date()),
        attachments: sentAttachments.length
          ? sentAttachments.map((a) => ({ documentId: a.documentId!, fileName: a.fileName, status: 'pending' as const }))
          : undefined,
      };

      setMessages((prev) => [...prev, userMessage]);
      setInput('');
      // Los adjuntos con error se quedan para que el usuario los vea y los quite
      setAttachments((prev) => prev.filter((a) => a.status === 'error'));
      setSendingDocuments(sentAttachments.length > 0);
      setIsLoading(true);

      try {
        // El historial lo lee el backend desde la conversación guardada
        const response = await sendChatMessageApi(
          query,
          conversationId,
          sentAttachments.map((a) => a.documentId!),
        );

        // Estado final de cada adjunto (leído, esperando respuesta, con error...)
        if (response.attachments?.length) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === userMessage.id
                ? {
                    ...m,
                    id: response.userMessageId ? `srv-${response.userMessageId}` : m.id,
                    attachments: response.attachments,
                  }
                : m,
            ),
          );
          notifyDocumentsChanged();
        }

        applyReply(response);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          buildErrorMessage(err, sentAttachments.length ? 'DocumentRead' : 'ChatMessage', creditsRef.current.costOf('ChatMessage')),
        ]);
        // Los documentos no alcanzaron a enviarse: vuelven al cuadro de texto para reintentar
        if (sentAttachments.length) setAttachments((prev) => [...sentAttachments, ...prev]);
      } finally {
        setIsLoading(false);
        setSendingDocuments(false);
      }
    },
    [input, isLoading, conversationId, applyReply],
  );

  // ------------------------------------------------------------------ notas de voz

  const sendVoiceNote = useCallback(
    async (audio: Uint8Array, durationSeconds: number) => {
      if (isLoading) return;

      userChoseRef.current = true;
      const localId = `voice-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        {
          id: localId,
          role: 'user',
          content: '',
          createdAt: formatMessageTime(new Date()),
          voiceNote: { durationSeconds, status: 'sending' },
        },
      ]);
      setIsLoading(true);

      try {
        const response = await sendVoiceNoteApi(audio, conversationId, durationSeconds);

        // La burbuja muestra lo que se entendió del audio
        setMessages((prev) =>
          prev.map((m) =>
            m.id === localId
              ? {
                  ...m,
                  id: response.userMessageId ? `srv-${response.userMessageId}` : m.id,
                  content: response.transcript ?? '',
                  voiceNote: { durationSeconds, status: 'sent' },
                }
              : m,
          ),
        );
        applyReply(response);
      } catch (err) {
        // Se guarda el audio para reintentar sin volver a grabar
        failedVoiceNotesRef.current.set(localId, { audio, durationSeconds });
        const errorMessage = buildErrorMessage(err, 'AudioMessage', creditsRef.current.costOf('ChatMessage'));
        setMessages((prev) => [
          ...prev.map((m) =>
            m.id === localId
              ? { ...m, voiceNote: { durationSeconds, status: 'failed' as const, errorMessageId: errorMessage.id } }
              : m,
          ),
          errorMessage,
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, conversationId, applyReply],
  );

  const retryVoiceNote = useCallback(
    (messageId: string) => {
      const failed = failedVoiceNotesRef.current.get(messageId);
      if (!failed || isLoading) return;
      failedVoiceNotesRef.current.delete(messageId);

      // Se quitan la burbuja que falló y su mensaje de error; el reintento agrega las nuevas
      setMessages((prev) => {
        const errorId = prev.find((m) => m.id === messageId)?.voiceNote?.errorMessageId;
        return prev.filter((m) => m.id !== messageId && m.id !== errorId);
      });
      void sendVoiceNote(failed.audio, failed.durationSeconds);
    },
    [isLoading, sendVoiceNote],
  );

  // ------------------------------------------------------------------ borradores

  /** Un borrador cambió (confirmado, descartado o con error): se actualiza en su mensaje. */
  const updateDraft = useCallback(
    (updated: AiDraft) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.drafts?.some((d) => d.id === updated.id)
            ? { ...m, drafts: m.drafts.map((d) => (d.id === updated.id ? updated : d)) }
            : m,
        ),
      ),
    [],
  );

  /** Cambio de cuenta de un documento: el borrador se reemplaza por el nuevo en su mensaje. */
  const replaceDraft = useCallback(
    (oldId: number, replacements: AiDraft[]) =>
      setMessages((prev) =>
        prev.map((m) =>
          m.drafts?.some((d) => d.id === oldId)
            ? { ...m, drafts: m.drafts.flatMap((d) => (d.id === oldId ? replacements : [d])) }
            : m,
        ),
      ),
    [],
  );

  // ------------------------------------------------------------------ navegación

  const openPanel = useCallback(() => {
    ensureLoaded();
    router.navigate('/asistente');
  }, [ensureLoaded]);

  const openUpload = useCallback(() => {
    openPanel();
    pickFiles();
  }, [openPanel, pickFiles]);

  const openCall = useCallback(() => router.push('/llamar'), []);

  const refreshConversations = useCallback(async () => {
    try {
      setConversations(await getConversations());
    } catch {
      /* la lista se vuelve a cargar al abrir el chat */
    }
  }, []);

  // Al cortar una llamada: queda guardada como conversación (solo si la lista ya se había cargado)
  useEffect(
    () =>
      onAppEvent(VOICE_CALL_ENDED_EVENT, () => {
        if (loadStartedRef.current) refreshConversations();
      }),
    [refreshConversations],
  );

  const value: NekoChatContextValue = {
    messages,
    conversationId,
    conversations,
    loadingConversations,
    loadingHistory,
    isLoading,
    sendingDocuments,
    input,
    setInput,
    ensureLoaded,
    openConversation,
    resetChat,
    deleteConversation,
    send,
    sendVoiceNote,
    retryVoiceNote,
    updateDraft,
    replaceDraft,
    attachments,
    readyAttachments,
    uploadingAttachments,
    canAttachMore,
    addFiles,
    attachNotice,
    flashNotice,
    removeAttachment,
    pickFiles,
    openPanel,
    openUpload,
    openCall,
    refreshConversations,
  };

  return <NekoChatContext.Provider value={value}>{children}</NekoChatContext.Provider>;
}

export function useNekoChat(): NekoChatContextValue {
  const ctx = useContext(NekoChatContext);
  if (!ctx) throw new Error('useNekoChat debe usarse dentro de NekoChatProvider');
  return ctx;
}
