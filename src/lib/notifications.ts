// src/lib/notifications.ts
/*
 * Notificaciones locales de la app (expo-notifications). Por ahora solo las usa el widget "Nota de voz":
 * la tarjeta se cierra apenas se envía el audio y NekoAI avisa con una notificación cuando termina de anotarlo.
 * Tocarla abre la bandeja (si dejó borradores), el chat o la grabación de nuevo (si falló).
 */
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { openDraftsInbox } from '../components/ai/DraftsInbox';
import { VOICE_NOTE_RECORD_URL } from '../widget/links';

export const VOICE_NOTES_CHANNEL = 'notas-de-voz';

/** Qué hacer al tocar la notificación. */
export type NotificationAction = 'open-drafts' | 'open-chat' | 'record-again';

let handlerConfigured = false;

/** Con la app abierta las notificaciones también se muestran (si no, Android las guarda sin avisar). Va en index.js. */
export function configureNotifications() {
  if (handlerConfigured) return;
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(VOICE_NOTES_CHANNEL, {
    name: 'Notas de voz',
    description: 'Aviso cuando NekoAI termina de anotar una nota de voz del widget',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 120],
    lightColor: '#22c55e',
  });
}

/**
 * Pide el permiso de notificaciones si aún se puede pedir (Android 13+ lo exige).
 * El canal se crea antes: sin canal, Android no muestra el diálogo.
 */
export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    await ensureChannel();
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

/** Muestra la notificación al instante. Devuelve false si no hay permiso (el llamador avisa de otra forma). */
export async function showVoiceNoteNotification(content: {
  title: string;
  body: string;
  action: NotificationAction;
}): Promise<boolean> {
  try {
    await ensureChannel();
    if (!(await Notifications.getPermissionsAsync()).granted) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: content.title, body: content.body, data: { action: content.action }, color: '#22c55e' },
      trigger: { channelId: VOICE_NOTES_CHANNEL },
    });
    return true;
  } catch {
    return false;
  }
}

/** Respuestas ya atendidas: getLastNotificationResponseAsync devuelve la misma al volver a montar. */
const handledResponses = new Set<string>();

/** Al tocar una notificación: lleva a donde corresponde. Va en el layout con sesión (donde vive la bandeja). */
export function useNotificationRouting() {
  useEffect(() => {
    const handle = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const { identifier, content } = response.notification.request;
      if (handledResponses.has(identifier)) return;
      handledResponses.add(identifier);
      Notifications.dismissNotificationAsync(identifier).catch(() => undefined);

      const action = (content.data as { action?: NotificationAction } | null)?.action;
      if (action === 'open-drafts') {
        router.navigate('/dashboard');
        openDraftsInbox();
      } else if (action === 'open-chat') {
        router.navigate('/asistente');
      } else if (action === 'record-again') {
        Linking.openURL(VOICE_NOTE_RECORD_URL).catch(() => undefined);
      }
    };

    Notifications.getLastNotificationResponseAsync().then(handle).catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, []);
}

/** Componente sin interfaz para usar useNotificationRouting junto a la bandeja. */
export function NotificationRouter() {
  useNotificationRouting();
  return null;
}
