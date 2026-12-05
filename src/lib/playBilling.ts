// src/lib/playBilling.ts
import { Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as ExpoIap from 'expo-iap';

/*
 * Google Play Billing (fase 2d) con expo-iap. Este archivo es el único que habla con la librería:
 * el resto de la app usa estas funciones. Así, si la librería cambia nombres entre versiones
 * (pasó en 3.4: android → google, sin sufijos), solo hay que ajustar aquí.
 *
 * Flujo de compra (Play exige su sistema de cobro para suscripciones digitales compradas en la app):
 *   1. fetchProducts → ofertas de cada plan (plan base mensual/anual y la oferta con prueba gratis).
 *   2. requestPurchase con el offerToken y el id ofuscado de la cuenta (lo da la API).
 *   3. purchaseUpdatedListener entrega la compra → la app la manda a la API (POST /Plans/google-play/purchases),
 *      que la verifica con Google y activa el plan → finishTransaction (confirma la compra).
 * La librería requiere un build nativo (EAS); en Expo Go no existe y `isBillingAvailable` es false.
 */

/** Forma mínima que usamos de expo-iap (los tipos reales varían entre versiones). */
interface IapModule {
  initConnection: () => Promise<boolean>;
  endConnection: () => Promise<unknown>;
  fetchProducts: (params: { skus: string[]; type: 'subs' }) => Promise<unknown[] | null>;
  requestPurchase: (params: { request: Record<string, unknown>; type: 'subs' }) => Promise<unknown>;
  finishTransaction: (params: { purchase: unknown; isConsumable?: boolean }) => Promise<unknown>;
  getAvailablePurchases: (options?: Record<string, unknown>) => Promise<unknown[] | null | void>;
  purchaseUpdatedListener: (listener: (purchase: unknown) => void) => { remove: () => void };
  purchaseErrorListener: (listener: (error: unknown) => void) => { remove: () => void };
  deepLinkToSubscriptions?: (options: Record<string, unknown>) => Promise<unknown>;
  ErrorCode?: Record<string, string>;
}

const iap = ExpoIap as unknown as Partial<IapModule>;

/** false en Expo Go, en iOS o si el build no incluye el módulo nativo. */
export const isBillingAvailable =
  Platform.OS === 'android' && typeof iap.initConnection === 'function' && typeof iap.fetchProducts === 'function';

/** Paquete de la app (para abrir sus suscripciones en Play Store). */
export const ANDROID_PACKAGE =
  (Constants.expoConfig?.android as { package?: string } | undefined)?.package ?? 'com.thecatavila.econeko';

/** Modo de reemplazo de Play Billing al cambiar de plan: el cobro se ajusta por el tiempo que quedaba. */
const REPLACEMENT_WITH_TIME_PRORATION = 1;

/** Una oferta de un plan base (lo que se compra en Play). */
export interface StoreOffer {
  productId: string;
  basePlanId: string;
  /** null = el plan base sin oferta (precio normal). */
  offerId: string | null;
  offerToken: string;
  /** Precio recurrente formateado por Google en la moneda del usuario, ej: "$2.990". */
  price: string;
  /** Precio recurrente en micros (para comparar). */
  priceMicros: number;
  /** Días de prueba gratis de la oferta (0 si no tiene). */
  freeTrialDays: number;
}

/** Compra de suscripción entregada por Play. */
export interface StorePurchase {
  productId: string;
  purchaseToken: string;
  /** Pago pendiente (ej: efectivo en una tienda): aún no da acceso. */
  isPending: boolean;
  /** Objeto original de la librería (finishTransaction lo necesita). */
  raw: unknown;
}

type Dict = Record<string, unknown>;
const asDict = (value: unknown): Dict => (value && typeof value === 'object' ? (value as Dict) : {});
const str = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 ? value : null);

/** "P7D" → 7, "P1W" → 7, "P1M" → 30. */
function periodToDays(period: string | null): number {
  const match = period?.match(/^P(\d+)([DWMY])$/);
  if (!match) return 0;
  const n = Number(match[1]);
  return match[2] === 'D' ? n : match[2] === 'W' ? n * 7 : match[2] === 'M' ? n * 30 : n * 365;
}

/** Fases de precio de una oferta (forma nueva: pricingPhasesAndroid; antigua: pricingPhases). */
function pricingPhases(offer: Dict): Dict[] {
  const container = asDict(offer.pricingPhasesAndroid ?? offer.pricingPhases);
  const list = container.pricingPhaseList ?? offer.pricingPhaseList;
  return Array.isArray(list) ? list.map(asDict) : [];
}

function parseOffers(product: Dict): StoreOffer[] {
  const productId = str(product.id) ?? str(product.productId) ?? '';
  const rawOffers = (product.subscriptionOffers ?? product.subscriptionOfferDetailsAndroid ?? product.subscriptionOfferDetails) as unknown;
  if (!Array.isArray(rawOffers)) return [];

  return rawOffers.flatMap((raw): StoreOffer[] => {
    const offer = asDict(raw);
    const offerToken = str(offer.offerTokenAndroid) ?? str(offer.offerToken);
    const basePlanId = str(offer.basePlanIdAndroid) ?? str(offer.basePlanId);
    if (!offerToken || !basePlanId) return [];

    // En la forma nueva `id` es el offerId (o el basePlanId cuando es el plan base sin oferta)
    const offerIdRaw = str(offer.offerIdAndroid) ?? str(offer.offerId) ?? str(offer.id);
    const offerId = offerIdRaw && offerIdRaw !== basePlanId ? offerIdRaw : null;

    const phases = pricingPhases(offer);
    const free = phases.find((p) => String(p.priceAmountMicros ?? '') === '0');
    const recurring = [...phases].reverse().find((p) => String(p.priceAmountMicros ?? '0') !== '0') ?? phases[phases.length - 1];

    return [
      {
        productId,
        basePlanId,
        offerId,
        offerToken,
        price: str(recurring?.formattedPrice) ?? '',
        priceMicros: Number(recurring?.priceAmountMicros ?? 0) || 0,
        freeTrialDays: free ? periodToDays(str(free.billingPeriod)) * Math.max(1, Number(free.billingCycleCount ?? 1) || 1) : 0,
      },
    ];
  });
}

function parsePurchase(raw: unknown): StorePurchase | null {
  const purchase = asDict(raw);
  const productId = str(purchase.productId) ?? str(purchase.id);
  const purchaseToken = str(purchase.purchaseToken) ?? str(purchase.purchaseTokenAndroid);
  if (!productId || !purchaseToken) return null;

  const state = String(purchase.purchaseState ?? purchase.purchaseStateAndroid ?? '').toLowerCase();
  // Billing: PURCHASED = 1, PENDING = 2 (las versiones nuevas lo entregan como texto)
  const isPending = state === 'pending' || state === '2';
  return { productId, purchaseToken, isPending, raw };
}

// ---------------------------------------------------------------------------

let connected = false;

/** Conecta con Play (se puede llamar varias veces). false si no hay facturación en este dispositivo. */
export async function connectBilling(): Promise<boolean> {
  if (!isBillingAvailable) return false;
  if (connected) return true;
  try {
    connected = Boolean(await iap.initConnection!());
  } catch (err) {
    if (__DEV__) console.warn('[EcoNeko] Google Play Billing no disponible:', err);
    connected = false;
  }
  return connected;
}

export async function disconnectBilling() {
  if (!connected) return;
  connected = false;
  await iap.endConnection?.().catch(() => undefined);
}

/** Ofertas disponibles para el usuario (Google solo entrega las ofertas a las que es elegible). */
export async function loadOffers(productIds: string[]): Promise<StoreOffer[]> {
  if (!(await connectBilling())) return [];
  const products = (await iap.fetchProducts!({ skus: productIds, type: 'subs' })) ?? [];
  return products.flatMap((product) => parseOffers(asDict(product)));
}

/** Escucha compras y errores. Devuelve la función para dejar de escuchar. */
export function listenPurchases(
  onPurchase: (purchase: StorePurchase) => void,
  onError: (error: unknown) => void,
): () => void {
  if (!isBillingAvailable) return () => undefined;
  const updated = iap.purchaseUpdatedListener!((raw) => {
    const purchase = parsePurchase(raw);
    if (purchase) onPurchase(purchase);
  });
  const failed = iap.purchaseErrorListener!(onError);
  return () => {
    updated.remove();
    failed.remove();
  };
}

/**
 * Abre la hoja de compra de Play. El resultado llega por `listenPurchases`.
 * Con `replacePurchaseToken` es un cambio de plan: Play reemplaza la suscripción anterior.
 */
export async function purchaseSubscription({
  offer,
  accountId,
  replacePurchaseToken,
}: {
  offer: StoreOffer;
  accountId: string;
  replacePurchaseToken?: string | null;
}) {
  if (!(await connectBilling())) throw new Error('Google Play no está disponible en este dispositivo.');

  const google: Dict = {
    skus: [offer.productId],
    subscriptionOffers: [{ sku: offer.productId, offerToken: offer.offerToken }],
    obfuscatedAccountId: accountId,
  };
  if (replacePurchaseToken) {
    google.purchaseToken = replacePurchaseToken;
    google.replacementMode = REPLACEMENT_WITH_TIME_PRORATION;
  }

  await iap.requestPurchase!({ request: { google }, type: 'subs' });
}

/** Confirma la compra en Play (la API también la confirma; repetirlo no es problema). */
export async function finishPurchase(purchase: StorePurchase) {
  try {
    await iap.finishTransaction!({ purchase: purchase.raw, isConsumable: false });
  } catch (err) {
    if (__DEV__) console.warn('[EcoNeko] finishTransaction:', err);
  }
}

/** Suscripciones que la cuenta de Google del teléfono tiene vigentes. */
export async function getOwnedSubscriptions(): Promise<StorePurchase[]> {
  if (!(await connectBilling())) return [];
  try {
    const purchases = (await iap.getAvailablePurchases!()) ?? [];
    return (Array.isArray(purchases) ? purchases : []).flatMap((raw) => {
      const purchase = parsePurchase(raw);
      return purchase ? [purchase] : [];
    });
  } catch (err) {
    if (__DEV__) console.warn('[EcoNeko] getAvailablePurchases:', err);
    return [];
  }
}

/** Abre "Suscripciones" de Play Store (cancelar, cambiar medio de pago, volver a suscribirse). */
export async function openPlaySubscriptions(productId?: string | null) {
  try {
    if (isBillingAvailable && iap.deepLinkToSubscriptions) {
      await iap.deepLinkToSubscriptions({ skuAndroid: productId ?? undefined, packageNameAndroid: ANDROID_PACKAGE });
      return;
    }
  } catch {
    // Si la librería no puede, se usa el enlace web de Play
  }
  const query = productId ? `?sku=${encodeURIComponent(productId)}&package=${ANDROID_PACKAGE}` : '';
  await Linking.openURL(`https://play.google.com/store/account/subscriptions${query}`);
}

/** ¿El usuario cerró la hoja de compra? (no es un error que haya que mostrar) */
export function isUserCancelled(error: unknown): boolean {
  const code = String(asDict(error).code ?? '');
  const cancelled = iap.ErrorCode?.UserCancelled;
  return code === cancelled || code === 'user-cancelled' || code === 'E_USER_CANCELLED';
}

/** ¿Play dice que la cuenta ya tiene esta suscripción? */
export function isAlreadyOwned(error: unknown): boolean {
  const code = String(asDict(error).code ?? '');
  return code === iap.ErrorCode?.AlreadyOwned || code === 'already-owned' || code === 'E_ALREADY_OWNED';
}

/** Mensaje legible de un error de compra. */
export function purchaseErrorMessage(error: unknown): string {
  const message = str(asDict(error).message);
  return message ? `Google Play no pudo completar la compra: ${message}` : 'Google Play no pudo completar la compra. Inténtalo de nuevo.';
}
