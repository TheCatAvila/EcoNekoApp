// src/context/CreditsContext.tsx
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { usePlan } from './PlanContext';
import { CREDITS_CHANGED_EVENT } from '../lib/apiClient';
import { onAppEvent } from '../lib/events';
import { CREDIT_COSTS, type CreditAction } from '../config/plans';
import { getMyCredits, type CreditBalance } from '../services/creditsService';

interface CreditsContextType {
  balance: CreditBalance | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
  /** Costo de una acción (el de la API si ya cargó; si no, el del catálogo local). */
  costOf: (action: CreditAction) => number;
  /** ¿Le alcanza para hacer esta acción ahora? (true mientras carga: la API decide igual). */
  canAfford: (action: CreditAction, quantity?: number) => boolean;
}

const CreditsContext = createContext<CreditsContextType | null>(null);

/**
 * Saldo de créditos de NekoAI del día. Se vuelve a pedir:
 * - al entrar y al cambiar de plan,
 * - cuando una acción pudo gastar créditos (CREDITS_CHANGED_EVENT de apiClient / llamada de voz),
 * - al volver a la app, y justo después de la recarga de medianoche.
 */
export function CreditsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { userPlan } = usePlan();
  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const inFlight = useRef<Promise<void> | null>(null);

  const refresh = useCallback(async () => {
    if (!user) {
      setBalance(null);
      return;
    }
    // Varias acciones seguidas: una sola consulta a la vez
    if (inFlight.current) return inFlight.current;

    const run = (async () => {
      setIsLoading(true);
      try {
        setBalance(await getMyCredits());
      } catch {
        // Sin saldo la app sigue funcionando: la API es la que bloquea si no alcanzan
      } finally {
        setIsLoading(false);
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, [user]);

  // Al entrar, al cambiar de usuario o de plan (ej: volvió de Mercado Pago)
  useEffect(() => {
    refresh();
  }, [refresh, userPlan?.planId, userPlan?.status]);

  // Acciones que gastan créditos y vuelta a la app
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onAppEvent(CREDITS_CHANGED_EVENT, () => {
      // Pequeña espera: el cobro se registra justo después de responder
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 400);
    });
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') refresh();
    });
    return () => {
      off();
      sub.remove();
      clearTimeout(timer);
    };
  }, [refresh]);

  // Recarga de medianoche: se pide el saldo nuevo apenas pasa
  useEffect(() => {
    if (!balance?.resetsAt) return;
    const ms = new Date(balance.resetsAt).getTime() - Date.now() + 2_000;
    if (ms <= 0 || ms > 24 * 60 * 60 * 1000) return;
    const id = setTimeout(() => refresh(), ms);
    return () => clearTimeout(id);
  }, [balance?.resetsAt, refresh]);

  const costOf = useCallback(
    (action: CreditAction) => balance?.costs?.[action] ?? CREDIT_COSTS[action],
    [balance],
  );

  const canAfford = useCallback(
    (action: CreditAction, quantity = 1) => !balance || balance.remaining >= costOf(action) * quantity,
    [balance, costOf],
  );

  return (
    <CreditsContext.Provider value={{ balance, isLoading, refresh, costOf, canAfford }}>
      {children}
    </CreditsContext.Provider>
  );
}

export function useCredits() {
  const ctx = useContext(CreditsContext);
  if (!ctx) throw new Error('useCredits debe usarse dentro de CreditsProvider');
  return ctx;
}
