// Android llama a este handler (por detrás, sin abrir la app) cuando un widget se agrega, se actualiza,
// cambia de tamaño o se toca un botón que no abre un enlace (ojo y actualizar de "Te quedan hoy", y "Mis datos"
// de "Te quedan hoy" y NekoAI, que copia los datos de transferencia).
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { NEKO_ASSISTANT_WIDGET, NekoAssistantWidget } from './NekoAssistantWidget';
import { NEKO_VOICE_NOTE_WIDGET, NekoVoiceNoteWidget } from './NekoVoiceNoteWidget';
import { GUIDE_REFRESH, GUIDE_TOGGLE_AMOUNTS, NEKO_GUIDE_WIDGET, NekoGuideWidget } from './guide/NekoGuideWidget';
import { Card, NekoAvatar, Txt, W } from './ui';
import { COPIED_FEEDBACK_MS, COPY_TRANSFER_ACTION, copyTransferInfoFromWidget, sleep } from './transfer/copyTransferInfo';
import {
  cachedGuideState,
  fetchGuideState,
  getHideAmounts,
  toggleHideAmounts,
  type GuideWidgetState,
} from './guide/guideWidgetData';

/** Tarjeta mínima por si el diseño falla: mejor eso que quedarse pegado con una imagen vieja (y cortada). */
function FallbackWidget({ uri }: { uri: string }) {
  return (
    <Card uri={uri} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <NekoAvatar size={32} />
      <Txt text="Abrir EcoNeko" style={{ marginLeft: 8, fontSize: 13, fontWeight: '700', color: W.ink }} />
    </Card>
  );
}

/** Dibuja el widget; si el diseño revienta (la librería tira el error al armar el árbol), dibuja el de respaldo. */
function safeRender(props: WidgetTaskHandlerProps, widget: () => React.JSX.Element, fallbackUri = 'econeko://dashboard') {
  try {
    props.renderWidget(widget());
  } catch (error) {
    console.warn(`[widget ${props.widgetInfo.widgetName}] no se pudo dibujar`, error);
    props.renderWidget(<FallbackWidget uri={fallbackUri} />);
  }
}

async function handleGuide(props: WidgetTaskHandlerProps) {
  const { width, height } = props.widgetInfo;
  let hideAmounts = await getHideAmounts();
  const render = (state: GuideWidgetState, copied = false) =>
    safeRender(props, () => (
      <NekoGuideWidget state={state} hideAmounts={hideAmounts} width={width} height={height} copied={copied} />
    ));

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
      } else if (props.clickAction === COPY_TRANSFER_ACTION) {
        const state = cached ?? (await fetchGuideState());
        if ((await copyTransferInfoFromWidget()) === 'copied') {
          render(state, true);
          await sleep(COPIED_FEEDBACK_MS);
          render(state);
        }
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
    case 'WIDGET_CLICK':
      // "Mis datos" del widget NekoAI: copia y muestra "¡Copiado!" un momento
      if (widgetName === NEKO_ASSISTANT_WIDGET && props.clickAction === COPY_TRANSFER_ACTION) {
        if ((await copyTransferInfoFromWidget()) === 'copied') {
          safeRender(props, () => <NekoAssistantWidget width={width} height={height} copied />, 'econeko://asistente');
          await sleep(COPIED_FEEDBACK_MS);
          safeRender(props, () => <NekoAssistantWidget width={width} height={height} />, 'econeko://asistente');
        }
      }
      break;
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      if (widgetName === NEKO_ASSISTANT_WIDGET) {
        safeRender(props, () => <NekoAssistantWidget width={width} height={height} />, 'econeko://asistente');
      } else if (widgetName === NEKO_VOICE_NOTE_WIDGET) {
        safeRender(props, () => <NekoVoiceNoteWidget width={width} height={height} />, 'econeko://asistente');
      }
      break;
    default:
      break;
  }
}
