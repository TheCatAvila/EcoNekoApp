// Widget "NekoAI": los dos atajos de voz juntos, con Neko escuchando.
//   Nota de voz → tarjeta encima del escritorio (econeko-nota://grabar) · Llamar → llamada con NekoAI.
//   1 fila: Neko asomándose + texto + dos botones redondos · 2 filas: Neko más grande y dos botones con nombre.
// Sin Fragments (<>…</>) ni texto que crezca con la letra del sistema: ver src/widget/ui.tsx.
import { FlexWidget } from 'react-native-android-widget';
import { VOICE_NOTE_RECORD_URL } from './links';
import { Card, Mascot, mascotWidth, NekoAvatar, PillButton, RoundButton, Txt, W } from './ui';

export const NEKO_ASSISTANT_WIDGET = 'NekoAssistant';

const CALL_URL = 'econeko://llamar';
const CHAT_URL = 'econeko://asistente';

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function Title({ big, subtitle = '¿Qué anotamos hoy?' }: { big?: boolean; subtitle?: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt text="Neko" style={{ fontSize: big ? 17 : 15, fontWeight: '900', color: W.ink }} />
        <Txt text="AI" style={{ fontSize: big ? 17 : 15, fontWeight: '900', color: W.orange }} />
      </FlexWidget>
      <Txt text={subtitle} style={{ marginTop: 1, fontSize: big ? 12 : 11, fontWeight: '500', color: W.muted }} />
    </FlexWidget>
  );
}

export function NekoAssistantWidget({ width = 0, height = 0 }: { width?: number; height?: number }) {
  // ── 2 filas o más: Neko grande a la izquierda, botones con nombre ──
  if (height >= 110) {
    // Neko a la izquierda, lo más grande que deje al menos 120 dp para el texto y los botones
    const mascotH = Math.round(Math.min(height - 18, 170, (width - 128) / 1.16));
    const mascotW = mascotWidth('listen', mascotH);
    const showMascot = mascotH >= 70;
    const restW = width - (showMascot ? mascotW + 8 : 0) - 28;
    const stacked = restW < 200;
    const noteText = (stacked ? restW : (restW - 8) / 2) >= 125 ? 'Nota de voz' : 'Nota';
    return (
      <Card uri={CHAT_URL} style={{ flexDirection: 'row' }}>
        {showMascot ? (
          <FlexWidget style={{ height: 'match_parent', paddingLeft: 8, flexDirection: 'column', justifyContent: 'flex-end' }}>
            <Mascot name="listen" height={mascotH} />
          </FlexWidget>
        ) : null}
        <FlexWidget style={{ flex: 1, height: 'match_parent', padding: 14, paddingLeft: showMascot ? 6 : 14, flexDirection: 'column' }}>
          <Title big subtitle={stacked ? 'Dime tu gasto' : '¿Qué anotamos hoy?'} />
          <FlexWidget style={{ flex: 1 }} />
          {stacked ? (
            <FlexWidget style={{ flexDirection: 'column', width: 'match_parent', flexGap: 6 }}>
              <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
                <PillButton uri={VOICE_NOTE_RECORD_URL} icon="mic" text={noteText} label="Grabar una nota de voz" color={W.green} grow height={34} />
              </FlexWidget>
              <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
                <PillButton uri={CALL_URL} icon="phone" text="Llamar" label="Llamar a NekoAI" color={W.slate} grow height={34} />
              </FlexWidget>
            </FlexWidget>
          ) : (
            <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flexGap: 8 }}>
              <PillButton uri={VOICE_NOTE_RECORD_URL} icon="mic" text={noteText} label="Grabar una nota de voz" color={W.green} grow height={38} />
              <PillButton uri={CALL_URL} icon="phone" text="Llamar" label="Llamar a NekoAI" color={W.slate} grow height={38} />
            </FlexWidget>
          )}
        </FlexWidget>
      </Card>
    );
  }

  // ── 1 fila ──
  const button = Math.round(clamp(height * 0.56, 34, 46));
  const buttonsW = button * 2 + 8 + 14;
  const mascotH = Math.round(height - 6);
  const mascotW = mascotWidth('listen', mascotH);
  const avatar = Math.round(clamp(height * 0.55, 30, 42));
  // Neko asomándose + texto si cabe; si no, el avatar redondo + texto; si tampoco, Neko solo o solo los botones
  let showMascot = width - buttonsW - mascotW - 10 >= 84;
  const showTitle = showMascot || width - buttonsW - avatar - 22 >= 80;
  if (!showTitle) showMascot = width - buttonsW - mascotW >= 20;

  return (
    <Card uri={CHAT_URL} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: showMascot || showTitle ? 'flex-start' : 'center' }}>
      {showMascot ? (
        <FlexWidget style={{ height: 'match_parent', paddingLeft: 8, flexDirection: 'column', justifyContent: 'flex-end' }}>
          <Mascot name="listen" height={mascotH} />
        </FlexWidget>
      ) : showTitle ? (
        <FlexWidget style={{ marginLeft: 12 }}>
          <NekoAvatar size={avatar} />
        </FlexWidget>
      ) : null}
      {showTitle ? (
        <FlexWidget style={{ flex: 1, marginLeft: 10 }}>
          <Title />
        </FlexWidget>
      ) : showMascot ? (
        <FlexWidget style={{ flex: 1 }} />
      ) : null}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8, marginRight: showMascot || showTitle ? 14 : 0 }}>
        <RoundButton uri={VOICE_NOTE_RECORD_URL} icon="mic" label="Grabar una nota de voz" size={button} color={W.green} />
        <RoundButton uri={CALL_URL} icon="phone" label="Llamar a NekoAI" size={button} color={W.slate} />
      </FlexWidget>
    </Card>
  );
}
