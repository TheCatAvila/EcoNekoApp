// src/context/PlanContext.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState, Linking } from 'react-native';
import { useAuth } from './AuthContext';
import { getPlan, type BillingCycle, type Plan, type PlanId } from '../config/plans';
import { planOnboardingStorage } from '../lib/storage';
import {
  chooseFreePlan,
  getMyPlan,
  startCheckout,
  syncMyPlan,
  type UserPlan,
} from '../services/planService';

interface PlanContextType {
  userPlan: UserPlan | null;
  /** Datos del catálogo del plan actual (Gratis mientras carga). */
  plan: Plan;
  isLoading: boolean;
  refresh: () => Promise<void>;
  /** Elige Gratis; si tenía un plan pagado, lo cancela (sigue hasta el fin del periodo pagado). */
  selectFree: () => Promise<void>;
  /** Crea la suscripción y abre Mercado Pago en el navegador. Si falla, lanza el error. */
  purchase: (planId: Exclude<PlanId, 'free'>, cycle: BillingCycle) => Promise<void>;
  /** Pregunta a Mercado Pago por el pago recién hecho y devuelve el plan actualizado. */
  sync: () => Promise<UserPlan | null>;
}

const PlanContext = createContext<PlanContextType | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  /** Se abrió Mercado Pago: al volver a la app se pregunta por el pago (en la web lo hacía /planes/retorno). */
  const awaitingCheckoutRef = useRef(false);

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

  // Vuelta desde Mercado Pago: se sincroniza el plan apenas la app vuelve a primer plano
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state !== 'active' || !awaitingCheckoutRef.current) return;
      awaitingCheckoutRef.current = false;
      sync().catch(() => refresh());
    });
    return () => sub.remove();
  }, [sync, refresh]);

  const selectFree = async () => {
    if (!user) return;
    setUserPlan(await chooseFreePlan());
    await planOnboardingStorage.clear().catch(() => undefined);
  };

  const purchase: PlanContextType['purchase'] = async (planId, cycle) => {
    if (!user) return;
    const { redirectUrl } = await startCheckout(planId, cycle);
    await planOnboardingStorage.clear().catch(() => undefined);
    awaitingCheckoutRef.current = true;
    await Linking.openURL(redirectUrl);
  };

  return (
    <PlanContext.Provider
      value={{
        userPlan,
        plan: getPlan(userPlan?.planId ?? 'free'),
        isLoading,
        refresh,
        selectFree,
        purchase,
        sync,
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
