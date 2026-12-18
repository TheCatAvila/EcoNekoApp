import { useEffect } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import {
  AlertCircle,
  ArrowUp,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Phone,
  X,
} from 'lucide-react-native';
import { useNekoChat, type PendingAttachment } from '../../context/NekoChatContext';
import { useCredits } from '../../context/CreditsContext';
import { blockedText } from '../../lib/credits/creditState';
import { useVoiceNoteRecorder } from '../../hooks/useVoiceNoteRecorder';
import { formatFileSize } from '../../services/documentsService';
import { VOICE_NOTE_MAX_SECONDS } from '../../lib/voice/voiceNote';
import { colors } from '../ui/theme';
import VoiceRecordingBar from './VoiceRecordingBar';

function FileIcon({ name, color }: { name: string; color: string }) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)) return <ImageIcon size={16} color={color} />;
  if (['csv', 'xlsx'].includes(ext)) return <FileSpreadsheet size={16} color={color} />;
  return <FileText size={16} color={color} />;
}

function AttachmentChip({
  attachment,
  disabled,
  onRemove,
}: {
  attachment: PendingAttachment;
  disabled: boolean;
  onRemove: () => void;
}) {
  const isError = attachment.status === 'error';
  return (
    <View
      className={`max-w-[240px] flex-row items-center gap-2.5 rounded-xl border py-1.5 pl-2 pr-1.5 ${
        isError ? 'border-red-200 bg-red-50' : 'border-neutral-200 bg-white'
      }`}
    >
      <View className={`h-8 w-8 items-center justify-center rounded-lg ${isError ? 'bg-red-100' : 'bg-amber-100'}`}>
        {attachment.status === 'uploading' ? (
          <ActivityIndicator size="small" color={colors.amber700} />
        ) : isError ? (
          <AlertCircle size={16} color={colors.red600} />
        ) : (
          <FileIcon name={attachment.fileName} color={colors.amber700} />
        )}
      </View>
      <View className="shrink">
        <Text numberOfLines={1} className={`text-xs font-semibold ${isError ? 'text-red-700' : 'text-neutral-800'}`}>
          {attachment.fileName}
        </Text>
        <Text numberOfLines={1} className={`text-[10px] ${isError ? 'text-red-500' : 'text-neutral-400'}`}>
          {isError
            ? attachment.error
            : attachment.status === 'uploading'
              ? 'Subiendo…'
              : attachment.sizeBytes
                ? formatFileSize(attachment.sizeBytes)
                : 'Listo'}
        </Text>
      </View>
      <Pressable
        onPress={onRemove}
        disabled={disabled}
        hitSlop={6}
        accessibilityLabel={`Quitar ${attachment.fileName}`}
        className={`rounded-md p-1 ${disabled ? 'opacity-40' : ''}`}
      >
        <X size={14} color={colors.neutral400} />
      </Pressable>
    </View>
  );
}

/** Cuadro de texto del chat: adjuntos, texto que crece solo, llamar, enviar y notas de voz. */
export default function NekoComposer() {
  const {
    input,
    setInput,
    send,
    isLoading,
    loadingHistory,
    attachments,
    readyAttachments,
    uploadingAttachments,
    canAttachMore,
    attachNotice,
    removeAttachment,
    pickFiles,
    openCall,
    sendVoiceNote,
    flashNotice,
  } = useNekoChat();
  // Sin créditos para un mensaje: el cuadro queda deshabilitado (CreditsNotice explica arriba qué pasó)
  const { level, canAfford, blockedTextFor, resetTime } = useCredits();
  const blocked = level === 'blocked';

  const recorder = useVoiceNoteRecorder({
    onComplete: (wav, durationSeconds) => void sendVoiceNote(wav, durationSeconds),
  });
  const { isActive: recording, error: recorderError, clearError: clearRecorderError } = recorder;
  // Como WhatsApp: con el cuadro vacío, el botón de enviar es un micrófono
  const showMic = !input.trim() && attachments.length === 0 && !isLoading;

  // El aviso del micrófono se va solo
  useEffect(() => {
    if (!recorderError) return;
    const id = setTimeout(clearRecorderError, 6000);
    return () => clearTimeout(id);
  }, [recorderError, clearRecorderError]);

  const canSend = (!!input.trim() || readyAttachments.length > 0) && !isLoading && !uploadingAttachments && !blocked;
  const attachDisabled = isLoading || loadingHistory || !canAttachMore || blocked;
  const callDisabled = loadingHistory || blocked;
  const micDisabled = loadingHistory || blocked;

  // Nota de voz: si no alcanza solo para esto, se avisa y el resto del chat sigue igual
  const startVoiceNote = () => {
    if (!canAfford('AudioMessage')) flashNotice(blockedTextFor('AudioMessage'));
    else void recorder.start();
  };

  return (
    <View>
      <View className="rounded-[26px] border border-neutral-200 bg-white shadow-sm" style={{ elevation: 2 }}>
        {attachments.length > 0 && (
          <View className="flex-row flex-wrap gap-2 px-3 pt-3">
            {attachments.map((a) => (
              <AttachmentChip key={a.localId} attachment={a} disabled={isLoading} onRemove={() => removeAttachment(a)} />
            ))}
          </View>
        )}

        {recording ? (
          <VoiceRecordingBar recorder={recorder} />
        ) : (
          <>
            <TextInput
              value={input}
              onChangeText={setInput}
              multiline
              editable={!loadingHistory && !blocked}
              placeholder={
                blocked
                  ? blockedText(resetTime)
                  : attachments.length > 0
                  ? 'Agrega un comentario (opcional), ej: "la pagué con débito"'
                  : 'Pregúntale a NekoAI, anota un gasto o adjunta un documento…'
              }
              placeholderTextColor={colors.neutral400}
              accessibilityLabel="Mensaje para NekoAI"
              className="max-h-36 px-4 pb-1 pt-3.5 text-[15px] text-neutral-900"
            />

            <View className="flex-row items-center justify-between gap-2 px-2.5 pb-2.5 pt-1">
              <Pressable
                onPress={pickFiles}
                disabled={attachDisabled}
                accessibilityLabel="Adjuntar documento"
                className={`h-9 flex-row items-center gap-1.5 rounded-full px-2.5 active:bg-neutral-100 ${attachDisabled ? 'opacity-40' : ''}`}
              >
                <Paperclip size={16} color={colors.neutral500} />
                <Text className="text-xs font-semibold text-neutral-500">Adjuntar</Text>
              </Pressable>

              <View className="flex-row items-center gap-1.5">
                <Pressable
                  onPress={openCall}
                  disabled={callDisabled}
                  accessibilityLabel="Llamar a NekoAI"
                  className={`h-9 flex-row items-center gap-1.5 rounded-full px-2.5 active:bg-green-50 ${callDisabled ? 'opacity-40' : ''}`}
                >
                  <Phone size={16} color={colors.green700} />
                  <Text className="text-xs font-semibold text-green-700">Llamar</Text>
                </Pressable>
                {showMic ? (
                  <Pressable
                    onPress={startVoiceNote}
                    disabled={micDisabled}
                    accessibilityLabel="Grabar nota de voz"
                    accessibilityHint={`Dile a NekoAI lo que quieres anotar (máx. ${VOICE_NOTE_MAX_SECONDS} s)`}
                    className={`h-9 w-9 items-center justify-center rounded-full active:scale-95 active:bg-green-700 ${micDisabled ? 'bg-neutral-200' : 'bg-neutral-900'}`}
                  >
                    <Mic size={16} color={micDisabled ? colors.neutral400 : colors.white} />
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => send()}
                    disabled={!canSend}
                    accessibilityLabel="Enviar"
                    className={`h-9 w-9 items-center justify-center rounded-full active:scale-95 ${canSend ? 'bg-neutral-900' : 'bg-neutral-200'}`}
                  >
                    {isLoading ? (
                      <ActivityIndicator size="small" color={colors.neutral400} />
                    ) : (
                      <ArrowUp size={16} strokeWidth={2.5} color={canSend ? colors.white : colors.neutral400} />
                    )}
                  </Pressable>
                )}
              </View>
            </View>
          </>
        )}
      </View>

      {recorderError ? (
        <Text accessibilityRole="alert" className="mt-2 text-center text-[11px] text-amber-700">
          {recorderError}
        </Text>
      ) : recording ? (
        <Text className="mt-2 text-center text-[11px] text-neutral-400">
          Ej: “Gasté 3 lucas en pan con la Cuenta RUT”. Si falta algo, el borrador te lo pide.
        </Text>
      ) : (
        <Text className={`mt-2 text-center text-[11px] ${attachNotice ? 'text-amber-700' : 'text-neutral-400'}`}>
          {attachNotice ?? 'NekoAI puede equivocarse. Nada se registra hasta que lo confirmes.'}
        </Text>
      )}
    </View>
  );
}
