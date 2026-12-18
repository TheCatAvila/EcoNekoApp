// src/context/CreditsContext.tsx
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { usePlan } from './PlanContext';
import { usePlanCatalog } from './PlanCatalogContext';
import { CREDITS_CHANGED_EVENT, type CreditsExhaustedDetail } from '../lib/apiClient';
import { onAppEvent } from '../lib/events';
import { CREDIT_ACTIONS, type CreditAction, type CreditCosts } from '../config/plans';
import { getMyCredits, type CreditBalance, type FreeUsage } from '../services/creditsService';
import {
  actionBlockedText,
  creditLevel,
  resetTimeLabel,
  upgradeMessage,
  voiceMinutesFor,
  type CreditLevel,
  freeBlockedText,
  freeCallLabel,
  freeLevel,
  freeQuotaFor,
  freeUpgradeText,
  voiceMinutesLabel,
} from '../lib/credits/creditState';

interface CreditsContextType {
  balance: CreditBalance | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
  /** Costo de una acción (el del saldo si ya cargó; si no, el del catálogo de planes). */
  costOf: (action: CreditAction) => number;
  /** ¿Le alcanza para hacer esta acción ahora? (true mientras carga: la API decide igual). */
  canAfford: (action: CreditAction, quantity?: number) => boolean;
  /** Qué tan visible se hacen los créditos (ver lib/credits/creditState.ts). 'ok' mientras carga. */
  level: CreditLevel;
  /** Hora de la recarga en la hora del teléfono ("00:00"). */
  resetTime: string;
  /** Minutos de llamada que alcanzan (null mientras carga). */
  voiceMinutes: number | null;
  /** "Con Plus tendrías 3,5 veces más créditos cada día" (null si no hay plan siguiente o no cargó). */
  upgradeText: string | null;
  /** Texto cuando una acción puntual no alcanza (ej: leer un documento). */
  blockedTextFor: (action: CreditAction) => string;
  /** Plan Gratis: sus cupos por acción (null en los planes pagados o mientras carga). */
  free: FreeUsage | null;
  /** Cuánto alcanza para llamar ("Te alcanza para unos 5 minutos" / "Tu llamada de esta semana dura hasta 2 min"). */
  voiceLabel: string | null;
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
  const { costs, getPlan } = usePlanCatalog();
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
    const off = onAppEvent(CREDITS_CHANGED_EVENT, (event) => {
      // "Sin créditos" (402): el saldo se ajusta al tiro con lo que dijo la API, sin esperar la consulta
      const detail = event as CreditsExhaustedDetail | undefined;
      if (detail && typeof detail.remaining === 'number') {
        setBalance((prev) =>
          prev
            ? {
                ...prev,
                remaining: Math.max(0, detail.remaining),
                used: Math.max(prev.used, prev.dailyCredits - Math.max(0, detail.remaining)),
                resetsAt: detail.resetsAt ?? prev.resetsAt,
              }
            : prev,
        );
      }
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
    (action: CreditAction) => balance?.costs?.[action] ?? costs[action],
    [balance, costs],
  );

  // Gratis no usa créditos: cada acción tiene su cupo (la API decide igual)
  const free = balance?.free ?? null;
  const canAfford = useCallback(
    (action: CreditAction, quantity = 1) => {
      if (!balance) return true;
      if (free) return freeQuotaFor(free, action).remaining >= (action === 'VoiceMinute' ? 1 : quantity);
      return balance.remaining >= costOf(action) * quantity;
    },
    [balance, free, costOf],
  );

  const allCosts = useMemo(
    () => Object.fromEntries(CREDIT_ACTIONS.map((a) => [a, costOf(a)])) as CreditCosts,
    [costOf],
  );
  const level: CreditLevel = free ? freeLevel(free) : balance ? creditLevel(balance, allCosts) : 'ok';
  const resetTime = balance ? resetTimeLabel(balance.resetsAt) : '00:00';
  // En Gratis: los minutos de su llamada (si le queda una); en los pagados: lo que alcanza con los créditos
  const voiceMinutes = free
    ? free.calls.remaining > 0
      ? Math.max(1, Math.floor(free.callSeconds / 60))
      : 0
    : balance
      ? voiceMinutesFor(balance, allCosts)
      : null;
  const voiceLabel = free
    ? free.calls.remaining > 0
      ? freeCallLabel(free)
      : null
    : voiceMinutes
      ? voiceMinutesLabel(voiceMinutes)
      : null;
  const nextPlanName = balance?.nextPlan ? getPlan(balance.nextPlan.planId).name : null;
  const upgradeText = free
    ? nextPlanName
      ? freeUpgradeText(nextPlanName)
      : null
    : balance?.nextPlan && nextPlanName
      ? upgradeMessage(balance, nextPlanName)
      : null;
  const blockedTextFor = useCallback(
    (action: CreditAction) => (free ? freeBlockedText(free, action, resetTime) : actionBlockedText(action, resetTime)),
    [free, resetTime],
  );

  return (
    <CreditsContext.Provider
      value={{
        balance,
        isLoading,
        refresh,
        costOf,
        canAfford,
        level,
        resetTime,
        voiceMinutes,
        upgradeText,
        blockedTextFor,
        free,
        voiceLabel,
      }}
    >
      {children}
    </CreditsContext.Provider>
  );
}

export function useCredits() {
  const ctx = useContext(CreditsContext);
  if (!ctx) throw new Error('useCredits debe usarse dentro de CreditsProvider');
  return ctx;
}
