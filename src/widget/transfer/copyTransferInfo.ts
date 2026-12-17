// Botón "Mis datos" de los widgets: copia los datos de transferencia principales sin abrir la app.
// Corre en widgetTaskHandler (por detrás). Usa lo guardado en SecureStore al abrir los datos en la app y, si no hay
// nada guardado, los pide a la API con la sesión guardada. Después de copiar los refresca para la próxima vez.
import { Platform, ToastAndroid } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { getValidAccessToken } from '../../lib/apiClient';
import { readTransferShare } from '../../lib/transferShareCache';
import { getTransferInfo } from '../../services/transferInfoService';

export { COPY_TRANSFER_ACTION } from '../links';

/** Cuánto se muestra "¡Copiado!" en el widget antes de volver al botón normal. */
export const COPIED_FEEDBACK_MS = 2200;

export type CopyTransferResult = 'copied' | 'no-data' | 'signed-out' | 'error';

const toast = (message: string) => {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};

async function refreshFromApi(): Promise<boolean> {
  try {
    await getTransferInfo(); // guarda (o borra) los datos principales
    return true;
  } catch {
    return false;
  }
}

export async function copyTransferInfoFromWidget(): Promise<CopyTransferResult> {
  let saved = await readTransferShare();

  if (!saved) {
    const token = await getValidAccessToken().catch(() => null);
    if (!token) {
      toast('Inicia sesión en EcoNeko para copiar tus datos.');
      return 'signed-out';
    }
    if (!(await refreshFromApi())) {
      toast('No pudimos traer tus datos. Revisa tu conexión e inténtalo de nuevo.');
      return 'error';
    }
    saved = await readTransferShare();
    if (!saved) {
      toast('Aún no guardas tus datos de transferencia. Agrégalos en Cuentas.');
      return 'no-data';
    }
  }

  try {
    await Clipboard.setStringAsync(saved.text);
  } catch {
    toast('No pudimos copiar tus datos. Ábrelos en EcoNeko.');
    return 'error';
  }

  toast(`Copiamos tus datos de ${saved.bankName || saved.accountName}`);
  // Para la próxima: por si cambiaron desde otro dispositivo (sin conexión, queda lo guardado)
  await refreshFromApi();
  return 'copied';
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
