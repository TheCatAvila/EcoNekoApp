// Widget del escritorio de Android: un toque abre la tarjeta de nota de voz encima del escritorio
// (econeko-nota://grabar → VoiceNoteActivity), sin entrar a la app. Lo grabado queda en la bandeja.
//   1×1: Neko escuchando, asomado desde abajo, con el micrófono verde en la esquina.
//   2×2 o más: + "Nota de voz" y el micrófono grande.
// Sin Fragments (<>…</>) ni texto que crezca con la letra del sistema: ver src/widget/ui.tsx.
import { FlexWidget } from 'react-native-android-widget';
import { VOICE_NOTE_RECORD_URL } from './links';
import { Card, Icon, Mascot, mascotWidth, Txt, W } from './ui';

export const NEKO_VOICE_NOTE_WIDGET = 'NekoVoiceNote';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Micrófono verde con borde blanco (se lee encima de Neko). */
function MicBadge({ size }: { size: number }) {
  return (
    <FlexWidget
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: W.green,
        borderWidth: Math.max(2, Math.round(size * 0.07)),
        borderColor: W.white,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name="mic" color={W.white} size={Math.round(size * 0.46)} strokeWidth={2.4} />
    </FlexWidget>
  );
}

export function NekoVoiceNoteWidget({ width = 0, height = 0 }: { width?: number; height?: number }) {
  const roomy = height >= 110 && width >= 110;
  const side = Math.min(width || 72, height || 72);

  if (roomy) {
    const mascotH = Math.round(clamp(height * 0.62, 60, 150));
    const mic = Math.round(clamp(side * 0.3, 40, 60));
    return (
      <Card uri={VOICE_NOTE_RECORD_URL} label="Grabar una nota de voz para NekoAI" style={{ flexDirection: 'column' }}>
        <FlexWidget style={{ width: 'match_parent', paddingTop: 14, paddingHorizontal: 14, flexDirection: 'column' }}>
          <Txt text="Nota de voz" style={{ fontSize: 15, fontWeight: '900', color: W.ink }} />
          <Txt text="Dile tu gasto a NekoAI" style={{ marginTop: 1, fontSize: 11, fontWeight: '500', color: W.muted }} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, width: 'match_parent', flexDirection: 'row', alignItems: 'flex-end' }}>
          <FlexWidget style={{ paddingLeft: 6 }}>
            <Mascot name="listen" height={Math.min(mascotH, Math.round((width - mic - 24) / 1.16))} />
          </FlexWidget>
          <FlexWidget style={{ flex: 1 }} />
          <FlexWidget style={{ marginRight: 12, marginBottom: 12 }}>
            <MicBadge size={mic} />
          </FlexWidget>
        </FlexWidget>
      </Card>
    );
  }

  // 1×1: Neko centrado abajo y el micrófono arriba a la derecha
  const mascotH = Math.round(Math.min(side * 0.8, (width || side) * 0.9 / 1.16));
  const badge = Math.round(clamp(side * 0.36, 24, 40));
  return (
    <Card uri={VOICE_NOTE_RECORD_URL} label="Grabar una nota de voz para NekoAI" overlap>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }}>
        <FlexWidget style={{ marginRight: Math.round(mascotWidth('listen', mascotH) * 0.12) }}>
          <Mascot name="listen" height={mascotH} />
        </FlexWidget>
      </FlexWidget>
      <FlexWidget style={{ width: 'match_parent', height: 'match_parent', flexDirection: 'column', alignItems: 'flex-end', padding: Math.round(side * 0.07) }}>
        <MicBadge size={badge} />
      </FlexWidget>
    </Card>
  );
}
