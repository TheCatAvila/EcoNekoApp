// src/widget/voiceNote/VoiceNoteWindow.tsx
/*
 * Tarjeta del widget "Nota de voz" (componente "NekoVoiceNote", registrado en index.js).
 * Se dibuja en VoiceNoteActivity, una pantalla transparente encima del escritorio: no abre la app completa.
 *
 *   Al abrirse empieza a grabar · enviar cierra la tarjeta y NekoAI avisa con una notificación al terminar ·
 *   descartar, tocar fuera o "Atrás" la cierran sin enviar nada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';
import { getValidAccessToken } from '../../lib/apiClient';
import { ensureNotificationPermission } from '../../lib/notifications';
import { useVoiceNoteRecorder } from '../../hooks/useVoiceNoteRecorder';
import VoiceRecordingBar from '../../components/neko/VoiceRecordingBar';
import NekoAvatar from '../../components/neko/NekoAvatar';
import { DarkButton, GhostButton } from '../../components/ui/buttons';
import { colors } from '../../components/ui/theme';
import { sendWidgetVoiceNote } from './sendWidgetVoiceNote';

type Phase = 'checking' | 'needs-login' | 'ready' | 'sent';

function VoiceNoteCard() {
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>('checking');
  const closingRef = useRef(false);

  /** Cierra la tarjeta (termina VoiceNoteActivity); lo que se esté enviando sigue por detrás. */
  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    BackHandler.exitApp();
  }, []);

  const recorder = useVoiceNoteRecorder({
    onComplete: (wav, durationSeconds) => {
      setPhase('sent');
      void (async () => {
        // La primera vez pide el permiso de notificaciones (para avisar cuando NekoAI termine)
        await ensureNotificationPermission();
        void sendWidgetVoiceNote(wav, durationSeconds);
        close();
      })();
    },
  });
  const startRef = useRef(recorder.start);
  startRef.current = recorder.start;

  // Sin sesión no se puede enviar: se ofrece abrir la app. Con sesión, se graba al tiro.
  useEffect(() => {
    let alive = true;
    getValidAccessToken()
      .then((token) => {
        if (!alive) return;
        if (!token) {
          setPhase('needs-login');
          return;
        }
        setPhase('ready');
        void startRef.current();
      })
      .catch(() => alive && setPhase('needs-login'));
    return () => {
      alive = false;
    };
  }, []);

  const discard = useCallback(() => {
    recorder.cancel();
    close();
  }, [recorder, close]);

  const openApp = () => {
    Linking.openURL('econeko://login').catch(() => undefined);
    close();
  };

  return (
    <View className="flex-1 justify-end bg-neutral-900/40" style={{ paddingBottom: insets.bottom + 12 }}>
      {/* Tocar fuera descarta y cierra */}
      <Pressable className="absolute inset-0" onPress={discard} accessibilityLabel="Descartar y cerrar" />

      <View className="mx-3 rounded-3xl bg-white p-4 shadow-2xl" style={{ elevation: 12 }}>
        <View className="mb-3 flex-row items-center gap-3">
          <NekoAvatar />
          <View className="flex-1">
            <Text className="text-[15px] font-bold text-neutral-900">Nota de voz para NekoAI</Text>
            <Text className="text-xs text-neutral-500">Dile qué gastaste o recibiste. Queda en tu bandeja para confirmar.</Text>
          </View>
        </View>

        {phase === 'checking' && (
          <View className="h-[60px] items-center justify-center">
            <ActivityIndicator color={colors.neutral400} />
          </View>
        )}

        {phase === 'needs-login' && (
          <View>
            <Text className="text-sm leading-5 text-neutral-700">
              Inicia sesión en EcoNeko para enviar notas de voz desde el widget.
            </Text>
            <DarkButton onPress={openApp} className="mt-4 w-full">
              Abrir EcoNeko
            </DarkButton>
            <GhostButton onPress={close} className="mt-2 w-full">
              Cerrar
            </GhostButton>
          </View>
        )}

        {phase === 'ready' &&
          (recorder.isActive ? (
            <>
              <View className="rounded-[26px] border border-neutral-200 bg-white">
                <VoiceRecordingBar recorder={{ ...recorder, cancel: discard }} />
              </View>
              <Text className="mt-2 text-center text-[11px] text-neutral-400">
                Ej: “Gasté 3 lucas en pan con la Cuenta RUT”. Si falta algo, el borrador te lo pide.
              </Text>
            </>
          ) : (
            // El micrófono no se pudo usar o el audio quedó muy corto
            <View>
              <Text accessibilityRole="alert" className="text-sm leading-5 text-amber-700">
                {recorder.error ?? 'No se pudo grabar. Inténtalo de nuevo.'}
              </Text>
              <DarkButton onPress={() => void recorder.start()} className="mt-4 w-full">
                Grabar de nuevo
              </DarkButton>
              <GhostButton onPress={close} className="mt-2 w-full">
                Cerrar
              </GhostButton>
            </View>
          ))}

        {phase === 'sent' && (
          <View className="h-[60px] flex-row items-center justify-center gap-2">
            <View className="h-6 w-6 items-center justify-center rounded-full bg-green-600">
              <Check size={14} strokeWidth={3} color={colors.white} />
            </View>
            <Text className="text-sm font-semibold text-neutral-700">Enviada. NekoAI te avisa cuando la anote.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function VoiceNoteWindow() {
  return (
    <SafeAreaProvider>
      <VoiceNoteCard />
    </SafeAreaProvider>
  );
}
