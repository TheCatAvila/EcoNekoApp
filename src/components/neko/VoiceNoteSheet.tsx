// src/components/neko/VoiceNoteSheet.tsx
/*
 * Nota de voz desde el Neko flotante ("Mandar un audio"): la misma tarjeta del widget "Nota de voz"
 * (src/widget/voiceNote/VoiceNoteWindow.tsx), pero dentro de la app.
 *
 *   Al abrirse empieza a grabar · enviar cierra la hoja y el audio sigue enviándose por detrás (sendWidgetVoiceNote):
 *   los borradores quedan en la bandeja y NekoAI avisa con una notificación · descartar, tocar fuera o "Atrás"
 *   la cierran sin enviar nada. Mientras graba, Neko pone la patita en la oreja; mientras se envía, piensa.
 */
import { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceNoteRecorder } from '../../hooks/useVoiceNoteRecorder';
import { ensureNotificationPermission } from '../../lib/notifications';
import { sendWidgetVoiceNote } from '../../widget/voiceNote/sendWidgetVoiceNote';
import { useNekoMascot } from '../../context/NekoMascotContext';
import VoiceRecordingBar from './VoiceRecordingBar';
import NekoAvatar from './NekoAvatar';
import { DarkButton, GhostButton } from '../ui/buttons';

export default function VoiceNoteSheet() {
  const { voiceNoteOpen, closeVoiceNote } = useNekoMascot();
  return (
    <Modal
      visible={voiceNoteOpen}
      transparent
      animationType="fade"
      onRequestClose={closeVoiceNote}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {voiceNoteOpen && <VoiceNoteCard onClose={closeVoiceNote} />}
    </Modal>
  );
}

function VoiceNoteCard({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { reportActivity } = useNekoMascot();

  const recorder = useVoiceNoteRecorder({
    onComplete: (wav, durationSeconds) => {
      onClose();
      reportActivity('nota-de-voz-envio', 'thinking');
      void (async () => {
        // La primera vez pide el permiso de notificaciones (para avisar cuando NekoAI termine)
        await ensureNotificationPermission();
        await sendWidgetVoiceNote(wav, durationSeconds);
        reportActivity('nota-de-voz-envio', null);
      })();
    },
  });

  // Neko escucha mientras grabas
  const recording = recorder.state === 'recording' || recorder.state === 'starting';
  useEffect(() => {
    reportActivity('nota-de-voz', recording ? 'listening' : null);
    return () => reportActivity('nota-de-voz', null);
  }, [recording, reportActivity]);

  // Graba al tiro, como el widget
  const startRef = useRef(recorder.start);
  startRef.current = recorder.start;
  useEffect(() => {
    void startRef.current();
  }, []);

  const discard = useCallback(() => {
    recorder.cancel();
    onClose();
  }, [recorder, onClose]);

  return (
    <View className="flex-1 justify-end bg-neutral-900/40" style={{ paddingBottom: insets.bottom + 12 }}>
      {/* Tocar fuera descarta y cierra */}
      <Pressable className="absolute inset-0" onPress={discard} accessibilityLabel="Descartar y cerrar" />

      <View className="mx-3 rounded-3xl bg-white p-4 shadow-2xl" style={{ elevation: 12 }} accessibilityViewIsModal>
        <View className="mb-3 flex-row items-center gap-3">
          <NekoAvatar />
          <View className="flex-1">
            <Text className="text-[15px] font-bold text-neutral-900">Nota de voz para NekoAI</Text>
            <Text className="text-xs text-neutral-500">
              Dile qué gastaste o recibiste. Queda en tu bandeja para confirmar.
            </Text>
          </View>
        </View>

        {recorder.isActive ? (
          <>
            <View className="rounded-[26px] border border-neutral-200 bg-white">
              <VoiceRecordingBar recorder={{ ...recorder, cancel: discard }} />
            </View>
            <Text className="mt-2 text-center text-[11px] text-neutral-400">
              Ej: “Gasté 3 lucas en pan con la Cuenta RUT”. Si falta algo, el borrador te lo pide.
            </Text>
          </>
        ) : recorder.error ? (
          // El micrófono no se pudo usar o el audio quedó muy corto
          <View>
            <Text accessibilityRole="alert" className="text-sm leading-5 text-amber-700">
              {recorder.error}
            </Text>
            <DarkButton onPress={() => void recorder.start()} className="mt-4 w-full">
              Grabar de nuevo
            </DarkButton>
            <GhostButton onPress={onClose} className="mt-2 w-full">
              Cerrar
            </GhostButton>
          </View>
        ) : (
          <View className="h-[60px]" />
        )}
      </View>
    </View>
  );
}
