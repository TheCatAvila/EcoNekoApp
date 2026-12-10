// src/hooks/useVoiceNoteRecorder.ts
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MicrophoneStream } from '../lib/voice/audio';
import {
  VOICE_NOTE_MAX_SECONDS,
  VOICE_NOTE_MIN_SECONDS,
  VOICE_NOTE_SAMPLE_RATE,
  encodeWavPcm16,
  joinChunks,
} from '../lib/voice/voiceNote';

/*
 * Grabación de una nota de voz (estilo WhatsApp). Equivale a src/hooks/useVoiceNoteRecorder.ts de la web:
 *   start() pide el micrófono y graba; stop() termina y entrega el WAV; cancel() lo descarta.
 *   Al llegar a VOICE_NOTE_MAX_SECONDS se detiene y se entrega solo.
 * Mientras graba expone los segundos y el nivel del micrófono (para dibujar las barras).
 *
 * En la web se graba con MediaRecorder y se convierte a WAV; aquí se reutiliza el micrófono de la
 * llamada (MicrophoneStream), que ya entrega PCM 16 kHz mono, así que solo falta la cabecera WAV.
 */

export type VoiceNoteRecorderState = 'idle' | 'starting' | 'recording' | 'processing';

/** Cantidad de barras del medidor. */
const LEVEL_BARS = 32;
const TICK_MS = 100;

interface Options {
  /** Recibe el WAV listo para enviar. */
  onComplete: (wav: Uint8Array, durationSeconds: number) => void;
}

const micErrorMessage = (err: unknown) => {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotAllowedError') return 'Permite el uso del micrófono en los ajustes del teléfono para enviar notas de voz.';
  return 'No se pudo usar el micrófono. Inténtalo de nuevo.';
};

export function useVoiceNoteRecorder({ onComplete }: Options) {
  const [state, setState] = useState<VoiceNoteRecorderState>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(LEVEL_BARS).fill(0));
  const [error, setError] = useState<string | null>(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const micRef = useRef<MicrophoneStream | null>(null);
  const chunksRef = useRef<Int16Array[]>([]);
  /** Último nivel del micrófono (llega cada ~100 ms); el reloj lo pasa a las barras. */
  const levelRef = useRef(0);
  const startedAtRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  /** true = lo que se grabe se descarta (cancelar o desmontar). */
  const discardRef = useRef(false);
  const stateRef = useRef<VoiceNoteRecorderState>('idle');
  stateRef.current = state;

  const releaseDevices = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = undefined;
    micRef.current?.stop();
    micRef.current = null;
  }, []);

  const resetMeter = () => {
    setElapsed(0);
    setLevels(Array(LEVEL_BARS).fill(0));
    levelRef.current = 0;
  };

  const stop = useCallback(() => {
    if (stateRef.current !== 'recording') return;
    releaseDevices();

    const chunks = chunksRef.current;
    chunksRef.current = [];
    const samples = joinChunks(chunks);
    // La duración real es la del audio capturado, no la del reloj
    const durationSeconds = samples.length / VOICE_NOTE_SAMPLE_RATE;

    if (durationSeconds < VOICE_NOTE_MIN_SECONDS) {
      setError('El audio quedó muy corto. Toca el micrófono, habla y luego envíalo.');
      setState('idle');
      resetMeter();
      return;
    }

    setState('processing');
    try {
      onCompleteRef.current(encodeWavPcm16(samples), durationSeconds);
    } catch {
      setError('No pudimos procesar el audio. Inténtalo de nuevo.');
    } finally {
      setState('idle');
      resetMeter();
    }
  }, [releaseDevices]);

  const cancel = useCallback(() => {
    discardRef.current = true;
    chunksRef.current = [];
    releaseDevices();
    setState('idle');
    resetMeter();
  }, [releaseDevices]);

  const start = useCallback(async () => {
    if (stateRef.current !== 'idle') return;
    setError(null);
    discardRef.current = false;
    chunksRef.current = [];
    setState('starting');

    let mic: MicrophoneStream;
    try {
      // Se carga recién aquí: sin el módulo nativo (Expo Go) el chat sigue funcionando
      const { MicrophoneStream: Mic } = await import('../lib/voice/audio');
      mic = new Mic();
    } catch {
      setError('Las notas de voz necesitan la app instalada (no funcionan en Expo Go).');
      setState('idle');
      return;
    }
    micRef.current = mic;

    try {
      await mic.start(
        (pcm) => {
          if (!discardRef.current) chunksRef.current.push(new Int16Array(pcm));
        },
        (rms) => {
          levelRef.current = rms;
        },
      );
    } catch (err) {
      if (micRef.current === mic) micRef.current = null;
      mic.stop();
      if (!discardRef.current) setError(micErrorMessage(err));
      setState('idle');
      return;
    }

    // Se canceló mientras se pedía el permiso
    if (discardRef.current || micRef.current !== mic) {
      mic.stop();
      return;
    }

    startedAtRef.current = Date.now();
    setState('recording');
    stateRef.current = 'recording';

    timerRef.current = setInterval(() => {
      const seconds = (Date.now() - startedAtRef.current) / 1000;
      setElapsed(seconds);
      // RMS de la voz ronda 0,02–0,3: se amplifica para que las barras se muevan
      const level = Math.min(1, levelRef.current * 4);
      setLevels((prev) => [...prev.slice(1), level]);

      if (seconds >= VOICE_NOTE_MAX_SECONDS) stop();
    }, TICK_MS);
  }, [stop]);

  // Al desmontar (salir del chat) se descarta lo que se estaba grabando
  useEffect(
    () => () => {
      discardRef.current = true;
      releaseDevices();
    },
    [releaseDevices],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    state,
    isActive: state !== 'idle',
    elapsed,
    remaining: Math.max(0, VOICE_NOTE_MAX_SECONDS - elapsed),
    levels,
    error,
    clearError,
    start,
    stop,
    cancel,
  };
}
