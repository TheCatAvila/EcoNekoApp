import { appendFile, request, requestForm, type PickedFile } from '../lib/apiClient';
import { notifyDraftsChanged } from './aiDraftsService';
import { notifyNekoOk } from '../lib/nekoEvents';
import { emitAppEvent } from '../lib/events';

/*
 * Documentos para NekoAI (etapa 3): estados de cuenta, cartolas, boletas, liquidaciones.
 *   POST   /AiDocuments                (multipart "file") → se sube, aún no se lee
 *   POST   /AiChat/ask { attachmentIds }                  → se lee y NekoAI responde con los borradores
 *   GET    /AiDocuments?scope=resumable|recent            → a medias / esperando respuesta
 *   POST   /AiDocuments/{id}/process { accountId? | createNew? } → retomar, responder o cambiar la cuenta
 *   DELETE /AiDocuments/{id}
 */

export type DocumentStatus = 'pending' | 'processing' | 'completed' | 'needs_input' | 'failed';

export interface DocumentOption {
  id: number;
  name: string;
  detail?: string | null;
}

export interface DocumentResult {
  status: DocumentStatus;
  documentType?: string | null;
  documentLabel?: string | null;
  summary?: string | null;
  message?: string | null;
  draftIds: number[];
  question?: string | null;
  options: DocumentOption[];
  canCreateNew: boolean;
  error?: string | null;
}

export interface AiDocument {
  id: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  status: DocumentStatus;
  documentType?: string | null;
  summary?: string | null;
  conversationId?: number | null;
  createdAt: string;
  result?: DocumentResult | null;
  error?: string | null;
}

export interface MessageAttachment {
  documentId: number;
  fileName: string;
  status: DocumentStatus;
}

export interface DocumentChoice {
  accountId?: number | null;
  createNew?: boolean;
}

export const MAX_ATTACHMENTS = 3;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
/** Tipos que se pueden elegir en el selector de archivos del teléfono. */
export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/*',
  'text/csv',
  'text/comma-separated-values',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
];

/** Se emite cuando cambia un documento que espera respuesta (la bandeja se recarga). */
export const DOCUMENTS_CHANGED_EVENT = 'econeko:documents-changed';
export const notifyDocumentsChanged = () => emitAppEvent(DOCUMENTS_CHANGED_EVENT);

export function uploadDocument(file: PickedFile): Promise<AiDocument> {
  const form = new FormData();
  appendFile(form, 'file', file);
  return requestForm<AiDocument>('/AiDocuments', form);
}

export const getResumableDocuments = async (): Promise<AiDocument[]> =>
  (await request<AiDocument[]>('/AiDocuments?scope=resumable', { auth: true })) ?? [];

export async function processDocument(id: number, choice?: DocumentChoice): Promise<AiDocument> {
  const doc = await request<AiDocument>(`/AiDocuments/${id}/process`, {
    method: 'POST',
    body: choice ?? {},
    auth: true,
  });
  if (doc.result?.draftIds?.length) {
    notifyDraftsChanged();
    notifyNekoOk();
  }
  notifyDocumentsChanged();
  return doc;
}

export async function deleteDocument(id: number): Promise<void> {
  await request<boolean>(`/AiDocuments/${id}`, { method: 'DELETE', auth: true });
  notifyDocumentsChanged();
}

/** "1,2 MB" / "350 KB" */
export const formatFileSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/**
 * Retoma los documentos que quedaron a medias (ej: se cerró la app mientras NekoAI leía).
 * Uno a la vez; los que esperan respuesta no se tocan (se ven en la bandeja).
 * Devuelve cuántos terminaron con borradores.
 */
let resumeRunning = false;
export async function resumePendingDocuments(): Promise<number> {
  if (resumeRunning) return 0;
  resumeRunning = true;
  let withDrafts = 0;
  try {
    const docs = await getResumableDocuments();
    for (const doc of docs.filter((d) => d.status === 'pending' || d.status === 'processing')) {
      try {
        const processed = await processDocument(doc.id);
        if (processed.result?.draftIds?.length) withDrafts++;
      } catch {
        /* se reintenta la próxima vez que entre */
      }
    }
  } finally {
    resumeRunning = false;
  }
  return withDrafts;
}
