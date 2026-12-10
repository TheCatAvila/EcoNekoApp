// src/lib/voice/voiceNote.ts
/*
 * Notas de voz del chat con NekoAI (estilo WhatsApp). Equivale a src/lib/voice/voiceNote.ts de la web.
 *
 * El micrófono ya entrega PCM 16 bits, 16 kHz, mono (MicrophoneStream de la llamada), así que solo hay que
 * ponerle la cabecera WAV. Se envía como multipart armado a mano: en React Native un FormData solo acepta
 * archivos por uri, y así no hace falta escribir el audio en el teléfono ni un módulo nativo nuevo.
 * Mantener alineado con VoiceNoteRules.cs en la API.
 */
export const VOICE_NOTE_MAX_SECONDS = 30;
/** Menos que esto es un toque accidental al micrófono. */
export const VOICE_NOTE_MIN_SECONDS = 0.8;
/**
 * Igual a MIC_SAMPLE_RATE de ./audio. No se importa desde ahí a propósito: ese módulo carga el audio
 * nativo y el chat no debe romperse si no está (Expo Go); el hook lo carga recién al grabar.
 */
export const VOICE_NOTE_SAMPLE_RATE = 16_000;

/** "0:07", "0:30". */
export const formatVoiceDuration = (seconds: number) => {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

/** Escribe texto ASCII (cabeceras) en bytes. */
const asciiBytes = (text: string) => {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
};

/** WAV PCM 16 bits mono a partir de las muestras del micrófono. */
export function encodeWavPcm16(samples: Int16Array, sampleRate = VOICE_NOTE_SAMPLE_RATE): Uint8Array {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  bytes.set(asciiBytes('RIFF'), 0);
  view.setUint32(4, 36 + dataSize, true);
  bytes.set(asciiBytes('WAVE'), 8);
  bytes.set(asciiBytes('fmt '), 12);
  view.setUint32(16, 16, true); // tamaño del chunk fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // bytes por segundo
  view.setUint16(32, 2, true); // bytes por muestra
  view.setUint16(34, 16, true); // bits por muestra
  bytes.set(asciiBytes('data'), 36);
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return bytes;
}

/** Une los trozos que entrega el micrófono (100 ms cada uno), sin pasar del máximo permitido. */
export function joinChunks(chunks: Int16Array[], maxSeconds = VOICE_NOTE_MAX_SECONDS): Int16Array {
  const maxSamples = Math.round(maxSeconds * VOICE_NOTE_SAMPLE_RATE);
  const total = Math.min(
    chunks.reduce((sum, c) => sum + c.length, 0),
    maxSamples,
  );
  const out = new Int16Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    if (offset >= total) break;
    const part = chunk.subarray(0, Math.min(chunk.length, total - offset));
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/**
 * Cuerpo multipart/form-data armado a mano: campos de texto + un archivo.
 * Devuelve los bytes y el Content-Type con su boundary.
 */
export function buildMultipartBody(
  fields: Record<string, string>,
  file: { field: string; fileName: string; contentType: string; data: Uint8Array },
): { body: ArrayBuffer; contentType: string } {
  const boundary = `----EcoNekoVoiceNote${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
  const parts: Uint8Array[] = [];

  for (const [name, value] of Object.entries(fields)) {
    parts.push(asciiBytes(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  }
  parts.push(
    asciiBytes(
      `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.fileName}"\r\n` +
        `Content-Type: ${file.contentType}\r\n\r\n`,
    ),
  );
  parts.push(file.data);
  parts.push(asciiBytes(`\r\n--${boundary}--\r\n`));

  const size = parts.reduce((sum, p) => sum + p.length, 0);
  const body = new Uint8Array(size);
  let offset = 0;
  for (const p of parts) {
    body.set(p, offset);
    offset += p.length;
  }
  return { body: body.buffer, contentType: `multipart/form-data; boundary=${boundary}` };
}
