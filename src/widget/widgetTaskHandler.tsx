// Android llama a este handler (por detrás, sin abrir la app) cuando un widget se agrega, se actualiza,
// cambia de tamaño o se toca un botón que no abre un enlace (ojo y actualizar de "Te quedan hoy").
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { NEKO_ASSISTANT_WIDGET, NekoAssistantWidget } from './NekoAssistantWidget';
import { NEKO_VOICE_NOTE_WIDGET, NekoVoiceNoteWidget } from './NekoVoiceNoteWidget';
import { GUIDE_REFRESH, GUIDE_TOGGLE_AMOUNTS, NEKO_GUIDE_WIDGET, NekoGuideWidget } from './guide/NekoGuideWidget';
import {
  cachedGuideState,
  fetchGuideState,
  getHideAmounts,
  toggleHideAmounts,
  type GuideWidgetState,
} from './guide/guideWidgetData';

async function handleGuide(props: WidgetTaskHandlerProps) {
  const { width, height } = props.widgetInfo;
  let hideAmounts = await getHideAmounts();
  const render = (state: GuideWidgetState) =>
    props.renderWidget(<NekoGuideWidget state={state} hideAmounts={hideAmounts} width={width} height={height} />);

  const cached = await cachedGuideState();

  switch (props.widgetAction) {
    case 'WIDGET_RESIZED':
      // Solo cambia el diseño: con lo guardado basta
      render(cached ?? (await fetchGuideState()));
      break;

    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
      // Primero lo guardado (se ve al tiro) y después lo nuevo
      if (cached) render(cached);
      render(await fetchGuideState());
      break;

    case 'WIDGET_CLICK':
      if (props.clickAction === GUIDE_TOGGLE_AMOUNTS) {
        hideAmounts = await toggleHideAmounts();
        render(cached ?? (await fetchGuideState()));
      } else if (props.clickAction === GUIDE_REFRESH) {
        render(cached && cached.kind === 'ok' ? { ...cached, refreshing: true } : { kind: 'error', refreshing: true });
        render(await fetchGuideState());
      }
      break;

    default:
      break;
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  const { widgetName, width, height } = props.widgetInfo;

  if (widgetName === NEKO_GUIDE_WIDGET) {
    await handleGuide(props);
    return;
  }

  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      if (widgetName === NEKO_ASSISTANT_WIDGET) props.renderWidget(<NekoAssistantWidget width={width} height={height} />);
      else if (widgetName === NEKO_VOICE_NOTE_WIDGET) props.renderWidget(<NekoVoiceNoteWidget width={width} height={height} />);
      break;
    default:
      break;
  }
}
