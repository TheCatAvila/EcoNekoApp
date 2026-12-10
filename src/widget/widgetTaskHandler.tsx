// Android llama a este handler cuando un widget se agrega, se actualiza o cambia de tamaño.
// Los toques no pasan por aquí: cada widget abre directo su enlace (econeko://llamar o econeko-nota://grabar).
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { NEKO_CALL_WIDGET, NekoCallWidget } from './NekoCallWidget';
import { NEKO_VOICE_NOTE_WIDGET, NekoVoiceNoteWidget } from './NekoVoiceNoteWidget';

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetName, width, height } = props.widgetInfo;

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      if (widgetName === NEKO_CALL_WIDGET) props.renderWidget(<NekoCallWidget />);
      else if (widgetName === NEKO_VOICE_NOTE_WIDGET) props.renderWidget(<NekoVoiceNoteWidget width={width} height={height} />);
      break;
    default:
      break;
  }
}
