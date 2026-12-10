// La app redibuja el widget "Te quedan hoy" cada vez que obtiene la guía (inicio, al confirmar algo, etc.),
// así no hay que esperar la actualización periódica de Android (cada 30 min como mínimo).
import { Platform } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import type { SpendingGuide } from '../../services/guideService';
import { NEKO_GUIDE_WIDGET, NekoGuideWidget } from './NekoGuideWidget';
import { clearCachedGuide, getHideAmounts, saveCachedGuide, toWidgetData, type GuideWidgetState } from './guideWidgetData';

export async function renderGuideWidgets(state: GuideWidgetState) {
  if (Platform.OS !== 'android') return;
  try {
    const hideAmounts = await getHideAmounts();
    await requestWidgetUpdate({
      widgetName: NEKO_GUIDE_WIDGET,
      renderWidget: (info) => <NekoGuideWidget state={state} hideAmounts={hideAmounts} width={info.width} height={info.height} />,
    });
  } catch {
    // Sin el módulo nativo (Expo Go) o sin widgets en el escritorio: nada que hacer
  }
}

/** Guarda la guía recién obtenida y la muestra en el widget. */
export async function syncGuideWidget(guide: SpendingGuide) {
  const data = toWidgetData(guide);
  await saveCachedGuide(data);
  await renderGuideWidgets({ kind: 'ok', data });
}

/** Al cerrar sesión, el widget deja de mostrar montos. */
export async function signOutGuideWidget() {
  await clearCachedGuide();
  await renderGuideWidgets({ kind: 'signed-out' });
}
