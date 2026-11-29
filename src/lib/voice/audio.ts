// src/lib/voice/audio.ts
/*
 * Audio de la llamada con NekoAI (equivale a src/lib/voice/audio.ts de la web).
 *   Micrófono → PCM 16 bits, 16 kHz, mono, en trozos de ~100 ms (lo que pide Gemini Live).
 *   Parlante  ← PCM 16 bits, 24 kHz, mono, que llega en trozos y se reproduce en orden.
 *
 * En la web se usa Web Audio del navegador; aquí, react-native-audio-api (misma API de Web Audio,
 * con módulo nativo). Por eso la llamada NO funciona en Expo Go: necesita el development build.
 */
import { PermissionsAndroid, Platform } from 'react-native';
import { AudioContext, AudioRecorder } from 'react-native-audio-api';

export const MIC_SAMPLE_RATE = 16_000;
export const SPEAKER_SAMPLE_RATE = 24_000;
const CHUNK_SAMPLES = MIC_SAMPLE_RATE / 10; // 100 ms

/** Pide el permiso del micrófono. Devuelve false si el usuario lo niega. */
export async function requestMicrophonePermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true; // iOS lo pide solo al empezar a grabar (Info.plist)
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: 'Micrófono para NekoAI',
    message: 'Para hablar con NekoAI necesito usar tu micrófono durante la llamada.',
    buttonPositive: 'Permitir',
    buttonNegative: 'Ahora no',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/** Float32 [-1, 1] a la frecuencia del dispositivo → Int16 a 16 kHz (promediando muestras). */
function toPcm16k(input: Float32Array, inputRate: number): Int16Array {
  if (inputRate === MIC_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputRate / MIC_SAMPLE_RATE;
  const outLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const s = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export class MicrophoneStream {
  private recorder: AudioRecorder | null = null;
  private muted = false;
  private stopped = false;
  /** Muestras pendientes hasta juntar un trozo de 100 ms. */
  private pending = new Int16Array(0);

  async start(onChunk: (pcm: ArrayBuffer) => void, onLevel?: (rms: number) => void): Promise<void> {
    const granted = await requestMicrophonePermission();
    if (!granted) {
      const error = new Error('Permiso de micrófono denegado');
      error.name = 'NotAllowedError';
      throw error;
    }
    if (this.stopped) throw Object.assign(new Error('La llamada terminó'), { name: 'AbortError' });

    const recorder = new AudioRecorder();
    this.recorder = recorder;

    // Preferencias: el dispositivo puede entregar otra frecuencia; se convierte a 16 kHz igual
    recorder.onAudioReady({ sampleRate: MIC_SAMPLE_RATE, bufferLength: CHUNK_SAMPLES, channelCount: 1 }, (event) => {
      if (this.stopped) return;
      const buffer = event.buffer;
      const channel = buffer.getChannelData(0);

      let sumSquares = 0;
      for (let i = 0; i < channel.length; i++) sumSquares += channel[i] * channel[i];
      const rms = channel.length ? Math.sqrt(sumSquares / channel.length) : 0;

      if (this.muted) {
        onLevel?.(0);
        return;
      }
      onLevel?.(rms);

      const pcm = toPcm16k(channel, buffer.sampleRate);
      const merged = new Int16Array(this.pending.length + pcm.length);
      merged.set(this.pending);
      merged.set(pcm, this.pending.length);

      let offset = 0;
      while (merged.length - offset >= CHUNK_SAMPLES) {
        const chunk = merged.slice(offset, offset + CHUNK_SAMPLES);
        onChunk(chunk.buffer);
        offset += CHUNK_SAMPLES;
      }
      this.pending = merged.slice(offset);
    });

    recorder.start();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.pending = new Int16Array(0);
  }

  stop(): void {
    this.stopped = true;
    try {
      this.recorder?.clearOnAudioReady();
      if (this.recorder?.isRecording()) this.recorder.stop();
    } catch {
      /* ya estaba detenido */
    }
    this.recorder = null;
    this.pending = new Int16Array(0);
  }
}

/**
 * Reproduce el audio de NekoAI en orden y permite cortarlo al instante (interrupciones).
 * No depende del evento "ended" de cada trozo: sabe que está sonando comparando el reloj del
 * AudioContext con la hora en que termina lo programado.
 */
export class PcmPlayer {
  private context: AudioContext | null = null;
  private nextStartTime = 0;
  private sources: { stop: (when?: number) => void }[] = [];
  private watcher: ReturnType<typeof setInterval> | null = null;
  private playing = false;
  private drainWaiters: (() => void)[] = [];
  onPlayingChange?: (playing: boolean) => void;

  prepare(): void {
    if (this.context) return;
    this.context = new AudioContext({ sampleRate: SPEAKER_SAMPLE_RATE });
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  enqueue(pcm: ArrayBuffer): void {
    this.prepare();
    const context = this.context!;
    const samples = new Int16Array(pcm, 0, Math.floor(pcm.byteLength / 2));
    if (samples.length === 0) return;

    const floats = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) floats[i] = samples[i] / 0x8000;

    const buffer = context.createBuffer(1, floats.length, SPEAKER_SAMPLE_RATE);
    buffer.copyToChannel(floats, 0);

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);

    const now = context.currentTime;
    // Pequeño margen al empezar a hablar para que los primeros trozos no lleguen tarde
    const startAt = Math.max(now + (this.playing ? 0 : 0.08), this.nextStartTime);
    source.start(startAt);
    this.nextStartTime = startAt + floats.length / SPEAKER_SAMPLE_RATE;
    this.sources.push(source);

    if (!this.playing) this.setPlaying(true);
    this.ensureWatcher();
  }

  /** Corta todo lo que estaba en cola (el usuario habló encima). */
  flush(): void {
    for (const source of this.sources) {
      try {
        source.stop(0);
      } catch {
        /* ya terminó */
      }
    }
    this.sources = [];
    this.nextStartTime = 0;
    if (this.playing) this.setPlaying(false);
  }

  waitUntilDrained(maxMs = 15_000): Promise<void> {
    if (!this.playing) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, maxMs);
      this.drainWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  close(): void {
    this.flush();
    if (this.watcher) clearInterval(this.watcher);
    this.watcher = null;
    Promise.resolve(this.context?.close()).catch(() => undefined);
    this.context = null;
  }

  private ensureWatcher(): void {
    if (this.watcher) return;
    this.watcher = setInterval(() => {
      const context = this.context;
      if (!context || !this.playing) return;
      if (context.currentTime >= this.nextStartTime + 0.05) {
        this.sources = [];
        this.setPlaying(false);
      }
    }, 100);
  }

  private setPlaying(playing: boolean): void {
    this.playing = playing;
    this.onPlayingChange?.(playing);
    if (!playing) {
      const waiters = this.drainWaiters;
      this.drainWaiters = [];
      waiters.forEach((resolve) => resolve());
    }
  }
}
