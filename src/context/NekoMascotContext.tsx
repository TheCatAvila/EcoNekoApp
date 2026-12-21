// src/context/NekoMascotContext.tsx
/*
 * Estado global de Neko, el asistente flotante (equivale a NekoMascotContext.tsx de la web):
 *   - pose: pose temporal (ej. "ok") > actividad real (escuchando > hablando > pensando) > pose del globo > "idle".
 *   - globo de diálogo: uno a la vez; los consejos de /habit se pueden descartar en la API al cerrarlos.
 *   - mensajes de la pantalla: cada pantalla publica lo que Neko tiene que decir (ej. el inicio: cómo vas y
 *     las cuentas por revisar) y Neko lo cuenta en su globo, en vez de ocupar espacio en la pantalla.
 *   - menú: al tocar a Neko sin nada pendiente, ofrece chat, nota de voz o llamada (en la web abría el chat).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePathname } from 'expo-router';
import { useNekoChat } from './NekoChatContext';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import { dismissTip, getHabitHome, type HabitHome } from '../services/habitService';
import { onAppEvent } from '../lib/events';
import { NEKO_OK_EVENT } from '../lib/nekoEvents';
import {
  MASCOT_STORAGE,
  MASCOT_TIMING,
  type BubblePriority,
  type NekoPose,
} from '../components/neko/mascot/mascotConfig';

export type BubbleSource = 'habit' | 'route' | 'event' | 'random' | 'menu';

export interface NekoBubble {
  id: string;
  source: BubbleSource;
  text: string;
  /** Título corto opcional (los consejos del backend lo traen). */
  title?: string;
  pose: NekoPose;
  ctaLabel?: string;
  onCtaPress?: () => void;
  /** Clave de un consejo de /habit: al cerrarlo con la X se llama a POST /habit/tips/dismiss. */
  dismissKey?: string;
  durationMs?: number;
  priority: BubblePriority;
  /** Se llama cuando el globo se cierra (por la X, el botón o el tiempo). */
  onClose?: (reason: BubbleCloseReason) => void;
  /** Línea chica al pie (ej. "1 de 3 · toca a Neko para ver lo siguiente"). */
  footnote?: string;
  /** Viñetas debajo del texto (ej. "Lo que aprendimos" del resumen del periodo). */
  points?: string[];
}

export type BubbleCloseReason = 'close' | 'cta' | 'timeout' | 'replaced';

/**
 * Lo que Neko opina de la pantalla actual (ej. en el inicio: "Ni con lo que te llega alcanza…").
 * La pantalla lo publica y Neko lo dice en su globo.
 */
export interface NekoPageMessage {
  /** Cambia cuando cambia lo que hay que decir (así se vuelve a avisar). */
  id: string;
  text: string;
  title?: string;
  /** 'info' = aviso tranquilo: no sale solo, queda el punto en Neko hasta que lo toques. */
  tone: 'danger' | 'warning' | 'good' | 'info';
  ctaLabel?: string;
  onCtaPress?: () => void;
  points?: string[];
  /** Orden en la fila de avisos de Neko (menor = primero). Por defecto 0. */
  order?: number;
}

/** Quién informa actividad (la nota de voz, el envío…) y qué pose pide. */
export type ActivityPose = Extract<NekoPose, 'listening' | 'talking' | 'thinking' | 'pointing'>;

interface NekoMascotContextValue {
  pose: NekoPose;
  setTemporaryPose: (pose: NekoPose, durationMs?: number) => void;
  bubble: NekoBubble | null;
  showBubble: (bubble: NekoBubble) => void;
  dismissBubble: (reason?: BubbleCloseReason) => void;
  /** Muestra el menú de Neko: ir al chat, mandar un audio o llamar. */
  showMenu: () => void;
  /** Abre la hoja para grabar una nota de voz (la dibuja el asistente flotante). */
  voiceNoteOpen: boolean;
  openVoiceNote: () => void;
  closeVoiceNote: () => void;
  tipsMuted: boolean;
  toggleMuteTips: () => void;
  reportActivity: (source: string, pose: ActivityPose | null) => void;
  habit: HabitHome | null;
  refreshHabit: () => void;
  hideHabitTip: (key: string) => Promise<void>;
  pageMessages: NekoPageMessage[];
  /** Los que todavía no se mostraron en la sesión (Neko lleva el punto mientras haya alguno). */
  unseenPageMessages: NekoPageMessage[];
  setPageMessages: (source: string, messages: NekoPageMessage[] | null) => void;
  markPageMessageSeen: (id: string) => void;
}

const NekoMascotContext = createContext<NekoMascotContextValue | null>(null);

const ACTIVITY_ORDER: ActivityPose[] = ['listening', 'talking', 'thinking', 'pointing'];

/** Id del globo con el menú (chat · audio · llamada). */
export const NEKO_MENU_BUBBLE_ID = 'neko-menu';

/** Mensajes de pantalla ya mostrados en esta sesión (en la web, sessionStorage; aquí, mientras la app siga abierta). */
const seenThisSession: string[] = [];

export function NekoMascotProvider({ children }: { children: ReactNode }) {
  const { isLoading, sendingDocuments } = useNekoChat();
  const pathname = usePathname();

  const [temporaryPose, setTemporaryPoseState] = useState<NekoPose | null>(null);
  const temporaryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [activities, setActivities] = useState<Record<string, ActivityPose>>({});
  const [bubble, setBubble] = useState<NekoBubble | null>(null);
  const bubbleRef = useRef<NekoBubble | null>(null);
  bubbleRef.current = bubble;
  const [voiceNoteOpen, setVoiceNoteOpen] = useState(false);
  const [tipsMuted, setTipsMuted] = useState(false);
  const [habit, setHabit] = useState<HabitHome | null>(null);
  const [hiddenTips, setHiddenTips] = useState<string[]>([]);
  const [pageMessagesBySource, setPageMessagesBySource] = useState<Record<string, NekoPageMessage[]>>({});
  const [seenPageMessages, setSeenPageMessages] = useState<string[]>(() => [...seenThisSession]);

  useEffect(() => {
    AsyncStorage.getItem(MASCOT_STORAGE.muted)
      .then((value) => setTipsMuted(value === '1'))
      .catch(() => undefined);
  }, []);

  const markPageMessageSeen = useCallback((id: string) => {
    if (!seenThisSession.includes(id)) {
      seenThisSession.push(id);
      if (seenThisSession.length > 20) seenThisSession.shift();
    }
    setSeenPageMessages((prev) => (prev.includes(id) ? prev : [...prev, id].slice(-20)));
  }, []);

  const setPageMessages = useCallback((source: string, messages: NekoPageMessage[] | null) => {
    setPageMessagesBySource((prev) => {
      if (!messages || messages.length === 0) {
        if (!(source in prev)) return prev;
        const copy = { ...prev };
        delete copy[source];
        return copy;
      }
      return { ...prev, [source]: messages };
    });
  }, []);

  const pageMessages = useMemo(
    () =>
      Object.values(pageMessagesBySource)
        .flat()
        .map((m, i) => ({ m, i }))
        .sort((a, b) => (a.m.order ?? 0) - (b.m.order ?? 0) || a.i - b.i)
        .map(({ m }) => m),
    [pageMessagesBySource],
  );

  const unseenPageMessages = useMemo(
    () => pageMessages.filter((m) => !seenPageMessages.includes(m.id)),
    [pageMessages, seenPageMessages],
  );

  /* ───────────── Poses ───────────── */

  const setTemporaryPose = useCallback((next: NekoPose, durationMs: number = MASCOT_TIMING.okPoseMs) => {
    clearTimeout(temporaryTimer.current);
    setTemporaryPoseState(next);
    temporaryTimer.current = setTimeout(() => setTemporaryPoseState(null), durationMs);
  }, []);

  useEffect(() => () => clearTimeout(temporaryTimer.current), []);

  const reportActivity = useCallback((source: string, next: ActivityPose | null) => {
    setActivities((prev) => {
      if ((prev[source] ?? null) === next) return prev;
      const copy = { ...prev };
      if (next) copy[source] = next;
      else delete copy[source];
      return copy;
    });
  }, []);

  // Algo salió bien en cualquier parte de la app → "ok"
  useEffect(() => onAppEvent(NEKO_OK_EVENT, () => setTemporaryPose('ok')), [setTemporaryPose]);

  const pose: NekoPose = useMemo(() => {
    if (temporaryPose) return temporaryPose;
    const reported = Object.values(activities);
    // El chat esperando respuesta o leyendo un documento cuenta como "pensando"
    if (isLoading || sendingDocuments) reported.push('thinking');
    const activity = ACTIVITY_ORDER.find((p) => reported.includes(p));
    if (activity) return activity;
    if (bubble) return bubble.pose;
    return 'idle';
  }, [temporaryPose, activities, isLoading, sendingDocuments, bubble]);

  /* ───────────── Globo ───────────── */

  const showBubble = useCallback((next: NekoBubble) => {
    const current = bubbleRef.current;
    if (current && current.id !== next.id) current.onClose?.('replaced');
    setBubble(next);
  }, []);

  const showMenu = useCallback(() => {
    showBubble({
      id: NEKO_MENU_BUBBLE_ID,
      source: 'menu',
      title: '¿Cómo quieres hablarme?',
      text: 'Escríbeme, mándame un audio o llámame.',
      pose: 'talking',
      priority: 'normal',
      durationMs: Infinity,
    });
  }, [showBubble]);

  /* ───────────── Consejos de /habit ───────────── */

  const refreshHabit = useCallback(() => {
    getHabitHome()
      .then(setHabit)
      .catch(() => {
        /* sin aviso si falla: Neko sigue con sus consejos propios */
      });
  }, []);

  useEffect(() => {
    refreshHabit();
  }, [pathname, refreshHabit]);

  useEffect(() => {
    const offDrafts = onAppEvent(DRAFTS_CHANGED_EVENT, refreshHabit);
    const offOk = onAppEvent(NEKO_OK_EVENT, refreshHabit);
    return () => {
      offDrafts();
      offOk();
    };
  }, [refreshHabit]);

  const hideHabitTip = useCallback(
    async (key: string) => {
      setHiddenTips((h) => [...h, key]);
      try {
        await dismissTip(key);
        refreshHabit();
      } catch {
        setHiddenTips((h) => h.filter((k) => k !== key));
      }
    },
    [refreshHabit],
  );

  const dismissBubble = useCallback(
    (reason: BubbleCloseReason = 'close') => {
      const current = bubbleRef.current;
      if (!current) return;
      setBubble(null);
      current.onClose?.(reason);
      // Cerrar un consejo de /habit con la X = no volver a insistir (como en la campanita)
      if (reason === 'close' && current.dismissKey) void hideHabitTip(current.dismissKey);
    },
    [hideHabitTip],
  );

  // El menú es de la pantalla donde lo abriste: al cambiar de pantalla se cierra
  useEffect(() => {
    if (bubbleRef.current?.source === 'menu') dismissBubble('replaced');
  }, [pathname, dismissBubble]);

  const visibleHabit = useMemo(
    () =>
      habit
        ? {
            ...habit,
            tips: habit.tips.filter((t) => !hiddenTips.includes(t.key)),
          }
        : null,
    [habit, hiddenTips],
  );

  const toggleMuteTips = useCallback(() => {
    setTipsMuted((prev) => {
      const next = !prev;
      (next ? AsyncStorage.setItem(MASCOT_STORAGE.muted, '1') : AsyncStorage.removeItem(MASCOT_STORAGE.muted)).catch(
        () => undefined,
      );
      return next;
    });
  }, []);

  const openVoiceNote = useCallback(() => {
    if (bubbleRef.current?.source === 'menu') dismissBubble('cta');
    setVoiceNoteOpen(true);
  }, [dismissBubble]);
  const closeVoiceNote = useCallback(() => setVoiceNoteOpen(false), []);

  const value = useMemo<NekoMascotContextValue>(
    () => ({
      pose,
      setTemporaryPose,
      bubble,
      showBubble,
      dismissBubble,
      showMenu,
      voiceNoteOpen,
      openVoiceNote,
      closeVoiceNote,
      tipsMuted,
      toggleMuteTips,
      reportActivity,
      habit: visibleHabit,
      refreshHabit,
      hideHabitTip,
      pageMessages,
      unseenPageMessages,
      setPageMessages,
      markPageMessageSeen,
    }),
    [
      pose,
      setTemporaryPose,
      bubble,
      showBubble,
      dismissBubble,
      showMenu,
      voiceNoteOpen,
      openVoiceNote,
      closeVoiceNote,
      tipsMuted,
      toggleMuteTips,
      reportActivity,
      visibleHabit,
      refreshHabit,
      hideHabitTip,
      pageMessages,
      unseenPageMessages,
      setPageMessages,
      markPageMessageSeen,
    ],
  );

  return <NekoMascotContext.Provider value={value}>{children}</NekoMascotContext.Provider>;
}

export function useNekoMascot(): NekoMascotContextValue {
  const ctx = useContext(NekoMascotContext);
  if (!ctx) throw new Error('useNekoMascot debe usarse dentro de NekoMascotProvider');
  return ctx;
}

/** Igual que useNekoMascot, pero devuelve null fuera del layout con sesión (en vez de fallar). */
export function useOptionalNekoMascot(): NekoMascotContextValue | null {
  return useContext(NekoMascotContext);
}

/**
 * Informa a Neko una actividad (ej. la nota de voz grabando → "listening"). Fuera del layout con sesión no hace nada.
 */
export function useReportNekoActivity(source: string, pose: ActivityPose | null) {
  const report = useContext(NekoMascotContext)?.reportActivity;
  useEffect(() => {
    if (!report) return;
    report(source, pose);
  }, [report, source, pose]);
  useEffect(() => {
    if (!report) return;
    return () => report(source, null);
  }, [report, source]);
}

/**
 * Publica lo que Neko opina de la pantalla (lo dice el asistente flotante). Acepta uno o varios mensajes; cada
 * publicador usa su propia `source` para no pisar a los otros. Se borran al salir de la pantalla.
 * Fuera del layout con sesión no hace nada.
 */
export function usePublishNekoMessage(message: NekoPageMessage | NekoPageMessage[] | null, source = 'page') {
  const set = useContext(NekoMascotContext)?.setPageMessages;
  const list = message == null ? [] : Array.isArray(message) ? message : [message];
  // Los callbacks de los botones cambian en cada render: se guardan en un ref para no republicar por eso
  const callbacks = useRef<Record<string, (() => void) | undefined>>({});
  for (const m of list) callbacks.current[m.id] = m.onCtaPress;

  const key = JSON.stringify(
    list.map((m) => [m.id, m.text, m.title, m.tone, m.ctaLabel, !!m.onCtaPress, m.points, m.order]),
  );
  const listRef = useRef(list);
  listRef.current = list;

  useEffect(() => {
    if (!set) return;
    const current = listRef.current;
    set(
      source,
      current.length
        ? current.map((m) => ({
            ...m,
            onCtaPress: m.onCtaPress ? () => callbacks.current[m.id]?.() : undefined,
          }))
        : null,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set, source, key]);

  useEffect(() => {
    if (!set) return;
    return () => set(source, null);
  }, [set, source]);
}
