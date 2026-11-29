// Android llama a este handler cuando el widget se agrega, se actualiza o cambia de tamaño.
// El toque no pasa por aquí: el widget abre directo el enlace econeko://llamar.
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { NEKO_CALL_WIDGET, NekoCallWidget } from './NekoCallWidget';

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  if (props.widgetInfo.widgetName !== NEKO_CALL_WIDGET) return;

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      props.renderWidget(<NekoCallWidget />);
      break;
    default:
      break;
  }
}
