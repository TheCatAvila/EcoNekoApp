// src/context/PlanContext.tsx
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { getPlan, type Plan } from '../config/plans';
import { planOnboardingStorage } from '../lib/storage';
import { chooseFreePlan, getMyPlan, syncMyPlan, type UserPlan } from '../services/planService';

/*
 * Pagos en la app: por política de Google Play, las suscripciones que se compran dentro de la app
 * deben ir por Google Play Billing (la web sigue con Mercado Pago). La compra con Play se agrega en
 * la fase 2d (módulo nativo + build nuevo de EAS + verificación en la API). Mientras tanto la app
 * NO abre Mercado Pago ni enlaza a pagar en la web: solo muestra el plan, que puede venir de la web.
 */

interface PlanContextType {
  userPlan: UserPlan | null;
  /** Datos del catálogo del plan actual (Gratis mientras carga). */
  plan: Plan;
  isLoading: boolean;
  refresh: () => Promise<void>;
  /** Elige Gratis; si tenía un plan pagado, lo cancela (sigue hasta el fin del periodo pagado). */
  selectFree: () => Promise<void>;
  /** Vuelve a consultar el estado del plan en la API y devuelve el plan actualizado. */
  sync: () => Promise<UserPlan | null>;
}

const PlanContext = createContext<PlanContextType | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [userPlan, setUserPlan] = useState<UserPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);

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

  return (
    <PlanContext.Provider
      value={{
        userPlan,
        plan: getPlan(userPlan?.planId ?? 'free'),
        isLoading,
        refresh,
        selectFree,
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
