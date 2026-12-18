// src/hooks/useVoiceCall.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import { MicrophoneStream, PcmPlayer } from '../lib/voice/audio';
import {
  openVoiceSocket,
  type VoiceClientMessage,
  type VoiceEndReason,
  type VoiceServerMessage,
} from '../services/voiceService';
import { API_ERROR_CODES, CREDITS_CHANGED_EVENT } from '../lib/apiClient';
import { emitAppEvent } from '../lib/events';
import type { AiDraft } from '../services/aiDraftsService';
import type { AiUiCard } from '../services/chatService';

/*
 * Estado de una llamada con NekoAI (port de la web): conexión, micrófono, audio de respuesta,
 * transcripción en vivo y borradores creados. La lógica de NekoAI vive en el backend.
 *
 * Diferencia con la web: en el teléfono el parlante queda muy cerca del micrófono y la cancelación
 * de eco depende del equipo. Para que NekoAI no se interrumpa con su propia voz, mientras habla
 * no se envía el micrófono (modo "uno a la vez"). Para cortarlo, se toca el gato (interrupt).
 */

export type VoiceCallStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'ending'
  | 'ended'
  | 'error';

export interface TranscriptLine {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  /** El turno ya terminó (no se le agregará más texto). */
  done: boolean;
}

export interface VoiceCallSummary {
  conversationId: number | null;
  reason: VoiceEndReason;
  drafts: AiDraft[];
  /** Tarjetas que NekoAI dejó en pantalla durante la llamada (p. ej. datos de transferencia). */
  cards: AiUiCard[];
  seconds: number;
}

const MAX_LINES = 30;
const SUMMARY_TIMEOUT_MS = 6_000;
/** Después de que NekoAI deja de hablar, se espera un poco antes de volver a enviar el micrófono (eco). */
const ECHO_TAIL_MS = 350;

function micErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError')
    return 'Necesito permiso para usar tu micrófono. Actívalo en Ajustes > Apps > EcoNeko > Permisos y vuelve a llamar.';
  return 'No pude acceder al micrófono. Revisa que otra app no lo esté usando.';
}

export function useVoiceCall() {
  const [status, setStatus] = useState<VoiceCallStatus>('idle');
  const [muted, setMuted] = useState(false);
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [toolName, setToolName] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [cards, setCards] = useState<AiUiCard[]>([]);
  const [summary, setSummary] = useState<VoiceCallSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  /** La llamada no pudo empezar porque no quedan créditos hoy (la pantalla ofrece ver los planes). */
  const [creditsExhausted, setCreditsExhausted] = useState(false);
  /** Duración máxima que informó la API al conectar y si el límite son los créditos (y no el tiempo máximo). */
  const [callLimit, setCallLimit] = useState<{ maxSeconds: number; limitedByCredits: boolean } | null>(null);
  /** La API avisó que los créditos se acaban en alrededor de un minuto. */
  const [creditsEnding, setCreditsEnding] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<MicrophoneStream | null>(null);
  const playerRef = useRef<PcmPlayer | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const summaryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** Momento en que NekoAI dejó de hablar (para no reenviarle su propio eco). */
  const lastSpeakingAtRef = useRef(0);
  /** Se tocó "interrumpir": se descarta el audio que siga llegando de esa respuesta. */
  const ignoreAudioRef = useRef(false);
  const lineIdRef = useRef(0);
  const mutedRef = useRef(false);
  const endingRef = useRef(false);
  const finishedRef = useRef(false);
  const toolRef = useRef<string | null>(null);
  const draftsRef = useRef<AiDraft[]>([]);
  const cardsRef = useRef<AiUiCard[]>([]);
  /** Gemini ya está listo: recién ahí se envía el audio del micrófono. */
  const readyRef = useRef(false);
  /** Cada llamada tiene su número: las respuestas tardías de un intento anterior se ignoran. */
  const attemptRef = useRef(0);
  /** Hay una llamada en curso (conectando o hablando). */
  const activeRef = useRef(false);

  // ------------------------------------------------------------------ helpers

  const send = useCallback((message: VoiceClientMessage) => {
    const ws = wsRef.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
  }, []);

  /** Estado visible según lo que pasa: hablando, revisando datos o escuchando. */
  const refreshActiveStatus = useCallback(() => {
    if (endingRef.current || finishedRef.current) return;
    if (playerRef.current?.isPlaying) setStatus('speaking');
    else if (toolRef.current) setStatus('thinking');
    else setStatus('listening');
  }, []);

  const stopAudio = useCallback(() => {
    micRef.current?.stop();
    micRef.current = null;
    clearInterval(timerRef.current);
    setMicLevel(0);
  }, []);

  const secondsSoFar = () =>
    startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : 0;

  /** Cierra todo y deja la llamada como terminada (con o sin resumen del servidor). */
  const finish = useCallback(
    async (result: (Omit<VoiceCallSummary, 'seconds' | 'cards'> & { cards?: AiUiCard[] }) | null, failure?: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      activeRef.current = false;
      clearTimeout(summaryTimerRef.current);
      stopAudio();

      // Deja terminar la despedida de NekoAI antes de mostrar el resumen
      if (!failure) await playerRef.current?.waitUntilDrained(8_000);
      playerRef.current?.close();
      playerRef.current = null;

      const ws = wsRef.current;
      wsRef.current = null;
      if (ws && ws.readyState <= WebSocket.OPEN) ws.close(1000, 'fin');

      setToolName(null);
      toolRef.current = null;
      setLines((prev) => prev.map((l) => ({ ...l, done: true })));
      // La llamada pudo gastar créditos: la barra se actualiza
      emitAppEvent(CREDITS_CHANGED_EVENT);

      if (failure && !result) {
        setError(failure);
        setStatus('error');
        return;
      }

      if (failure) setError(failure);
      setSummary({
        conversationId: result?.conversationId ?? null,
        reason: result?.reason ?? 'disconnected',
        drafts: result?.drafts ?? draftsRef.current,
        cards: result?.cards?.length ? result.cards : cardsRef.current,
        seconds: secondsSoFar(),
      });
      setStatus('ended');
    },
    [stopAudio],
  );

  const appendTranscript = useCallback((role: 'user' | 'assistant', text: string) => {
    setLines((prev) => {
      // Las transcripciones del usuario y de NekoAI pueden llegar intercaladas: cada trozo va a la línea
      // abierta de su rol (las líneas se cierran al terminar o interrumpirse el turno)
      const openIndex = prev.findLastIndex((l) => l.role === role && !l.done);
      if (openIndex >= 0) {
        const line = prev[openIndex];
        return prev.map((l, i) => (i === openIndex ? { ...line, text: line.text + text } : l));
      }
      return [...prev, { id: ++lineIdRef.current, role, text: text.trimStart(), done: false }].slice(-MAX_LINES);
    });
  }, []);

  // ------------------------------------------------------------------ mensajes del servidor

  const handleServerMessage = useCallback(
    (message: VoiceServerMessage) => {
      switch (message.type) {
        case 'ready':
          setCallLimit({ maxSeconds: message.maxSeconds, limitedByCredits: !!message.limitedByCredits });
          readyRef.current = true;
          startedAtRef.current = Date.now();
          timerRef.current = setInterval(() => setElapsed(secondsSoFar()), 1000);
          refreshActiveStatus();
          break;

        case 'transcript':
          if (message.role === 'assistant' && toolRef.current) {
            toolRef.current = null;
            setToolName(null);
          }
          appendTranscript(message.role, message.text);
          break;

        case 'tool':
          toolRef.current = message.name;
          setToolName(message.name);
          refreshActiveStatus();
          break;

        case 'drafts':
          draftsRef.current = [...draftsRef.current, ...message.drafts];
          setDrafts(draftsRef.current);
          break;
        case 'cards':
          cardsRef.current = [...cardsRef.current, ...message.cards];
          setCards(cardsRef.current);
          break;

        case 'interrupted':
          ignoreAudioRef.current = false;
          playerRef.current?.flush();
          setLines((prev) => prev.map((l) => (l.role === 'assistant' && !l.done ? { ...l, text: `${l.text}…`, done: true } : l)));
          refreshActiveStatus();
          break;

        case 'turn_complete':
          ignoreAudioRef.current = false;
          toolRef.current = null;
          setToolName(null);
          setLines((prev) => prev.map((l) => (l.done ? l : { ...l, done: true })));
          refreshActiveStatus();
          break;

        case 'ending':
          // Por créditos se muestra un aviso grande en la pantalla (creditsEnding); por tiempo, el texto chico
          if (message.reason === 'credits' || message.reason === 'plan') setCreditsEnding(true);
          else setWarning(`La llamada se cortará en ${message.secondsLeft} segundos.`);
          break;

        case 'hangup':
          // NekoAI se despidió (o se cumplió el tiempo): se deja de escuchar y se espera el resumen
          endingRef.current = true;
          stopAudio();
          setStatus('ending');
          if (message.reason === 'time') setWarning('Se cumplió el tiempo máximo de la llamada.');
          if (message.reason === 'credits') setWarning('Se acabaron los créditos de hoy para la llamada.');
          if (message.reason === 'plan') setWarning('Terminó tu llamada del plan Gratis.');
          break;

        case 'error':
          if (message.code === API_ERROR_CODES.CreditsExhausted || message.code === API_ERROR_CODES.PlanLimitReached) {
            // No alcanza ni para un minuto (o Gratis ya usó su llamada de la semana): no se llega a conectar
            setCreditsExhausted(true);
            finish(null, message.message);
            break;
          }
          setError(message.message);
          break;

        case 'summary':
          finish({ conversationId: message.conversationId, reason: message.reason, drafts: message.drafts, cards: message.cards });
          break;
      }
    },
    [appendTranscript, finish, refreshActiveStatus, send, stopAudio],
  );

  // ------------------------------------------------------------------ acciones

  const start = useCallback(() => {
    if (activeRef.current) return;
    activeRef.current = true;

    // Estado limpio
    setCreditsExhausted(false);
    const attempt = ++attemptRef.current;
    finishedRef.current = false;
    endingRef.current = false;
    readyRef.current = false;
    mutedRef.current = false;
    toolRef.current = null;
    draftsRef.current = [];
    cardsRef.current = [];
    startedAtRef.current = null;
    setMuted(false);
    setLines([]);
    setDrafts([]);
    setCards([]);
    setSummary(null);
    setError(null);
    setWarning(null);
    setToolName(null);
    setElapsed(0);
    setCallLimit(null);
    setCreditsEnding(false);
    setStatus('connecting');

    ignoreAudioRef.current = false;
    lastSpeakingAtRef.current = 0;
    const mic = new MicrophoneStream();
    const player = new PcmPlayer();
    player.prepare();
    player.onPlayingChange = (playing) => {
      if (!playing) lastSpeakingAtRef.current = Date.now();
      refreshActiveStatus();
    };
    micRef.current = mic;
    playerRef.current = player;

    const openSocket = async () => {
      if (attempt !== attemptRef.current || finishedRef.current) return;
      let ws: WebSocket;
      try {
        ws = await openVoiceSocket();
      } catch {
        finish(null, 'No pude conectar con NekoAI.');
        return;
      }
      if (attempt !== attemptRef.current || finishedRef.current) {
        ws.close();
        return;
      }
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onmessage = (event: MessageEvent) => {
        if (wsRef.current !== ws) return;
        if (event.data instanceof ArrayBuffer) {
          // Después de colgar (o de interrumpir) no se reproduce nada más de esa respuesta
          if (!endingRef.current && !ignoreAudioRef.current) playerRef.current?.enqueue(event.data);
          return;
        }
        try {
          handleServerMessage(JSON.parse(event.data as string) as VoiceServerMessage);
        } catch {
          /* mensaje desconocido: se ignora */
        }
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return;
        // Se cerró sin resumen: antes de empezar es un error de conexión; durante la llamada, un corte
        if (startedAtRef.current === null)
          finish(null, 'No pude conectar con NekoAI. Revisa tu conexión e inténtalo de nuevo.');
        else finish({ conversationId: null, reason: 'disconnected', drafts: draftsRef.current }, 'Se cortó la llamada.');
      };
    };

    // Primero el permiso del micrófono (si lo niega, no se abre la sesión con NekoAI); después la conexión
    mic
      .start(
        (pcm) => {
          const ws = wsRef.current;
          if (!readyRef.current || mutedRef.current || ws?.readyState !== WebSocket.OPEN) return;
          // Uno a la vez: mientras NekoAI habla (y un instante después) no se envía su propio eco
          const player = playerRef.current;
          if (player?.isPlaying || Date.now() - lastSpeakingAtRef.current < ECHO_TAIL_MS) return;
          ws.send(pcm);
        },
        (rms) => setMicLevel(rms),
      )
      .then(() => openSocket())
      .catch((err) => {
        if (attempt === attemptRef.current) finish(null, micErrorMessage(err));
      });
  }, [finish, handleServerMessage, refreshActiveStatus]);

  const hangUp = useCallback(() => {
    if (finishedRef.current || status === 'idle') return;
    endingRef.current = true;
    send({ type: 'end' });
    stopAudio();
    playerRef.current?.flush();
    setStatus('ending');
    // Si el servidor no alcanza a mandar el resumen, se cierra igual
    clearTimeout(summaryTimerRef.current);
    summaryTimerRef.current = setTimeout(
      () => finish({ conversationId: null, reason: 'user', drafts: draftsRef.current }),
      SUMMARY_TIMEOUT_MS,
    );
  }, [finish, send, status, stopAudio]);

  /** Tocar el gato mientras habla: se calla al tiro y vuelve a escuchar. */
  const interrupt = useCallback(() => {
    const player = playerRef.current;
    if (!player?.isPlaying) return;
    ignoreAudioRef.current = true;
    player.flush();
    lastSpeakingAtRef.current = 0;
    refreshActiveStatus();
  }, [refreshActiveStatus]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    micRef.current?.setMuted(next);
    if (next) send({ type: 'audio_end' });
  }, [send]);

  /** Un borrador del resumen cambió (confirmado o descartado). */
  const updateSummaryDraft = useCallback((updated: AiDraft) => {
    setSummary((prev) =>
      prev ? { ...prev, drafts: prev.drafts.map((d) => (d.id === updated.id ? updated : d)) } : prev,
    );
  }, []);

  const replaceSummaryDraft = useCallback((oldId: number, replacements: AiDraft[]) => {
    setSummary((prev) =>
      prev ? { ...prev, drafts: prev.drafts.flatMap((d) => (d.id === oldId ? replacements : [d])) } : prev,
    );
  }, []);

  // Al desmontar (cerrar la pantalla de llamada) se corta todo
  useEffect(
    () => () => {
      attemptRef.current++;
      finishedRef.current = true;
      activeRef.current = false;
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'end' } as VoiceClientMessage));
        ws.close(1000, 'fin');
      } else if (ws?.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
      micRef.current?.stop();
      playerRef.current?.close();
      clearInterval(timerRef.current);
      clearTimeout(summaryTimerRef.current);
    },
    [],
  );

  /** Segundos de llamada que quedan por créditos (null si el límite es el tiempo máximo o aún no conecta). */
  const creditsSecondsLeft = callLimit?.limitedByCredits ? Math.max(0, callLimit.maxSeconds - elapsed) : null;

  return {
    status,
    muted,
    lines,
    toolName,
    drafts,
    cards,
    summary,
    error,
    warning,
    elapsed,
    micLevel,
    creditsExhausted,
    /** Queda alrededor de un minuto de créditos: la pantalla lo avisa para que no se corte de golpe. */
    nearCreditsLimit: creditsEnding || (creditsSecondsLeft !== null && creditsSecondsLeft <= 60),
    start,
    hangUp,
    interrupt,
    toggleMute,
    updateSummaryDraft,
    replaceSummaryDraft,
  };
}
