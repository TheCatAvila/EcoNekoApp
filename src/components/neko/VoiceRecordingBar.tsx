// src/components/neko/VoiceRecordingBar.tsx
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ArrowUp, Trash2 } from 'lucide-react-native';
import type { useVoiceNoteRecorder } from '../../hooks/useVoiceNoteRecorder';
import { VOICE_NOTE_MAX_SECONDS, formatVoiceDuration } from '../../lib/voice/voiceNote';
import { colors } from '../ui/theme';

type Recorder = ReturnType<typeof useVoiceNoteRecorder>;

/**
 * Barra mientras se graba una nota de voz (estilo WhatsApp): descartar · tiempo y nivel · enviar.
 * La usan el cuadro de texto del chat y la tarjeta del widget "Nota de voz".
 */
export default function VoiceRecordingBar({ recorder }: { recorder: Recorder }) {
  const { state, elapsed, remaining, levels, stop, cancel } = recorder;
  const recording = state === 'recording';
  const ending = recording && remaining <= 5;
  // En el teléfono caben menos barras que en la web
  const bars = levels.slice(-20);

  return (
    <View className="flex-row items-center gap-2 p-2.5">
      <Pressable
        onPress={cancel}
        disabled={state === 'processing'}
        hitSlop={4}
        accessibilityLabel="Descartar nota de voz"
        className={`h-9 w-9 items-center justify-center rounded-full active:bg-red-50 ${state === 'processing' ? 'opacity-40' : ''}`}
      >
        <Trash2 size={16} color={colors.neutral500} />
      </Pressable>

      <View
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        className="h-10 min-w-0 flex-1 flex-row items-center gap-2.5 rounded-full border border-neutral-100 bg-neutral-50 px-3.5"
      >
        {state === 'starting' || state === 'processing' ? (
          <>
            <ActivityIndicator size="small" color={colors.neutral400} />
            <Text numberOfLines={1} className="shrink text-sm text-neutral-500">
              {state === 'starting' ? 'Activando micrófono…' : 'Preparando audio…'}
            </Text>
          </>
        ) : (
          <>
            <View className="h-2.5 w-2.5 rounded-full bg-red-500" />
            <Text className={`text-sm font-semibold ${ending ? 'text-red-600' : 'text-neutral-800'}`} style={{ fontVariant: ['tabular-nums'] }}>
              {formatVoiceDuration(elapsed)}
            </Text>
            <View className="h-6 min-w-0 flex-1 flex-row items-center justify-end gap-[2px] overflow-hidden">
              {bars.map((level, i) => (
                <View
                  key={i}
                  className="w-[3px] rounded-full bg-neutral-400"
                  style={{ height: `${Math.max(14, Math.round(level * 100))}%` }}
                />
              ))}
            </View>
            <Text
              className={`text-[11px] ${ending ? 'font-semibold text-red-600' : 'text-neutral-400'}`}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {ending ? `quedan ${Math.ceil(remaining)} s` : `máx ${formatVoiceDuration(VOICE_NOTE_MAX_SECONDS)}`}
            </Text>
          </>
        )}
      </View>

      <Pressable
        onPress={stop}
        disabled={!recording}
        accessibilityLabel="Enviar nota de voz"
        className={`h-10 w-10 items-center justify-center rounded-full active:scale-95 ${recording ? 'bg-green-600 active:bg-green-700' : 'bg-neutral-200'}`}
      >
        {state === 'processing' ? (
          <ActivityIndicator size="small" color={colors.white} />
        ) : (
          <ArrowUp size={16} strokeWidth={2.5} color={recording ? colors.white : colors.neutral400} />
        )}
      </Pressable>
    </View>
  );
}
