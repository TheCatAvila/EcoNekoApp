import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { FileQuestion, Plus, Trash2 } from 'lucide-react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { ErrorNote } from '../ui/form';
import { colors } from '../ui/theme';
import { deleteDocument, processDocument, type AiDocument } from '../../services/documentsService';

interface Props {
  document: AiDocument;
  /** El documento se respondió o se quitó: la bandeja se recarga. */
  onResolved: () => void;
}

/**
 * Documento leído al que le falta un dato (ej: con qué cuenta se pagó la boleta).
 * Se responde aquí o en el chat; al responder se arma el borrador sin volver a leer el archivo.
 */
export default function DocumentQuestionCard({ document, onResolved }: Props) {
  const [busy, setBusy] = useState<number | 'new' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const result = document.result;

  const run = async (action: number | 'new' | 'delete') => {
    setBusy(action);
    setError(null);
    try {
      if (action === 'delete') {
        await deleteDocument(document.id);
      } else {
        const processed = await processDocument(document.id, action === 'new' ? { createNew: true } : { accountId: action });
        if (processed.result?.status === 'failed') throw new Error(processed.result.error ?? 'No se pudo procesar.');
      }
      onResolved();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo completar la acción.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View className="gap-3 rounded-2xl border border-sky-200 bg-white p-4 shadow-sm">
      <View className="flex-row items-start gap-2.5">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-sky-100">
          <FileQuestion size={16} color={colors.sky700} />
        </View>
        <View className="flex-1">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
            {result?.documentLabel ?? 'Documento'} · falta un dato
          </Text>
          <Text numberOfLines={1} className="text-sm font-bold text-neutral-900">
            {document.fileName}
          </Text>
        </View>
      </View>

      {!!result?.message && <Text className="text-xs text-neutral-600">{result.message}</Text>}
      {!!result?.question && <Text className="text-sm font-semibold text-neutral-800">{result.question}</Text>}

      <View className="flex-row flex-wrap gap-2">
        {(result?.options ?? []).map((option) => (
          <Pressable
            key={option.id}
            disabled={busy !== null}
            onPress={() => run(option.id)}
            className={`flex-row items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 active:border-neutral-900 ${
              busy !== null ? 'opacity-50' : ''
            }`}
          >
            {busy === option.id && <ActivityIndicator size="small" color={colors.neutral700} />}
            <View>
              <Text className="text-xs font-bold text-neutral-700">{option.name}</Text>
              {!!option.detail && <Text className="text-[10px] text-neutral-500">{option.detail}</Text>}
            </View>
          </Pressable>
        ))}
        {result?.canCreateNew && (
          <Pressable
            disabled={busy !== null}
            onPress={() => run('new')}
            className={`flex-row items-center gap-1.5 rounded-xl border border-dashed border-neutral-300 px-3 py-2 active:border-neutral-900 ${
              busy !== null ? 'opacity-50' : ''
            }`}
          >
            {busy === 'new' ? <ActivityIndicator size="small" color={colors.neutral700} /> : <Plus size={14} color={colors.neutral700} />}
            <Text className="text-xs font-bold text-neutral-700">Es nueva</Text>
          </Pressable>
        )}
        <Pressable
          disabled={busy !== null}
          onPress={() => run('delete')}
          className={`flex-row items-center gap-1.5 rounded-xl px-3 py-2 active:bg-red-50 ${busy !== null ? 'opacity-50' : ''}`}
        >
          {busy === 'delete' ? <ActivityIndicator size="small" color={colors.neutral500} /> : <Trash2 size={14} color={colors.neutral500} />}
          <Text className="text-xs font-bold text-neutral-500">Descartar</Text>
        </Pressable>
      </View>

      {!!error && <ErrorNote>{error}</ErrorNote>}
    </View>
  );
}
