// src/components/neko/mascot/useNekoTipsEngine.ts
/*
 * Motor de consejos de Neko (igual que la web). Tres capas, de más a menos prioridad:
 *   1. Consejos reales del backend (GET /habit): cierre, revisión, saldos viejos, cupo, cuotas…
 *   2. Contexto de la pantalla: indicaciones (cierre / revisión / primeros pasos pendientes) y los textos de nekoTips.
 *   3. Consejos random con la voz de NekoAI.
 * Reglas anti-spam (mascotConfig): primer globo a los 18–25 s, 4 min entre globos automáticos, nunca en NekoAI,
 * con el teclado abierto, con la app en segundo plano ni silenciado, y sin repetir los últimos 6.
 */
import { useCallback, useEffect, useRef } from 'react';
import { AppState, Keyboard } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, usePathname, type Href } from 'expo-router';
import { useNekoChat } from '../../../context/NekoChatContext';
import { useNekoMascot, type NekoBubble } from '../../../context/NekoMascotContext';
import type { NekoTip } from '../../../services/habitService';
import { PAGE_TIPS, RANDOM_TIPS, type RandomTip, type RandomTipAction } from '../nekoTips';
import { MASCOT_STORAGE, MASCOT_TIMING, poseForMood, priorityForSeverity } from './mascotConfig';

const CHAT_ROUTE = '/asistente';

/** Lo de "esta sesión" (en la web, sessionStorage): últimos consejos y cuándo salió el último automático. */
const session = { recent: [] as string[], lastAuto: 0 };

const pushRecent = (id: string) => {
  session.recent = [...session.recent.filter((r) => r !== id), id].slice(-MASCOT_TIMING.recentTipsToAvoid);
};

const pickRandom = <T>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)];

export function useNekoTipsEngine({ hidden }: { hidden: boolean }) {
  const { bubble, showBubble, tipsMuted, habit, openVoiceNote } = useNekoMascot();
  const { openPanel, setInput, openUpload, openCall } = useNekoChat();
  const pathname = usePathname();

  const startedAt = useRef(Date.now());
  const firstDelay = useRef(
    MASCOT_TIMING.firstBubbleMinMs + Math.random() * (MASCOT_TIMING.firstBubbleMaxMs - MASCOT_TIMING.firstBubbleMinMs),
  );

  /* ───────────── Acciones de los botones ───────────── */

  const runAction = useCallback(
    (action: RandomTipAction) => {
      switch (action.type) {
        case 'chat':
          if (action.prompt) setInput(action.prompt);
          openPanel();
          break;
        case 'route':
          router.navigate(action.to as Href);
          break;
        case 'upload':
          openUpload();
          break;
        case 'call':
          openCall();
          break;
        case 'voice':
          openVoiceNote();
          break;
      }
    },
    [openCall, openPanel, openUpload, openVoiceNote, setInput],
  );

  /* ───────────── Capa 1: /habit ───────────── */

  const habitBubble = useCallback(
    (tip: NekoTip): NekoBubble => ({
      id: `habit-${tip.key}`,
      source: 'habit',
      title: tip.title,
      text: tip.message,
      pose: poseForMood(tip.mood, !!tip.actionRoute),
      priority: priorityForSeverity(tip.severity),
      dismissKey: tip.key,
      ctaLabel: tip.actionRoute && tip.actionLabel ? tip.actionLabel : undefined,
      onCtaPress: tip.actionRoute ? () => router.push(tip.actionRoute as Href) : undefined,
    }),
    [],
  );

  const pickHabitTip = useCallback(() => {
    const tips = (habit?.tips ?? []).filter((t) => !session.recent.includes(`habit-${t.key}`));
    // En el inicio la campanita ya los muestra: ahí solo insiste con lo urgente
    const candidates = pathname === '/dashboard' ? tips.filter((t) => t.severity === 'danger') : tips;
    // Primero lo urgente y lo que tiene una acción directa
    const rank = (t: NekoTip) =>
      (t.severity === 'danger' ? 0 : t.severity === 'warning' ? 1 : 2) + (t.actionRoute ? 0 : 0.5);
    const tip = [...candidates].sort((a, b) => rank(a) - rank(b))[0];
    return tip ? habitBubble(tip) : null;
  }, [habit, habitBubble, pathname]);

  /* ───────────── Capa 2: la pantalla ───────────── */

  /** Indicación cuando la pantalla tiene algo pendiente (pose "pointing"). */
  const pointingBubble = useCallback((): NekoBubble | null => {
    if (!habit) return null;
    const base = {
      source: 'route' as const,
      pose: 'pointing' as const,
      priority: 'normal' as const,
    };
    if (pathname === '/cierre' && habit.periodClose.isPending) {
      const left = habit.periodClose.totalCount - habit.periodClose.doneCount;
      return {
        ...base,
        id: 'route-cierre-pendiente',
        text: `Te ${left === 1 ? 'falta 1 paso' : `faltan ${left} pasos`} para cerrar tu periodo. Parte por el primero de la lista.`,
      };
    }
    if (pathname === '/revision' && habit.weeklyReview.isDue) {
      return {
        ...base,
        id: 'route-revision-pendiente',
        text: 'Deja cada saldo igual que tu banco y marca lo que ya pagaste. Un minuto, prometido.',
      };
    }
    const onboarding = habit.onboarding;
    if (pathname === '/dashboard' && onboarding && onboarding.doneCount < onboarding.totalCount) {
      return {
        ...base,
        id: 'route-primeros-pasos',
        text: 'Empecemos por los primeros pasos de tu inicio: en 5 minutos tienes tu número real.',
      };
    }
    return null;
  }, [habit, pathname]);

  /** Uno de los consejos de nekoTips para esta pantalla (solo pantallas con textos propios). */
  const pageBubble = useCallback((): NekoBubble | null => {
    const page = PAGE_TIPS[pathname];
    if (!page) return null;
    const options = page.bubbles
      .map((text, i) => ({ id: `route-${pathname}-${i}`, text }))
      .filter((o) => !session.recent.includes(o.id));
    const choice = pickRandom(options);
    if (!choice) return null;
    return {
      id: choice.id,
      source: 'route',
      text: choice.text,
      pose: 'talking',
      priority: 'low',
    };
  }, [pathname]);

  /* ───────────── Capa 3: random ───────────── */

  const randomBubble = useCallback((): NekoBubble | null => {
    const tip: RandomTip | undefined =
      pickRandom(RANDOM_TIPS.filter((t) => !session.recent.includes(t.id))) ?? pickRandom(RANDOM_TIPS);
    if (!tip) return null;
    return {
      id: tip.id,
      source: 'random',
      text: tip.text,
      pose: tip.pose,
      priority: 'low',
      ctaLabel: tip.cta?.label,
      onCtaPress: tip.cta ? () => runAction(tip.cta!.action) : undefined,
    };
  }, [runAction]);

  /** Elige el próximo globo automático respetando las capas. */
  const pickAuto = useCallback((): NekoBubble | null => {
    const fromHabit = pickHabitTip();
    if (fromHabit && (fromHabit.priority !== 'low' || Math.random() < 0.6)) return fromHabit;
    const pointing = pointingBubble();
    if (pointing && !session.recent.includes(pointing.id)) return pointing;
    if (Math.random() < MASCOT_TIMING.routeTipChance) {
      const page = pageBubble();
      if (page) return page;
    }
    return fromHabit ?? randomBubble();
  }, [pageBubble, pickHabitTip, pointingBubble, randomBubble]);

  /* ───────────── Mostrar ───────────── */

  const present = useCallback(
    (next: NekoBubble | null, auto: boolean) => {
      if (!next) return false;
      showBubble(next);
      pushRecent(next.id);
      if (auto) session.lastAuto = Date.now();
      return true;
    },
    [showBubble],
  );

  /** Motivos para NO mostrar un globo automático ahora. */
  const blocked = useCallback(
    () => tipsMuted || hidden || pathname === CHAT_ROUTE || AppState.currentState !== 'active' || Keyboard.isVisible(),
    [hidden, pathname, tipsMuted],
  );

  // El reloj: revisa cada pocos segundos si toca un globo
  const tickRef = useRef<() => void>(() => undefined);
  tickRef.current = () => {
    if (bubble || blocked()) return;
    const now = Date.now();
    if (now - startedAt.current < firstDelay.current) return;
    if (now - session.lastAuto < MASCOT_TIMING.autoCooldownMs) return;
    present(pickAuto(), true);
  };

  useEffect(() => {
    const id = setInterval(() => tickRef.current(), MASCOT_TIMING.schedulerTickMs);
    return () => clearInterval(id);
  }, []);

  // Saludo de la primera vez: explica qué hace y espera a que lo cierren
  const presentRef = useRef(present);
  presentRef.current = present;
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const bubbleRef = useRef(bubble);
  bubbleRef.current = bubble;
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem(MASCOT_STORAGE.welcomed)
      .then((welcomed) => {
        if (welcomed || !alive) return;
        timer = setTimeout(() => {
          // Si Neko ya está diciendo algo, saluda la próxima vez que abras la app
          if (blockedRef.current() || bubbleRef.current) return;
          presentRef.current(
            {
              id: 'event-welcome',
              source: 'event',
              title: '¡Hola! Soy NekoAI',
              text: 'Leo tus cartolas, estados de cuenta y boletas, y anoto lo que me dictes. Nada se guarda sin tu OK. Tócame cuando quieras hablar.',
              pose: 'talking',
              priority: 'normal',
              durationMs: Infinity,
              onClose: () => {
                AsyncStorage.setItem(MASCOT_STORAGE.welcomed, '1').catch(() => undefined);
              },
            },
            true,
          );
        }, 1200);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);
}
