import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { request } from '../lib/apiClient';
import { writeTransferShare } from '../lib/transferShareCache';

/**
 * Datos de transferencia por cuenta.
 *   GET    /transfer-info              → los datos guardados + cuentas sin datos
 *   PUT    /transfer-info/{accountId}  → guardar (crear o reemplazar)
 *   DELETE /transfer-info/{accountId}  → borrar
 */

export type TransferAccountKind = 'corriente' | 'vista' | 'rut' | 'ahorro' | 'otra';

export interface TransferInfo {
  accountId: number;
  accountName: string;
  holderName: string;
  holderRut: string;
  bankName: string;
  accountKind: TransferAccountKind;
  accountKindLabel: string;
  accountNumber: string;
  email?: string | null;
  isDefault: boolean;
  /** Texto listo para pegar en un chat o correo. */
  shareText: string;
  updatedAt: string;
}

export interface TransferInfoCandidate {
  accountId: number;
  accountName: string;
  bankName?: string | null;
  suggestedKind: TransferAccountKind;
}

export interface TransferInfoOverview {
  items: TransferInfo[];
  withoutData: TransferInfoCandidate[];
  suggestedHolderName: string;
  suggestedEmail?: string | null;
}

export interface SaveTransferInfo {
  holderName: string;
  holderRut: string;
  bankName?: string | null;
  accountKind: TransferAccountKind;
  accountNumber: string;
  email?: string | null;
  isDefault: boolean;
}

export const TRANSFER_KIND_LABELS: Record<TransferAccountKind, string> = {
  corriente: 'Cuenta corriente',
  vista: 'Cuenta vista',
  rut: 'Cuenta RUT',
  ahorro: 'Cuenta de ahorro',
  otra: 'Otra',
};

/**
 * Texto para copiar o compartir: solo los datos, uno por línea, en el orden en que se suelen pedir
 * (sin etiquetas, así se pega limpio en la app del banco o en WhatsApp):
 *   Diego Ávila
 *   19.916.157-1
 *   Cuenta corriente
 *   0 000 37 67907 0
 *   Banco Santander
 *   correo@ejemplo.cl
 * Se arma aquí para no depender de la versión del servidor (la API arma el mismo texto).
 */
export function buildShareText(
  info: Pick<TransferInfo, 'holderName' | 'holderRut' | 'bankName' | 'accountKindLabel' | 'accountNumber' | 'email'>,
) {
  return [info.holderName, info.holderRut, info.accountKindLabel, info.accountNumber, info.bankName, info.email]
    .map((value) => value?.trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Los datos guardados y las cuentas sin datos. De paso deja los principales listos para el botón "Copiar mis
 * datos" de los widgets (o los borra si ya no hay).
 */
export async function getTransferInfo(): Promise<TransferInfoOverview> {
  const overview = await request<TransferInfoOverview>('/transfer-info', { auth: true });
  const main = overview.items.find((i) => i.isDefault) ?? overview.items[0];
  await writeTransferShare(
    main
      ? { text: buildShareText(main), accountName: main.accountName, bankName: main.bankName, updatedAt: new Date().toISOString() }
      : null,
  );
  return overview;
}

export const saveTransferInfo = (accountId: number, body: SaveTransferInfo) =>
  request<TransferInfo>(`/transfer-info/${accountId}`, { method: 'PUT', auth: true, body });

export const deleteTransferInfo = (accountId: number) =>
  request<boolean>(`/transfer-info/${accountId}`, { method: 'DELETE', auth: true });

/* ───────────── RUT (misma regla que la API) ───────────── */

const computeDv = (body: string) => {
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const rest = 11 - (sum % 11);
  return rest === 11 ? '0' : rest === 10 ? 'K' : String(rest);
};

/** Deja el RUT como "12.345.678-9" mientras se escribe (sin validar). */
export const formatRut = (value: string) => {
  const clean = value.replace(/[^0-9kK]/g, '').toUpperCase().slice(0, 9);
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  return `${body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}-${dv}`;
};

/** null si el RUT es válido; si no, el mensaje de error. */
export const rutError = (value: string): string | null => {
  const clean = value.replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 7 || clean.length > 9 || !/^\d+$/.test(clean.slice(0, -1))) return 'Escríbelo como 12.345.678-9.';
  return computeDv(clean.slice(0, -1)) === clean.slice(-1) ? null : 'El dígito verificador no calza. Revísalo.';
};

/* ───────────── Copiar y compartir ───────────── */

export const copyText = async (text: string) => {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
};

/** Abre el menú de compartir del teléfono (WhatsApp, correo…). false si el usuario lo cerró o falló. */
export const shareText = async (title: string, text: string) => {
  try {
    const result = await Share.share({ title, message: text });
    return result.action === Share.sharedAction;
  } catch {
    return false;
  }
};
