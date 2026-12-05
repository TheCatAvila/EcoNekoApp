import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Sparkles } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { ErrorNote } from '../ui/form';
import { colors } from '../ui/theme';
import DraftCard from '../ai/DraftCard';
import ConfirmAllDrafts from '../ai/ConfirmAllDrafts';
import { getErrorMessage } from '../../lib/apiClient';
import type { AiDraft } from '../../services/aiDraftsService';
import { detectSubscriptionsInHistory } from '../../services/subscriptionDetectionService';

interface Props {
  open: boolean;
  /** changed = se confirmó al menos una (para recargar los egresos fijos). */
  onClose: (changed: boolean) => void;
}

/**
 * "Detectar suscripciones": revisa los movimientos ya registrados y muestra un borrador de egreso fijo por cada
 * suscripción encontrada, para confirmarlos uno a uno o todos juntos. Los que no se confirmen quedan en la bandeja.
 */
export default function DetectSubscriptionsModal({ open, onClose }: Props) {
  const [drafts, setDrafts] = useState<AiDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requested = useRef(false);

  useEffect(() => {
    if (!open) {
      requested.current = false;
      return;
    }
    if (requested.current) return;
    requested.current = true;

    setLoading(true);
    setError(null);
    setDrafts([]);
    detectSubscriptionsInHistory()
      .then(setDrafts)
      .catch((err) => setError(getErrorMessage(err, 'No pudimos revisar tus movimientos. Inténtalo nuevamente.')))
      .finally(() => setLoading(false));
  }, [open]);

  const handleChange = (updated: AiDraft) => setDrafts((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
  const close = () => onClose(drafts.some((d) => d.status === 'confirmed'));
  const pending = drafts.filter((d) => d.status === 'pending').length;

  return (
    <ModalSheet open={open} onClose={close}>
      <View className="mb-1 flex-row items-center gap-2.5 pr-8">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-pink-100">
          <Sparkles size={16} color={colors.pink700} />
        </View>
        <Text className="text-xl font-bold text-neutral-900">Detectar suscripciones</Text>
      </View>
      <Text className="mb-5 text-sm text-neutral-500">
        Revisamos tus movimientos de los últimos meses: servicios conocidos (Netflix, Spotify, Smart Fit, tu plan del celular…)
        y cobros que se repiten cada mes. Cada una parte en su próximo cobro, así que lo que ya registraste no se duplica.
      </Text>

      {loading ? (
        <View className="items-center gap-3 py-10">
          <ActivityIndicator color={colors.neutral400} />
          <Text className="text-sm text-neutral-500">Revisando tus movimientos…</Text>
        </View>
      ) : error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : drafts.length === 0 ? (
        <View className="rounded-2xl border border-neutral-100 bg-neutral-50 p-5">
          <Text className="text-center text-sm text-neutral-600">
            No encontramos suscripciones nuevas. Si tienes una que no aparece, agrégala con "Nuevo egreso" o pídesela a NekoAI.
          </Text>
        </View>
      ) : (
        <View className="gap-3">
          <ConfirmAllDrafts drafts={drafts} onUpdated={handleChange} />
          {drafts.map((draft) => (
            <DraftCard key={draft.id} draft={draft} onChange={handleChange} />
          ))}
          {pending > 0 && (
            <Text className="text-center text-xs text-neutral-500">Las que no confirmes ahora quedan en tu bandeja de borradores.</Text>
          )}
        </View>
      )}

      <Pressable onPress={close} className="mt-5 items-center rounded-xl bg-neutral-100 py-3 active:bg-neutral-200">
        <Text className="text-sm font-bold text-neutral-600">Cerrar</Text>
      </Pressable>
    </ModalSheet>
  );
}
