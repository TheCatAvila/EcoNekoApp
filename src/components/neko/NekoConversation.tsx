import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { AlertCircle, Check, Clock, Copy, FileText, Mic, RotateCcw } from 'lucide-react-native';
import { useNekoChat } from '../../context/NekoChatContext';
import type { ChatMessage } from '../../services/chatService';
import type { MessageAttachment } from '../../services/documentsService';
import { formatVoiceDuration } from '../../lib/voice/voiceNote';
import DraftCard from '../ai/DraftCard';
import ConfirmAllDrafts from '../ai/ConfirmAllDrafts';
import AiUiCards from '../ai/AiUiCards';
import FormattedMessage from './FormattedMessage';
import NekoAvatar from './NekoAvatar';
import { colors } from '../ui/theme';

const ATTACHMENT_STATUS: Record<string, { label: string; box: string; text: string } | undefined> = {
  failed: { label: 'No se pudo leer', box: 'border-red-200 bg-red-50', text: 'text-red-700' },
  needs_input: { label: 'Espera tu respuesta', box: 'border-amber-200 bg-amber-50', text: 'text-amber-800' },
  completed: { label: 'Leído', box: 'border-neutral-200 bg-white', text: 'text-neutral-700' },
};

function SentAttachment({ attachment }: { attachment: MessageAttachment }) {
  const status = ATTACHMENT_STATUS[attachment.status] ?? {
    label: 'Adjunto',
    box: 'border-neutral-200 bg-white',
    text: 'text-neutral-700',
  };
  return (
    <View className={`max-w-[240px] flex-row items-center gap-2 rounded-xl border py-1.5 pl-2 pr-3 ${status.box}`}>
      {attachment.status === 'failed' ? (
        <AlertCircle size={16} color={colors.red700} />
      ) : attachment.status === 'needs_input' ? (
        <Clock size={16} color={colors.amber800} />
      ) : (
        <FileText size={16} color={colors.amber600} />
      )}
      <View className="shrink">
        <Text numberOfLines={1} className={`text-xs font-semibold ${status.text}`}>
          {attachment.fileName}
        </Text>
        <Text className={`text-[10px] opacity-70 ${status.text}`}>{status.label}</Text>
      </View>
    </View>
  );
}

/** Nota de voz enviada: no se guarda el audio, solo lo que NekoAI entendió de ella. */
function VoiceNoteBubble({ msg }: { msg: ChatMessage }) {
  const { retryVoiceNote, isLoading } = useNekoChat();
  const note = msg.voiceNote!;

  return (
    <View className="max-w-[85%] rounded-3xl bg-neutral-100 px-4 py-2.5">
      <View className="flex-row items-center gap-2">
        <View className="h-5 w-5 items-center justify-center rounded-full bg-green-600">
          <Mic size={12} color={colors.white} />
        </View>
        <Text className="text-xs font-semibold text-neutral-500">
          Nota de voz{note.durationSeconds ? ` · ${formatVoiceDuration(note.durationSeconds)}` : ''}
        </Text>
      </View>

      {note.status === 'sending' && (
        <View className="mt-1 flex-row items-center gap-1.5">
          <ActivityIndicator size="small" color={colors.neutral400} />
          <Text className="text-[15px] leading-6 text-neutral-400">Escuchando tu audio…</Text>
        </View>
      )}

      {!!msg.content && (
        <Text selectable className="mt-1 text-[15px] leading-6 text-neutral-900">
          {msg.content}
        </Text>
      )}

      {note.status === 'failed' && (
        <View className="mt-1 flex-row items-center gap-2">
          <Text className="text-xs text-red-600">No se pudo enviar.</Text>
          <Pressable
            onPress={() => retryVoiceNote(msg.id)}
            disabled={isLoading}
            hitSlop={6}
            accessibilityLabel="Reintentar nota de voz"
            className={`flex-row items-center gap-1 ${isLoading ? 'opacity-50' : ''}`}
          >
            <RotateCcw size={12} color={colors.red600} />
            <Text className="text-xs font-semibold text-red-600 underline">Reintentar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function UserMessage({ msg }: { msg: ChatMessage }) {
  if (msg.voiceNote) {
    return (
      <View className="items-end gap-1.5">
        <VoiceNoteBubble msg={msg} />
        <Text className="px-2 text-[11px] text-neutral-400">{msg.createdAt}</Text>
      </View>
    );
  }

  return (
    <View className="items-end gap-1.5">
      {msg.attachments && msg.attachments.length > 0 && (
        <View className="max-w-[90%] flex-row flex-wrap justify-end gap-1.5">
          {msg.attachments.map((a) => (
            <SentAttachment key={a.documentId} attachment={a} />
          ))}
        </View>
      )}
      <View className="max-w-[85%] rounded-3xl bg-neutral-100 px-4 py-2.5">
        <Text selectable className="text-[15px] leading-6 text-neutral-900">
          {msg.content}
        </Text>
      </View>
      <Text className="px-2 text-[11px] text-neutral-400">{msg.createdAt}</Text>
    </View>
  );
}

function AssistantMessage({ msg, isLast }: { msg: ChatMessage; isLast: boolean }) {
  const { updateDraft, replaceDraft, send, isLoading } = useNekoChat();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    Clipboard.setStringAsync(msg.content).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <View className="flex-row items-start gap-3">
      <NekoAvatar />
      <View className="flex-1 gap-3 pt-0.5">
        <FormattedMessage content={msg.content} />

        {msg.cards && msg.cards.length > 0 && <AiUiCards cards={msg.cards} />}

        {msg.drafts && msg.drafts.length > 0 && (
          <View className="gap-2">
            <ConfirmAllDrafts drafts={msg.drafts} onUpdated={updateDraft} />
            {msg.drafts.map((draft) => (
              <DraftCard key={draft.id} draft={draft} onChange={updateDraft} onReplace={replaceDraft} />
            ))}
          </View>
        )}

        <View className="flex-row items-center gap-3">
          <Pressable onPress={handleCopy} hitSlop={8} className="flex-row items-center gap-1">
            {copied ? <Check size={14} color={colors.green600} /> : <Copy size={14} color={colors.neutral400} />}
            <Text className={`text-[11px] ${copied ? 'font-medium text-green-600' : 'text-neutral-400'}`}>
              {copied ? 'Copiado' : 'Copiar'}
            </Text>
          </Pressable>
          <Text className="text-[11px] text-neutral-400">{msg.createdAt}</Text>
        </View>

        {/* Sugerencias de seguimiento: solo en la última respuesta */}
        {isLast && msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
          <View className="flex-row flex-wrap gap-2">
            {msg.suggestedFollowUps.map((followUp) => (
              <Pressable
                key={followUp}
                disabled={isLoading}
                onPress={() => send(followUp)}
                className={`rounded-full border border-neutral-200 px-3 py-1.5 active:border-neutral-400 active:bg-neutral-50 ${
                  isLoading ? 'opacity-50' : ''
                }`}
              >
                <Text className="text-xs font-medium text-neutral-700">{followUp}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

/** Puntitos de "pensando" que se encienden de a uno. */
function ThinkingDots() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % 3), 350);
    return () => clearInterval(id);
  }, []);
  return (
    <View className="flex-row gap-1">
      {[0, 1, 2].map((i) => (
        <View key={i} className={`h-1.5 w-1.5 rounded-full ${i === step ? 'bg-neutral-600' : 'bg-neutral-300'}`} />
      ))}
    </View>
  );
}

/** Zona de mensajes con scroll propio; el cuadro de texto queda fijo abajo. */
export default function NekoConversation({ empty }: { empty: ReactNode }) {
  const { messages, isLoading, sendingDocuments, loadingHistory, conversationId } = useNekoChat();
  const scrollRef = useRef<ScrollView>(null);
  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;
  const hasMessages = messages.length > 0;
  // Al abrir una conversación se baja sin animación; con mensajes nuevos, suave
  const jumpRef = useRef(true);

  useEffect(() => {
    jumpRef.current = true;
  }, [conversationId, loadingHistory]);

  if (loadingHistory) {
    return (
      <View className="flex-1 items-center justify-center gap-3">
        <ActivityIndicator color={colors.neutral400} />
        <Text className="text-xs font-medium text-neutral-400">Cargando conversación…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      className="flex-1"
      contentContainerClassName={hasMessages ? 'gap-7 px-4 py-6' : 'flex-grow px-4'}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => {
        if (!hasMessages) return;
        scrollRef.current?.scrollToEnd({ animated: !jumpRef.current });
        jumpRef.current = false;
      }}
    >
      {!hasMessages ? (
        empty
      ) : (
        <>
          {messages.map((msg) =>
            msg.role === 'user' ? (
              <UserMessage key={msg.id} msg={msg} />
            ) : (
              <AssistantMessage key={msg.id} msg={msg} isLast={msg.id === lastAssistantId} />
            ),
          )}

          {isLoading && (
            <View className="flex-row items-start gap-3">
              <NekoAvatar />
              <View className="flex-1 flex-row items-center gap-2 pt-2">
                <ThinkingDots />
                <Text className="flex-1 text-sm text-neutral-500">
                  {sendingDocuments
                    ? 'Leyendo tus documentos… puede tardar hasta un par de minutos'
                    : 'Revisando tus cuentas y movimientos…'}
                </Text>
              </View>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}
