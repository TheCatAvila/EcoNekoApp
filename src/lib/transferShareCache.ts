// Los datos de transferencia principales, listos para copiar desde los widgets sin abrir la app.
// Van en SecureStore (no en AsyncStorage): son el RUT y el número de cuenta. Se borran al cerrar sesión.
import * as SecureStore from 'expo-secure-store';

const KEY = 'econeko_widget_transfer_info';

export interface CachedTransferShare {
  /** Texto que se copia (el mismo de "Copiar todo"). */
  text: string;
  accountName: string;
  bankName: string;
  updatedAt: string;
}

export async function readTransferShare(): Promise<CachedTransferShare | null> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(KEY)) ?? 'null') as CachedTransferShare | null;
  } catch {
    return null;
  }
}

/** Guarda los datos principales; null los borra (el usuario ya no tiene datos guardados). */
export async function writeTransferShare(value: CachedTransferShare | null): Promise<void> {
  try {
    if (value) await SecureStore.setItemAsync(KEY, JSON.stringify(value));
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Sin SecureStore (Expo Go web, etc.): el widget los pedirá a la API
  }
}

export const clearTransferShare = () => writeTransferShare(null);
