import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Check, CheckCircle2, Pencil, Repeat, X, XCircle } from 'lucide-react-native';
import {
  confirmDraft,
  draftTypeLabel,
  isChangeDraft,
  isCommitmentDraft,
  isDeleteDraft,
  isDocumentDraft,
  isIncomePlanDraft,
  rejectDraft,
  type AiDraft,
  type AnyDraftPayload,
} from '../../services/aiDraftsService';
import { getErrorMessage } from '../../lib/apiClient';
import { colors } from '../ui/theme';
import { TYPE_STYLES, detailRows, headline, missingData } from './draftDisplay';
import DraftEditorModal from './DraftEditorModal';
import DocumentDraftEditor from './DocumentDraftEditor';
import ChangeDocumentAccountModal from './ChangeDocumentAccountModal';
import CommitmentDraftEditor from './CommitmentDraftEditor';
import ChequesDraftEditor from './ChequesDraftEditor';
import IncomeDraftEditor from './IncomeDraftEditor';
import TransferInfoDraftEditor from './TransferInfoDraftEditor';

interface Props {
  draft: AiDraft;
  /** Recibe el borrador actualizado (confirmado, descartado o con error). */
  onChange?: (draft: AiDraft) => void;
  /** Al cambiar la cuenta de un documento, el borrador se reemplaza por uno nuevo. */
  onReplace?: (oldId: number, replacements: AiDraft[]) => void;
}

/**
 * Tarjeta de un borrador de NekoAI con sus acciones: Confirmar, Editar (y confirmar) o Descartar.
 * Se usa bajo los mensajes del chat, en la bandeja de borradores y al cortar la llamada.
 */
export default function DraftCard({ draft, onChange, onReplace }: Props) {
  const [busy, setBusy] = useState<'confirm' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [changingAccount, setChangingAccount] = useState(false);

  const { Icon, box, color } = TYPE_STYLES[draft.type];
  const isPending = draft.status === 'pending';
  const isDelete = isDeleteDraft(draft);
  const typeLabel = draftTypeLabel(draft);
  // Qué pasa al eliminar (cuenta, tarjeta, estado de cuenta...): va completo, no cortado en una fila
  const deleteNote = draft.type === 'entityDelete' ? draft.payload.note : null;

  const run = async (kind: 'confirm' | 'reject', payload?: AnyDraftPayload) => {
    setBusy(kind);
    setError(null);
    try {
      const updated = kind === 'confirm' ? await confirmDraft(draft.id, payload) : await rejectDraft(draft.id);
      setEditing(false);
      onChange?.(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo completar la acción.'));
      throw err;
    } finally {
      setBusy(null);
    }
  };

  const shownError = error ?? (isPending ? draft.errorMessage : null);
  const missing = isPending ? missingData(draft) : null;
  const canChangeAccount = isPending && isDocumentDraft(draft) && !!draft.documentId;

  const handleReplaced = (replacements: AiDraft[]) => {
    setChangingAccount(false);
    if (onReplace) onReplace(draft.id, replacements);
    else onChange?.({ ...draft, status: 'rejected' } as AiDraft);
  };

  return (
    <View
      className={`gap-3 rounded-2xl border p-4 ${
        isPending ? 'border-amber-200 bg-white shadow-sm' : 'border-neutral-100 bg-neutral-50'
      }`}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 flex-row items-center gap-2.5">
          <View className={`h-9 w-9 items-center justify-center rounded-xl ${box}`}>
            <Icon size={16} color={color} />
          </View>
          <View className="flex-1">
            <Text numberOfLines={1} className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              {isPending ? `Borrador · ${typeLabel}` : typeLabel}
            </Text>
            <Text numberOfLines={1} className="text-lg font-black text-neutral-900">
              {headline(draft)}
            </Text>
          </View>
        </View>

        {draft.status === 'confirmed' && (
          <View className="flex-row items-center gap-1 rounded-lg bg-green-100 px-2.5 py-1">
            <CheckCircle2 size={14} color={colors.green700} />
            <Text className="text-[11px] font-bold text-green-700">{isDelete ? 'Eliminado' : 'Registrado'}</Text>
          </View>
        )}
        {draft.status === 'rejected' && (
          <View className="flex-row items-center gap-1 rounded-lg bg-neutral-200 px-2.5 py-1">
            <XCircle size={14} color={colors.neutral600} />
            <Text className="text-[11px] font-bold text-neutral-600">Descartado</Text>
          </View>
        )}
      </View>

      <View className="gap-1">
        {detailRows(draft).map((row) => (
          <View key={row.label} className="flex-row gap-3">
            <Text className="w-24 text-xs text-neutral-400">{row.label}</Text>
            <Text numberOfLines={2} className="flex-1 text-xs font-semibold text-neutral-700">
              {row.value}
            </Text>
          </View>
        ))}
      </View>

      {!!deleteNote && isPending && (
        <View
          className={`rounded-xl border px-3 py-2 ${
            isDelete ? 'border-red-100 bg-red-50/60' : 'border-indigo-100 bg-indigo-50/60'
          }`}
        >
          <Text className="text-xs leading-relaxed text-neutral-600">{deleteNote}</Text>
        </View>
      )}

      {!!missing && !shownError && (
        <View className="rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
          <Text className="text-xs font-medium text-amber-800">{missing}</Text>
        </View>
      )}

      {!!shownError && (
        <View className="rounded-xl border border-red-100 bg-red-50 px-3 py-2">
          <Text className="text-xs font-medium text-red-600">{shownError}</Text>
        </View>
      )}

      {isPending && (
        <View className="flex-row flex-wrap gap-2 pt-1">
          <Pressable
            disabled={busy !== null}
            onPress={() => (missing ? setEditing(true) : run('confirm').catch(() => undefined))}
            accessibilityRole="button"
            className={`min-w-[120px] flex-1 flex-row items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 ${
              busy !== null ? 'bg-neutral-400' : 'bg-neutral-900 active:bg-neutral-800'
            }`}
          >
            {busy === 'confirm' ? <ActivityIndicator size="small" color={colors.white} /> : <Check size={16} color={colors.white} />}
            <Text className="text-xs font-bold text-white">
              {missing ? 'Completar y confirmar' : isDelete ? 'Confirmar y eliminar' : 'Confirmar'}
            </Text>
          </Pressable>

          {/* Corregir/eliminar se confirman tal cual: para otro cambio se le pide a NekoAI */}
          {!isChangeDraft(draft) && (
            <Pressable
              disabled={busy !== null}
              onPress={() => setEditing(true)}
              accessibilityRole="button"
              className={`flex-row items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 active:border-neutral-900 ${
                busy !== null ? 'opacity-50' : ''
              }`}
            >
              <Pencil size={14} color={colors.neutral700} />
              <Text className="text-xs font-bold text-neutral-700">
                {isDocumentDraft(draft) || draft.type === 'cheques' ? 'Revisar' : 'Editar'}
              </Text>
            </Pressable>
          )}

          {canChangeAccount && (
            <Pressable
              disabled={busy !== null}
              onPress={() => setChangingAccount(true)}
              accessibilityRole="button"
              className={`flex-row items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 active:border-neutral-900 ${
                busy !== null ? 'opacity-50' : ''
              }`}
            >
              <Repeat size={14} color={colors.neutral700} />
              <Text className="text-xs font-bold text-neutral-700">Cambiar cuenta</Text>
            </Pressable>
          )}

          <Pressable
            disabled={busy !== null}
            onPress={() => run('reject').catch(() => undefined)}
            accessibilityRole="button"
            className={`flex-row items-center gap-1.5 rounded-xl px-3 py-2.5 active:bg-red-50 ${
              busy !== null ? 'opacity-50' : ''
            }`}
          >
            {busy === 'reject' ? <ActivityIndicator size="small" color={colors.neutral500} /> : <X size={14} color={colors.neutral500} />}
            <Text className="text-xs font-bold text-neutral-500">Descartar</Text>
          </Pressable>
        </View>
      )}

      {editing &&
        (isDocumentDraft(draft) ? (
          <DocumentDraftEditor draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ) : draft.type === 'cheques' ? (
          <ChequesDraftEditor draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ) : isIncomePlanDraft(draft) ? (
          <IncomeDraftEditor draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ) : isCommitmentDraft(draft) ? (
          <CommitmentDraftEditor draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ) : draft.type === 'transferInfo' ? (
          <TransferInfoDraftEditor draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ) : isChangeDraft(draft) ? null : (
          <DraftEditorModal draft={draft} onClose={() => setEditing(false)} onSubmit={(payload) => run('confirm', payload)} />
        ))}

      {changingAccount && isDocumentDraft(draft) && !!draft.documentId && (
        <ChangeDocumentAccountModal
          documentId={draft.documentId}
          kind={draft.type === 'statement' ? 'credit' : 'liquid'}
          currentAccountId={draft.payload.accountId ?? null}
          onClose={() => setChangingAccount(false)}
          onReplaced={handleReplaced}
        />
      )}
    </View>
  );
}
