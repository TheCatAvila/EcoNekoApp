import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { ModalSheet } from '../ui/ModalSheet';
import { ErrorNote } from '../ui/form';
import { colors } from '../ui/theme';
import { getDrafts, type AiDraft } from '../../services/aiDraftsService';
import { processDocument } from '../../services/documentsService';
import type { Account } from '../../types/finance';

interface Props {
  documentId: number;
  /** credit = estados de cuenta (tarjetas y líneas); liquid = cartolas (corriente, vista, prepago, efectivo). */
  kind: 'credit' | 'liquid';
  currentAccountId: number | null;
  onClose: () => void;
  /** Borradores nuevos que reemplazan al anterior (el anterior queda descartado). */
  onReplaced: (drafts: AiDraft[]) => void;
}

const CREDIT = ['CreditCard', 'CreditLine'];
const LIQUID = ['Checking', 'Prepaid', 'Cash'];

/**
 * Elegir otra cuenta para un documento ya leído (ej: NekoAI propuso crear la tarjeta y el usuario ya la tenía).
 * El documento NO se vuelve a leer: se rearma el borrador con lo extraído y se concilia con la cuenta elegida.
 */
export default function ChangeDocumentAccountModal({ documentId, kind, currentAccountId, onClose, onReplaced }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    request<Account[]>('/Accounts/me', { auth: true })
      .then((list) => setAccounts((list ?? []).filter((a) => (kind === 'credit' ? CREDIT : LIQUID).includes(a.typeName))))
      .catch(() => setError('No pudimos cargar tus cuentas.'))
      .finally(() => setLoading(false));
  }, [kind]);

  const choose = async (choice: number | 'new') => {
    setBusy(choice);
    setError(null);
    try {
      const doc = await processDocument(documentId, choice === 'new' ? { createNew: true } : { accountId: choice });
      const ids = doc.result?.draftIds ?? [];
      if (doc.result?.status === 'failed') throw new Error(doc.result.error ?? 'No se pudo cambiar la cuenta.');
      const pending = ids.length ? await getDrafts('pending') : [];
      const replacements = pending.filter((d) => ids.includes(d.id));
      if (replacements.length === 0) {
        throw new Error(doc.result?.message ?? 'No se generó un borrador nuevo para esa cuenta.');
      }
      onReplaced(replacements);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo cambiar la cuenta.'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">¿A qué cuenta corresponde?</Text>
      <Text className="mb-6 text-sm text-neutral-500">
        NekoAI rearma el borrador con la cuenta que elijas, sin volver a leer el documento.
      </Text>

      {loading ? (
        <View className="items-center py-8">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : (
        <View className="gap-2">
          {accounts.map((a) => {
            const lastFour = a.cards?.find((c) => c.lastFourDigits)?.lastFourDigits;
            const disabled = busy !== null || a.id === currentAccountId;
            return (
              <Pressable
                key={a.id}
                disabled={disabled}
                onPress={() => choose(a.id)}
                className={`flex-row items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 py-3 active:border-neutral-900 ${
                  disabled ? 'opacity-50' : ''
                }`}
              >
                <View className="flex-1">
                  <Text className="text-sm font-bold text-neutral-800">{a.name}</Text>
                  <Text className="text-xs text-neutral-500">
                    {a.bankName ?? ''}
                    {lastFour ? ` · ****${lastFour}` : ''}
                    {a.id === currentAccountId ? ' · actual' : ''}
                  </Text>
                </View>
                {busy === a.id && <ActivityIndicator size="small" color={colors.neutral500} />}
              </Pressable>
            );
          })}

          <Pressable
            disabled={busy !== null || currentAccountId === null}
            onPress={() => choose('new')}
            className={`flex-row items-center gap-2 rounded-xl border border-dashed border-neutral-300 px-4 py-3 active:border-neutral-900 ${
              busy !== null || currentAccountId === null ? 'opacity-50' : ''
            }`}
          >
            {busy === 'new' ? <ActivityIndicator size="small" color={colors.neutral700} /> : <Plus size={16} color={colors.neutral700} />}
            <Text className="text-sm font-bold text-neutral-700">
              {kind === 'credit' ? 'Es una tarjeta nueva: créala' : 'Es una cuenta nueva: créala'}
            </Text>
          </Pressable>

          {!!error && <ErrorNote>{error}</ErrorNote>}
        </View>
      )}
    </ModalSheet>
  );
}
