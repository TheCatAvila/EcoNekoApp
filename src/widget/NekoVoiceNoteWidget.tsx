// Widget del escritorio de Android: un toque abre la tarjeta de nota de voz encima del escritorio
// (econeko-nota://grabar → VoiceNoteActivity), sin entrar a la app. Lo grabado queda en la bandeja.
// Los widgets los dibuja Android, no React Native: solo se usan los componentes de la librería.
import { FlexWidget, SvgWidget, TextWidget } from 'react-native-android-widget';
import { VOICE_NOTE_RECORD_URL } from './links';

export const NEKO_VOICE_NOTE_WIDGET = 'NekoVoiceNote';

/** Ícono de micrófono (mismo trazo que lucide "mic"), en blanco. */
const MIC_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/></svg>`;

/** Con espacio (2×2 o más) muestra también el texto; en 1×1, solo el botón. */
export function NekoVoiceNoteWidget({ width = 0, height = 0 }: { width?: number; height?: number }) {
  const roomy = height >= 110 && width >= 100;
  const circle = roomy ? 64 : 48;

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: VOICE_NOTE_RECORD_URL }}
      accessibilityLabel="Grabar una nota de voz para NekoAI"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#171717',
        borderRadius: 24,
        padding: roomy ? 12 : 6,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <FlexWidget
        style={{
          width: circle,
          height: circle,
          borderRadius: circle / 2,
          backgroundColor: '#22c55e',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <SvgWidget svg={MIC_SVG} style={{ width: circle * 0.45, height: circle * 0.45 }} />
      </FlexWidget>
      {roomy && (
        <>
          <TextWidget text="Nota de voz" style={{ marginTop: 10, fontSize: 14, fontWeight: '700', color: '#ffffff' }} />
          <TextWidget text="Dile tu gasto a NekoAI" style={{ marginTop: 2, fontSize: 11, color: '#a3a3a3' }} />
        </>
      )}
    </FlexWidget>
  );
}
