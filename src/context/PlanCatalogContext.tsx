// src/context/PlanCatalogContext.tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import {
  FALLBACK_CATALOG,
  actionsFor as actionsForCosts,
  buildComparisonRows,
  buildPlans,
  normalizeCatalog,
  type ComparisonRow,
  type CreditAction,
  type CreditCosts,
  type FreePlanLimits,
  type Plan,
  type PlanCatalog,
  type PlanId,
} from '../config/plans';
import { getPlanCatalog } from '../services/planService';
import { planCatalogStorage } from '../lib/storage';

interface PlanCatalogContextType {
  /** Planes en orden (Gratis, Plus, Premium) con los precios y límites vigentes. */
  plans: Plan[];
  getPlan: (id: PlanId) => Plan;
  /** Costo de cada acción en créditos. */
  costs: CreditCosts;
  /** Cuántas veces se puede hacer una acción con cierta cantidad de créditos. */
  actionsFor: (credits: number, action: CreditAction) => number;
  /** Días de prueba gratis de la primera suscripción (en la app manda la oferta de Google Play). */
  trialDays: number;
  /** Precio mensual más bajo de los planes pagados (para "desde $X al mes"). */
  startingMonthlyPrice: number;
  comparisonRows: ComparisonRow[];
  /** Cupos del plan Gratis (mensajes al día, documentos y llamadas a la semana). */
  freeLimits: FreePlanLimits;
  /** true cuando ya llegó el catálogo de la API (false = respaldo o copia guardada). */
  isLive: boolean;
}

const PlanCatalogContext = createContext<PlanCatalogContextType | null>(null);

/**
 * Precios y límites vigentes de los planes (GET /Plans/catalog, público). Igual que PlanCatalogProvider de la web:
 * se pide al abrir la app y cada vez que vuelve al frente. Mientras llega se usa la copia de la última vez o, la
 * primera vez, FALLBACK_CATALOG. Si la API no responde, la app sigue con esos valores: lo que se cobra lo decide
 * Google Play (precio en la moneda del usuario) y los créditos reales vienen siempre de GET /credits/me.
 */
export function PlanCatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<PlanCatalog>(FALLBACK_CATALOG);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // Copia guardada (AsyncStorage es asíncrono: llega un instante después del primer render)
    planCatalogStorage
      .get()
      .then((saved) => {
        const copy = normalizeCatalog(saved);
        if (!cancelled && copy) setCatalog((current) => (current === FALLBACK_CATALOG ? copy : current));
      })
      .catch(() => undefined);

    const load = () =>
      getPlanCatalog()
        .then((raw) => {
          const fresh = normalizeCatalog(raw);
          if (cancelled || !fresh) return;
          setCatalog(fresh);
          setIsLive(true);
          planCatalogStorage.set(fresh);
        })
        .catch(() => {
          // Sin catálogo la app sigue con la copia guardada o el respaldo
        });

    load();
    const sub = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') load();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const plans = useMemo(() => buildPlans(catalog), [catalog]);
  const comparisonRows = useMemo(() => buildComparisonRows(catalog.creditCosts), [catalog]);

  const getPlan = useCallback((id: PlanId) => plans.find((p) => p.id === id) ?? plans[0], [plans]);
  const actionsFor = useCallback(
    (credits: number, action: CreditAction) => actionsForCosts(credits, action, catalog.creditCosts),
    [catalog],
  );

  const paidPrices = plans.map((p) => p.monthlyPrice).filter((price) => price > 0);
  const startingMonthlyPrice = paidPrices.length > 0 ? Math.min(...paidPrices) : 0;

  return (
    <PlanCatalogContext.Provider
      value={{
        plans,
        getPlan,
        costs: catalog.creditCosts,
        actionsFor,
        trialDays: catalog.trialDays,
        startingMonthlyPrice,
        comparisonRows,
        freeLimits: catalog.freeLimits,
        isLive,
      }}
    >
      {children}
    </PlanCatalogContext.Provider>
  );
}

export const usePlanCatalog = () => {
  const context = useContext(PlanCatalogContext);
  if (!context) throw new Error('usePlanCatalog debe ser usado dentro de un PlanCatalogProvider');
  return context;
};
