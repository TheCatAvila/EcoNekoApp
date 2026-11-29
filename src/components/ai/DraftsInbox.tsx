import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, View } from 'react-native';
import { Inbox, Phone, Sparkles } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import DraftQuickCard from './DraftQuickCard';
import { getDrafts, getPendingDraftsCount, onDraftsChanged, type AiDraft } from '../../services/aiDraftsService';
import { colors } from '../ui/theme';

/*
 * Bandeja de borradores (equivale a DraftsInbox + el aviso del navbar en la web).
 * Se abre sola una vez por sesión de la app si hay pendientes ("la próxima vez que entres a la app"),
 * desde el aviso del inicio y con openDraftsInbox().
 */

type Listener = () => void;
const openListeners = new Set<Listener>();
let autoShown = false;

/** Abre la bandeja desde cualquier pantalla. */
export const openDraftsInbox = () => openListeners.forEach((listener) => listener());

/** La pantalla de la llamada ya mostró sus borradores: no se vuelve a abrir sola en esta sesión. */
export const markDraftsInboxShown = () => {
  autoShown = true;
};

/** Cantidad de borradores pendientes, siempre al día (al confirmar, al volver a la app, al cortar). */
export function usePendingDraftsCount() {
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    getPendingDraftsCount()
      .then(setCount)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
    const offDrafts = onDraftsChanged(refresh);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      offDrafts();
      appState.remove();
    };
  }, [refresh]);

  return { count, refresh };
}

/** Va una sola vez en el layout de la app (con sesión). */
export default function DraftsInbox() {
  const [open, setOpen] = useState(false);
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { count } = usePendingDraftsCount();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDrafts(await getDrafts('pending'));
    } catch {
      setError('No pudimos cargar tus borradores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const listener = () => setOpen(true);
    openListeners.add(listener);
    return () => {
      openListeners.delete(listener);
    };
  }, []);

  // "La próxima vez que entre a la app": se abre sola una vez por sesión si hay pendientes
  useEffect(() => {
    if (count > 0 && !autoShown) {
      autoShown = true;
      setOpen(true);
    }
  }, [count]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const handleChange = (updated: AiDraft) => setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));

  const voiceDrafts = drafts.filter((d) => d.source === 'voice');
  const otherDrafts = drafts.filter((d) => d.source !== 'voice');
  const pending = drafts.filter((d) => d.status === 'pending').length;

  return (
    <ModalSheet open={open} onClose={() => setOpen(false)}>
      <View className="mb-1 flex-row items-center gap-3 pr-8">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-amber-100">
          <Inbox size={20} color={colors.amber500} />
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
        ) : drafts.length === 0 ? (
          <View className="items-center py-8">
            <Sparkles size={32} color={colors.amber400} />
            <Text className="mt-3 text-sm font-bold text-neutral-700">No tienes borradores pendientes</Text>
            <Text className="mt-1 text-center text-xs text-neutral-500">
              Llama a NekoAI y dile lo que compraste: te deja el borrador listo.
            </Text>
          </View>
        ) : (
          <>
            {voiceDrafts.length > 0 && (
              <View className="flex-row items-center gap-1.5 pt-1">
                <Phone size={14} color={colors.neutral500} />
                <Text className="text-xs font-bold text-neutral-500">De tus llamadas con NekoAI</Text>
              </View>
            )}
            {voiceDrafts.map((draft) => (
              <DraftQuickCard key={draft.id} draft={draft} onChange={handleChange} />
            ))}
            {voiceDrafts.length > 0 && otherDrafts.length > 0 && (
              <Text className="pt-2 text-xs font-bold text-neutral-500">Del chat y tus documentos</Text>
            )}
            {otherDrafts.map((draft) => (
              <DraftQuickCard key={draft.id} draft={draft} onChange={handleChange} />
            ))}
            {pending === 0 && (
              <Text className="pt-2 text-center text-xs text-neutral-500">¡Listo! No te quedan borradores pendientes.</Text>
            )}
          </>
        )}
      </View>
    </ModalSheet>
  );
}
