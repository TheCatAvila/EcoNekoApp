// Widget del escritorio de Android: un toque abre la llamada con NekoAI (econeko://llamar).
// Los widgets los dibuja Android, no React Native: solo se usan los componentes de la librería.
import { FlexWidget, ImageWidget, TextWidget } from 'react-native-android-widget';

export const NEKO_CALL_WIDGET = 'NekoCall';

export function NekoCallWidget() {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'econeko://llamar' }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#171717',
        borderRadius: 24,
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <FlexWidget
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: '#22c55e',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ImageWidget image={require('../../assets/widget/neko-cat.png')} imageWidth={40} imageHeight={40} />
      </FlexWidget>
      <TextWidget
        text="Llamar a NekoAI"
        style={{ marginTop: 10, fontSize: 14, fontWeight: '700', color: '#ffffff' }}
      />
      <TextWidget text="Anota tu gasto por voz" style={{ marginTop: 2, fontSize: 11, color: '#a3a3a3' }} />
    </FlexWidget>
  );
}
