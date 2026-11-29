import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Check, CheckCircle2, Sparkles, X, XCircle } from 'lucide-react-native';
import { confirmDraft, rejectDraft, type AiDraft } from '../../services/aiDraftsService';
import { getErrorMessage } from '../../lib/apiClient';
import { colors } from '../ui/theme';

interface Props {
  draft: AiDraft;
  onChange?: (draft: AiDraft) => void;
}

/**
 * Tarjeta compacta de un borrador de NekoAI: Confirmar o Descartar tal cual.
 * Se usa al cortar la llamada y en la bandeja. (La edición completa de cada tipo de borrador,
 * como en la web, llega con la fase 2 de la migración).
 */
export default function DraftQuickCard({ draft, onChange }: Props) {
  const [busy, setBusy] = useState<'confirm' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(draft.errorMessage ?? null);

  const run = async (action: 'confirm' | 'reject') => {
    setBusy(action);
    setError(null);
    try {
      const updated = action === 'confirm' ? await confirmDraft(draft.id) : await rejectDraft(draft.id);
      onChange?.(updated);
      if (updated.status === 'pending' && updated.errorMessage) setError(updated.errorMessage);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo completar. Inténtalo de nuevo.'));
    } finally {
      setBusy(null);
    }
  };

  const resolved = draft.status !== 'pending';

  return (
    <View
      className={`rounded-2xl border p-4 ${
        draft.status === 'confirmed'
          ? 'border-green-200 bg-green-50'
          : draft.status === 'rejected'
            ? 'border-neutral-200 bg-neutral-50'
            : 'border-amber-200 bg-white'
      }`}
    >
      <View className="flex-row items-start gap-3">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-amber-100">
          {draft.status === 'confirmed' ? (
            <CheckCircle2 size={18} color={colors.green600} />
          ) : draft.status === 'rejected' ? (
            <XCircle size={18} color={colors.neutral400} />
          ) : (
            <Sparkles size={18} color={colors.amber500} />
          )}
        </View>
        <View className="flex-1">
          <Text className="text-[11px] font-bold uppercase text-neutral-400">{draft.typeLabel}</Text>
          <Text
            className={`text-sm font-semibold ${resolved ? 'text-neutral-500' : 'text-neutral-900'}`}
            numberOfLines={3}
          >
            {draft.summary}
          </Text>
          {resolved && (
            <Text className={`mt-1 text-xs font-bold ${draft.status === 'confirmed' ? 'text-green-700' : 'text-neutral-400'}`}>
              {draft.status === 'confirmed' ? 'Registrado' : 'Descartado'}
            </Text>
          )}
        </View>
      </View>

      {error && <Text className="mt-3 text-xs text-red-600">{error}</Text>}

      {!resolved && (
        <View className="mt-4 flex-row gap-2">
          <Pressable
            onPress={() => run('reject')}
            disabled={!!busy}
            accessibilityRole="button"
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-neutral-100 py-3 active:bg-neutral-200"
          >
            {busy === 'reject' ? <ActivityIndicator size="small" color={colors.neutral500} /> : <X size={16} color={colors.neutral500} />}
            <Text className="text-sm font-bold text-neutral-600">Descartar</Text>
          </Pressable>
          <Pressable
            onPress={() => run('confirm')}
            disabled={!!busy}
            accessibilityRole="button"
            className="flex-[1.4] flex-row items-center justify-center gap-1.5 rounded-xl bg-neutral-900 py-3 active:bg-neutral-800"
          >
            {busy === 'confirm' ? <ActivityIndicator size="small" color={colors.white} /> : <Check size={16} color={colors.white} />}
            <Text className="text-sm font-bold text-white">Confirmar</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
