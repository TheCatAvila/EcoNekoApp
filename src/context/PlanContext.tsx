// src/context/PlanContext.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import type { BillingCycle, Plan, PlanId } from '../config/plans';
import { usePlanCatalog } from './PlanCatalogContext';
import { getErrorMessage } from '../lib/apiClient';
import { planOnboardingStorage } from '../lib/storage';
import {
  connectBilling,
  finishPurchase,
  getOwnedSubscriptions,
  isAlreadyOwned,
  isBillingAvailable,
  isUserCancelled,
  listenPurchases,
  loadOffers,
  openPlaySubscriptions,
  purchaseErrorMessage,
  purchaseSubscription,
  type StoreOffer,
  type StorePurchase,
} from '../lib/playBilling';
import {
  chooseFreePlan,
  getGooglePlayConfig,
  getMyPlan,
  registerGooglePlayPurchase,
  syncMyPlan,
  type GooglePlayConfig,
  type UserPlan,
} from '../services/planService';

/*
 * Pagos en la app: por política de Google Play, las suscripciones que se compran dentro de la app van por
 * Google Play Billing (la web sigue con Mercado Pago). Un usuario tiene un solo plan, pagado donde lo compró,
 * y se administra (cambiar, cancelar) ahí mismo. La app nunca abre Mercado Pago ni enlaza a pagar en la web.
 *
 * Las compras se escuchan aquí (no en la pantalla de planes): una compra con pago pendiente puede completarse
 * más tarde, con el usuario en otra pantalla, y también hay que registrarla.
 */

type PaidPlanId = Exclude<PlanId, 'free'>;

export type PurchaseState =
  | { status: 'idle' }
  | { status: 'purchasing' }
  | { status: 'verifying' }
  | { status: 'success'; message: string }
  | { status: 'pending'; message: string }
  | { status: 'error'; message: string };

export interface StoreState {
  /** Hay Google Play Billing en este build y la API lo tiene configurado. */
  available: boolean;
  loading: boolean;
  config: GooglePlayConfig | null;
  offers: StoreOffer[];
  /** Si la tienda no cargó (sin conexión, productos no creados...). */
  error: string | null;
}

/** Resultado de intentar comprar antes de abrir Play (cuando hay que hacer otra cosa). */
export type PurchaseBlock =
  | { kind: 'paid_on_web' }
  | { kind: 'manage_in_play' }
  | { kind: 'unavailable'; message: string };

interface PlanContextType {
  userPlan: UserPlan | null;
  /** Datos del catálogo del plan actual (Gratis mientras carga). */
  plan: Plan;
  isLoading: boolean;
  refresh: () => Promise<void>;
  /** Elige Gratis; si tenía un plan pagado en la web, lo cancela (sigue hasta el fin del periodo pagado). */
  selectFree: () => Promise<void>;
  /** Vuelve a consultar el estado del plan en la API y devuelve el plan actualizado. */
  sync: () => Promise<UserPlan | null>;

  store: StoreState;
  /** Carga productos y precios de Google Play (al abrir Planes). */
  loadStore: () => Promise<void>;
  /** Oferta que se compraría para ese plan y ciclo (con prueba gratis si corresponde). */
  offerFor: (planId: PaidPlanId, cycle: BillingCycle) => StoreOffer | null;
  /** Compra o cambia de plan en Google Play. Si no se puede comprar desde aquí, devuelve por qué. */
  purchase: (planId: PaidPlanId, cycle: BillingCycle) => Promise<PurchaseBlock | null>;
  purchaseState: PurchaseState;
  clearPurchaseState: () => void;
  /** Abre las suscripciones de EcoNeko en Play Store. */
  manageInPlay: () => Promise<void>;
}

const PlanContext = createContext<PlanContextType | null>(null);

const EMPTY_STORE: StoreState = { available: false, loading: false, config: null, offers: [], error: null };

/** Estados en que el plan sigue renovándose (no cancelado). */
const RENEWING = new Set(['trial', 'active', 'past_due']);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  // Nombres y límites de los planes: del catálogo vigente (GET /Plans/catalog)
  const { getPlan } = usePlanCatalog();
  const getPlanRef = useRef(getPlan);
  getPlanRef.current = getPlan;
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [store, setStore] = useState<StoreState>(EMPTY_STORE);
  const [purchaseState, setPurchaseState] = useState<PurchaseState>({ status: 'idle' });

  // Lo último que se sabe, para los listeners (que no se recrean en cada render)
  const configRef = useRef<GooglePlayConfig | null>(null);
  const userPlanRef = useRef<UserPlan | null>(null);
  userPlanRef.current = userPlan;

  const refresh = useCallback(async () => {
    if (!user) {
      setUserPlan(null);
      return;
    }
    setIsLoading(true);
    try {
      setUserPlan(await getMyPlan());
    } catch {
      // Si falla, la app sigue funcionando como Gratis.
      setUserPlan(null);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const sync = useCallback(async () => {
    if (!user) return null;
    const updated = await syncMyPlan();
    setUserPlan(updated);
    return updated;
  }, [user]);

  const selectFree = async () => {
    if (!user) return;
    setUserPlan(await chooseFreePlan());
    await planOnboardingStorage.clear().catch(() => undefined);
  };

  /** Ids de producto de EcoNeko (para no tocar compras de otras apps... o de otros productos). */
  const ourProducts = useCallback(
    () => Object.values(configRef.current?.products ?? {}).filter((id): id is string => Boolean(id)),
    [],
  );

  const ensureConfig = useCallback(async () => {
    if (configRef.current) return configRef.current;
    const config = await getGooglePlayConfig();
    configRef.current = config;
    return config;
  }, []);

  /** Manda la compra a la API (que la verifica con Google) y la confirma en Play. */
  const registerPurchase = useCallback(
    async (purchase: StorePurchase, { silent }: { silent: boolean }) => {
      try {
        const updated = await registerGooglePlayPurchase(purchase.productId, purchase.purchaseToken);
        setUserPlan(updated);
        await planOnboardingStorage.clear().catch(() => undefined);
        // Un pago pendiente no se puede confirmar todavía: Play lo vuelve a entregar cuando se pague
        if (!purchase.isPending) await finishPurchase(purchase);
        return updated;
      } catch (err) {
        if (!silent) throw err;
        if (__DEV__) console.warn('[EcoNeko] No se pudo registrar una compra de Google Play:', err);
        return null;
      }
    },
    [],
  );

  // Compras de Play: se escuchan mientras haya sesión
  useEffect(() => {
    if (!user || !isBillingAvailable) return;

    const stop = listenPurchases(
      async (purchase) => {
        await ensureConfig().catch(() => null);
        if (!ourProducts().includes(purchase.productId)) return;

        setPurchaseState({ status: 'verifying' });
        try {
          const updated = await registerPurchase(purchase, { silent: false });
          const name = getPlanRef.current(updated?.planId ?? 'free').name;
          setPurchaseState(
            purchase.isPending
              ? {
                  status: 'pending',
                  message: 'Google Play está esperando tu pago. Tu plan se activará apenas se confirme.',
                }
              : updated?.status === 'trial'
                ? { status: 'success', message: `¡Listo! Empezó tu prueba gratis de EcoNeko ${name}.` }
                : { status: 'success', message: `¡Listo! Ya tienes EcoNeko ${name}.` },
          );
        } catch (err) {
          setPurchaseState({
            status: 'error',
            message: getErrorMessage(
              err,
              'Google Play cobró, pero no pudimos activar tu plan todavía. Vuelve a abrir Planes en unos minutos.',
            ),
          });
        }
      },
      (error) => {
        if (isUserCancelled(error)) {
          setPurchaseState({ status: 'idle' });
          return;
        }
        if (isAlreadyOwned(error)) {
          setPurchaseState({
            status: 'error',
            message: 'Tu cuenta de Google ya tiene esta suscripción. Revísala en Google Play.',
          });
          return;
        }
        setPurchaseState({ status: 'error', message: purchaseErrorMessage(error) });
      },
    );

    // Compras que quedaron sin registrar (ej: la app se cerró justo después de pagar)
    (async () => {
      try {
        const config = await ensureConfig();
        if (!config.enabled) return;
        const owned = await getOwnedSubscriptions();
        for (const purchase of owned) {
          if (config && Object.values(config.products).includes(purchase.productId)) {
            await registerPurchase(purchase, { silent: true });
          }
        }
      } catch {
        // Sin conexión o sin Play: se reintenta al abrir Planes
      }
    })();

    return stop;
  }, [user, ensureConfig, ourProducts, registerPurchase]);

  // Al cerrar sesión se olvida la configuración (el id ofuscado es por usuario)
  useEffect(() => {
    if (!user) {
      configRef.current = null;
      setStore(EMPTY_STORE);
      setPurchaseState({ status: 'idle' });
    }
  }, [user]);

  const loadStore = useCallback(async () => {
    if (!user) return;
    if (!isBillingAvailable) {
      setStore({ ...EMPTY_STORE, error: 'Las compras con Google Play solo funcionan en la app instalada desde Play Store.' });
      return;
    }

    setStore((prev) => ({ ...prev, loading: true, error: null }));
    try {
      configRef.current = null;
      const config = await ensureConfig();
      if (!config.enabled) {
        setStore({ ...EMPTY_STORE, config, error: 'Las compras con Google Play aún no están disponibles.' });
        return;
      }
      if (!(await connectBilling())) {
        setStore({ ...EMPTY_STORE, config, error: 'No pudimos conectarnos con Google Play. Revisa que Play Store esté actualizado.' });
        return;
      }
      const offers = await loadOffers(ourProducts());
      setStore({
        available: offers.length > 0,
        loading: false,
        config,
        offers,
        error: offers.length > 0 ? null : 'Google Play no devolvió los planes. Inténtalo en unos minutos.',
      });
    } catch (err) {
      setStore({ ...EMPTY_STORE, error: getErrorMessage(err, 'No pudimos cargar los precios de Google Play.') });
    }
  }, [user, ensureConfig, ourProducts]);

  const offerFor = useCallback(
    (planId: PaidPlanId, cycle: BillingCycle): StoreOffer | null => {
      const config = store.config;
      const productId = config?.products[planId];
      const basePlanId = config?.basePlans[cycle];
      if (!productId || !basePlanId) return null;

      const offers = store.offers.filter((o) => o.productId === productId && o.basePlanId === basePlanId);
      const regular = offers.find((o) => o.offerId === null) ?? offers.find((o) => o.freeTrialDays === 0) ?? null;
      // La prueba gratis solo si EcoNeko dice que aún puede tenerla (Google además revisa su propia regla)
      const trial =
        userPlanRef.current?.isTrialEligible !== false
          ? offers.find((o) => o.offerId === config?.trialOfferId && o.freeTrialDays > 0)
          : undefined;
      return trial ?? regular ?? offers[0] ?? null;
    },
    [store.config, store.offers],
  );

  const purchase = useCallback(
    async (planId: PaidPlanId, cycle: BillingCycle): Promise<PurchaseBlock | null> => {
      const current = userPlanRef.current;
      const renewing = Boolean(current && RENEWING.has(current.status));

      // Plan pagado en la web: se administra allá (no puede haber dos suscripciones a la vez)
      if (current?.provider === 'mercadopago' && renewing) return { kind: 'paid_on_web' };

      const config = store.config;
      const offer = offerFor(planId, cycle);
      if (!config || !offer) {
        return { kind: 'unavailable', message: store.error ?? 'Este plan aún no está disponible en Google Play.' };
      }

      // Cambio de plan en Play: se reemplaza la suscripción que la cuenta de Google ya tiene
      let replaceToken: string | null = null;
      if (current?.provider === 'googleplay' && current.planId !== 'free') {
        const owned = await getOwnedSubscriptions();
        const mine = owned.find((p) => p.productId === config.products[current.planId as PaidPlanId]);

        // Mismo plan, ya cancelado pero vigente: se reactiva en Play Store ("Volver a suscribirme")
        if (!renewing && current.planId === planId && mine) return { kind: 'manage_in_play' };
        if (renewing) {
          if (!mine) return { kind: 'manage_in_play' };
          replaceToken = mine.purchaseToken;
        }
      }

      setPurchaseState({ status: 'purchasing' });
      try {
        await purchaseSubscription({ offer, accountId: config.accountId, replacePurchaseToken: replaceToken });
        // El resultado llega por el listener; si el usuario cierra la hoja, llega como error "cancelado"
      } catch (err) {
        if (isUserCancelled(err)) setPurchaseState({ status: 'idle' });
        else setPurchaseState({ status: 'error', message: purchaseErrorMessage(err) });
      }
      return null;
    },
    [offerFor, store.config, store.error],
  );

  const manageInPlay = useCallback(async () => {
    const current = userPlanRef.current;
    const productId =
      current && current.planId !== 'free' ? configRef.current?.products[current.planId as PaidPlanId] : undefined;
    await openPlaySubscriptions(productId);
  }, []);

  return (
    <PlanContext.Provider
      value={{
        userPlan,
        plan: getPlan(userPlan?.planId ?? 'free'),
        isLoading,
        refresh,
        selectFree,
        sync,
        store,
        loadStore,
        offerFor,
        purchase,
        purchaseState,
        clearPurchaseState: () => setPurchaseState({ status: 'idle' }),
        manageInPlay,
      }}
    >
      {children}
    </PlanContext.Provider>
  );
}

export const usePlan = () => {
  const context = useContext(PlanContext);
  if (!context) throw new Error('usePlan debe ser usado dentro de un PlanProvider');
  return context;
};
