// Widget "NekoAI": los dos atajos de voz juntos (reemplaza al de llamada de prueba).
//   Nota de voz → tarjeta encima del escritorio (econeko-nota://grabar) · Llamar → llamada con NekoAI.
//   1 fila: avatar + texto + dos botones redondos (sin texto si es angosto) · 2 filas: dos botones con nombre.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { VOICE_NOTE_RECORD_URL } from './links';
import { CARD_RADIUS, Icon, NekoAvatar, W } from './ui';

export const NEKO_ASSISTANT_WIDGET = 'NekoAssistant';

const CALL_URL = 'econeko://llamar';
const CHAT_URL = 'econeko://asistente';

function RoundButton({ uri, icon, label, primary, size = 44 }: { uri: string; icon: 'mic' | 'phone'; label: string; primary?: boolean; size?: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: primary ? W.green : W.surface,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={icon} color={W.white} size={Math.round(size * 0.42)} strokeWidth={2.25} />
    </FlexWidget>
  );
}

function PillButton({ uri, icon, text, label, primary }: { uri: string; icon: 'mic' | 'phone'; text: string; label: string; primary?: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={label}
      style={{
        flex: 1,
        height: 44,
        borderRadius: 14,
        backgroundColor: primary ? W.green : W.surface,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={icon} color={W.white} size={16} strokeWidth={2.25} />
      <TextWidget text={text} style={{ marginLeft: 6, fontSize: 13, fontWeight: '700', color: W.white }} maxLines={1} />
    </FlexWidget>
  );
}

function Title({ size }: { size: 'sm' | 'md' }) {
  return (
    <FlexWidget style={{ flex: 1, marginLeft: 10, flexDirection: 'column' }}>
      <TextWidget text="NekoAI" style={{ fontSize: size === 'md' ? 15 : 14, fontWeight: '800', color: W.white }} maxLines={1} />
      <TextWidget text="¿Qué anotamos hoy?" style={{ marginTop: 1, fontSize: 11, color: W.muted }} maxLines={1} truncate="END" />
    </FlexWidget>
  );
}

export function NekoAssistantWidget({ width = 0, height = 0 }: { width?: number; height?: number }) {
  const tall = height >= 110;

  const card = {
    height: 'match_parent',
    width: 'match_parent',
    backgroundColor: W.card,
    borderRadius: CARD_RADIUS,
  } as const;

  if (tall) {
    const narrow = width < 200;
    return (
      <FlexWidget
        clickAction="OPEN_URI"
        clickActionData={{ uri: CHAT_URL }}
        style={{ ...card, padding: 14, flexDirection: 'column' }}
      >
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <NekoAvatar size={36} />
          <Title size="md" />
        </FlexWidget>
        <FlexWidget style={{ flex: 1 }} />
        <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', flexGap: 8 }}>
          <PillButton uri={VOICE_NOTE_RECORD_URL} icon="mic" text={narrow ? 'Nota' : 'Nota de voz'} label="Grabar una nota de voz" primary />
          <PillButton uri={CALL_URL} icon="phone" text="Llamar" label="Llamar a NekoAI" />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // Una fila: con espacio, avatar y texto a la izquierda; si es angosto, solo los dos botones
  const roomy = width >= 220;
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: CHAT_URL }}
      style={{
        ...card,
        paddingHorizontal: roomy ? 14 : 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: roomy ? 'flex-start' : 'center',
      }}
    >
      {roomy && (
        <>
          <NekoAvatar size={40} />
          <Title size="sm" />
        </>
      )}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>
        <RoundButton uri={VOICE_NOTE_RECORD_URL} icon="mic" label="Grabar una nota de voz" primary />
        <RoundButton uri={CALL_URL} icon="phone" label="Llamar a NekoAI" />
      </FlexWidget>
    </FlexWidget>
  );
}
