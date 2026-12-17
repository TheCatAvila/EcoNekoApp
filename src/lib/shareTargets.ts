// Enviar un texto directo a una app (WhatsApp, Telegram, Instagram, SMS, correo) o al menú de compartir del teléfono.
// Linking.openURL abre la app con el texto ya escrito; si la app no está instalada, se prueba su versión web y, como
// último recurso, el menú de compartir. (canOpenURL no se usa: en Android 11+ pide declarar cada app en el manifest.)
import { Linking, Platform, Share, ToastAndroid } from 'react-native';
import * as Clipboard from 'expo-clipboard';

export type ShareTargetId = 'whatsapp' | 'telegram' | 'instagram' | 'sms' | 'email' | 'more';

export interface ShareTarget {
  id: ShareTargetId;
  label: string;
  /** Color de la app (el círculo del botón). */
  color: string;
  /** Degradé del círculo (Instagram). */
  gradient?: readonly [string, string, ...string[]];
}

export const SHARE_TARGETS: ShareTarget[] = [
  { id: 'whatsapp', label: 'WhatsApp', color: '#25D366' },
  { id: 'telegram', label: 'Telegram', color: '#229ED9' },
  { id: 'instagram', label: 'Instagram', color: '#DD2A7B', gradient: ['#F58529', '#DD2A7B', '#8134AF'] },
  { id: 'sms', label: 'Mensajes', color: '#3B4456' },
  { id: 'email', label: 'Correo', color: '#2563EB' },
  { id: 'more', label: 'Más apps', color: '#E5E5E5' },
];

export type ShareResult = 'opened' | 'copied-and-opened' | 'shared' | 'failed';

const enc = encodeURIComponent;

const notify = (message: string) => {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};

/** Abre la primera URL que funcione; false si ninguna. */
async function openFirst(urls: string[]): Promise<boolean> {
  for (const url of urls) {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Esa app no está: se prueba la siguiente
    }
  }
  return false;
}

async function nativeShare(text: string, title: string): Promise<ShareResult> {
  try {
    const result = await Share.share({ title, message: text });
    return result.action === Share.dismissedAction ? 'failed' : 'shared';
  } catch {
    return 'failed';
  }
}

/** Envía el texto por la app elegida. */
export async function sendVia(target: ShareTargetId, text: string, title = 'Mis datos de transferencia'): Promise<ShareResult> {
  switch (target) {
    case 'whatsapp':
      if (await openFirst([`whatsapp://send?text=${enc(text)}`, `https://wa.me/?text=${enc(text)}`])) return 'opened';
      break;
    case 'telegram':
      if (await openFirst([`tg://msg?text=${enc(text)}`, `https://t.me/share/url?url=${enc(' ')}&text=${enc(text)}`])) return 'opened';
      break;
    case 'instagram':
      // Instagram no acepta texto en el enlace: se copia y se abren los mensajes directos para pegarlo
      await Clipboard.setStringAsync(text).catch(() => undefined);
      if (await openFirst(['instagram://direct-inbox', 'https://www.instagram.com/direct/inbox/'])) {
        notify('Copiamos tus datos: pégalos en el chat');
        return 'copied-and-opened';
      }
      break;
    case 'sms':
      if (await openFirst([`sms:?body=${enc(text)}`])) return 'opened';
      break;
    case 'email':
      if (await openFirst([`mailto:?subject=${enc(title)}&body=${enc(text)}`])) return 'opened';
      break;
    case 'more':
      return nativeShare(text, title);
  }
  // La app no está instalada (o no respondió): el menú de compartir del teléfono
  return nativeShare(text, title);
}
