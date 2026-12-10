import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { Inbox, Phone } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { colors } from '../ui/theme';
import DraftCard from './DraftCard';
import DocumentQuestionCard from './DocumentQuestionCard';
import ConfirmAllDrafts from './ConfirmAllDrafts';
import { NekoIllustration } from '../brand/Brand';
import { DRAFTS_CHANGED_EVENT, getDrafts, getPendingDraftsCount, type AiDraft } from '../../services/aiDraftsService';
import {
  DOCUMENTS_CHANGED_EVENT,
  getResumableDocuments,
  resumePendingDocuments,
  type AiDocument,
} from '../../services/documentsService';
import { onAppEvent } from '../../lib/events';

/*
 * Bandeja de borradores (equivale a DraftsInbox + el aviso del navbar en la web): lo que NekoAI
 * dejó propuesto y el usuario aún no confirma, más los documentos que esperan una respuesta.
 * Se abre sola una vez por sesión de la app si hay pendientes ("la próxima vez que entres a la app"),
 * desde el aviso del inicio y con openDraftsInbox().
 */

type Listener = () => void;
const openListeners = new Set<Listener>();
let autoShown = false;
/** Se pidió abrir antes de que la bandeja estuviera montada (ej: tocar la notificación con la app cerrada). */
let pendingOpen = false;

/** Abre la bandeja desde cualquier pantalla (o apenas se monte, si aún no lo está). */
export const openDraftsInbox = () => {
  if (openListeners.size === 0) {
    pendingOpen = true;
    return;
  }
  openListeners.forEach((listener) => listener());
};

/** La pantalla de la llamada ya mostró sus borradores: no se vuelve a abrir sola en esta sesión. */
export const markDraftsInboxShown = () => {
  autoShown = true;
};

/**
 * Pendientes por revisar (borradores + documentos que esperan respuesta), siempre al día:
 * al confirmar, al responder un documento, al volver a la app y al cortar una llamada.
 */
export function usePendingDraftsCount() {
  const [drafts, setDrafts] = useState(0);
  const [waitingDocuments, setWaitingDocuments] = useState(0);

  const refreshDrafts = useCallback(() => {
    getPendingDraftsCount()
      .then(setDrafts)
      .catch(() => undefined);
  }, []);

  const refreshDocuments = useCallback(() => {
    getResumableDocuments()
      .then((docs) => setWaitingDocuments(docs.filter((d) => d.status === 'needs_input').length))
      .catch(() => undefined);
  }, []);

  const refresh = useCallback(() => {
    refreshDrafts();
    refreshDocuments();
  }, [refreshDrafts, refreshDocuments]);

  useEffect(() => {
    refresh();
    const offDrafts = onAppEvent(DRAFTS_CHANGED_EVENT, refreshDrafts);
    const offDocuments = onAppEvent(DOCUMENTS_CHANGED_EVENT, refreshDocuments);
    const appState = AppState.addEventListener('change', (state: string) => {
      if (state === 'active') refresh();
    });
    return () => {
      offDrafts();
      offDocuments();
      appState.remove();
    };
  }, [refresh, refreshDrafts, refreshDocuments]);

  return { count: drafts + waitingDocuments, refresh };
}

/** Va una sola vez en el layout de la app (con sesión). */
export default function DraftsInbox() {
  const [open, setOpen] = useState(false);
  /** Sube cada vez que se pide abrir: si ya estaba abierta, se recarga (ej: llegó otra nota de voz). */
  const [openRequest, setOpenRequest] = useState(0);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [questions, setQuestions] = useState<AiDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { count, refresh } = usePendingDraftsCount();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pending, docs] = await Promise.all([
        getDrafts('pending'),
        getResumableDocuments().catch(() => [] as AiDocument[]),
      ]);
      setDrafts(pending);
      setQuestions(docs.filter((d) => d.status === 'needs_input'));
    } catch {
      setError('No pudimos cargar tus borradores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const listener = () => {
      autoShown = true;
      setOpen(true);
      setOpenRequest((n) => n + 1);
    };
    openListeners.add(listener);
    if (pendingOpen) {
      pendingOpen = false;
      listener();
    }
    return () => {
      openListeners.delete(listener);
      // La bandeja solo se desmonta al cerrar sesión: el próximo ingreso la vuelve a mostrar si hay pendientes
      autoShown = false;
    };
  }, []);

  // Al entrar: se retoman los documentos que quedaron a medias (ej: se cerró la app mientras NekoAI leía).
  // Corre en segundo plano; sus borradores llegan a la bandeja.
  useEffect(() => {
    resumePendingDocuments()
      .catch(() => 0)
      .finally(refresh);
  }, [refresh]);

  // "La próxima vez que entre a la app": se abre sola una vez por sesión si hay pendientes
  useEffect(() => {
    if (count > 0 && !autoShown) {
      autoShown = true;
      setOpen(true);
    }
  }, [count]);

  useEffect(() => {
    if (open) load();
  }, [open, openRequest, load]);

  // Al confirmar o descartar, el borrador se queda visible con su nuevo estado hasta cerrar la bandeja
  const handleChange = (updated: AiDraft) => setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));

  // Cambio de cuenta de un documento: el borrador anterior se reemplaza por el nuevo
  const handleReplace = (oldId: number, replacements: AiDraft[]) =>
    setDrafts((prev) => prev.flatMap((d) => (d.id === oldId ? replacements : [d])));

  const pendingCount = drafts.filter((d) => d.status === 'pending').length;
  // Lo que se pidió por voz va primero: al volver a la app es lo que el usuario espera revisar
  const voiceDrafts = drafts.filter((d) => d.source === 'voice');
  const otherDrafts = drafts.filter((d) => d.source !== 'voice');

  return (
    <ModalSheet open={open} onClose={() => setOpen(false)}>
      <View className="mb-1 flex-row items-center gap-3 pr-8">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-amber-100">
          <Inbox size={20} color={colors.amber700} />
        </View>
        <View className="flex-1">
          <Text className="text-xl font-bold text-neutral-900">Borradores por confirmar</Text>
          <Text className="text-xs text-neutral-500">NekoAI los dejó listos. Nada se registra hasta que los confirmes.</Text>
        </View>
      </View>

      <View className="mt-6 gap-3">
        {loading ? (
          <View className="items-center py-10">
            <ActivityIndicator color={colors.neutral400} />
          </View>
        ) : error ? (
          <View className="items-center py-6">
            <Text className="mb-3 text-sm text-neutral-500">{error}</Text>
            <Pressable onPress={load}>
              <Text className="text-sm font-bold text-red-500">Reintentar</Text>
            </Pressable>
          </View>
        ) : drafts.length === 0 && questions.length === 0 ? (
          <View className="items-center py-6">
            <NekoIllustration name="ok" height={110} />
            <Text className="mt-3 text-sm font-bold text-neutral-700">No tienes borradores pendientes</Text>
            <Text className="mt-1 text-center text-xs text-neutral-500">
              Pídele a NekoAI que anote un gasto o adjúntale un estado de cuenta, una cartola o una boleta.
            </Text>
          </View>
        ) : (
          <>
            <ConfirmAllDrafts drafts={drafts} onUpdated={handleChange} />
            {questions.map((doc) => (
              <DocumentQuestionCard key={`doc-${doc.id}`} document={doc} onResolved={load} />
            ))}
            {voiceDrafts.length > 0 && (
              <View className="flex-row items-center gap-1.5 pt-1">
                <Phone size={14} color={colors.neutral500} />
                <Text className="text-xs font-bold text-neutral-500">De tus llamadas con NekoAI</Text>
              </View>
            )}
            {voiceDrafts.map((draft) => (
              <DraftCard key={draft.id} draft={draft} onChange={handleChange} onReplace={handleReplace} />
            ))}
            {voiceDrafts.length > 0 && (otherDrafts.length > 0 || questions.length > 0) && (
              <Text className="pt-2 text-xs font-bold text-neutral-500">Del chat y tus documentos</Text>
            )}
            {otherDrafts.map((draft) => (
              <DraftCard key={draft.id} draft={draft} onChange={handleChange} onReplace={handleReplace} />
            ))}
            {pendingCount === 0 && questions.length === 0 && (
              <Text className="pt-2 text-center text-xs text-neutral-500">¡Listo! No te quedan borradores pendientes.</Text>
            )}
          </>
        )}
      </View>
    </ModalSheet>
  );
}
