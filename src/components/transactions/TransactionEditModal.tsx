import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Info, Trash2 } from 'lucide-react-native';
import { request, getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { confirm } from '../ui/feedback';
import { colors } from '../ui/theme';
import { DateField, ErrorNote, Field, Input, NumberInput, Select } from '../ui/form';
import { getCategoriesApi, type CategoryItem } from '../../services/categoriesService';
import {
  deleteTransaction,
  updateTransaction,
  type TransactionEditRules,
  type UpdateTransactionPatch,
} from '../../services/transactionsService';
import type { Account } from '../../types/finance';

export interface EditableTransaction extends TransactionEditRules {
  id: number;
  accountId: number;
  accountName: string;
  cardId?: number | null;
  categoryId?: number | null;
  amount: number;
  description: string;
  transactionDate: string;
  installmentTotal?: number | null;
}

interface Props {
  tx: EditableTransaction;
  kind: 'expense' | 'income';
  onClose: () => void;
  /** Se guardó o se eliminó: la pantalla recarga sus datos. */
  onChanged: (message?: string) => void;
}

const isLiquid = (a: Account) => ['Checking', 'Prepaid', 'Cash'].includes(a.typeName);

/**
 * Etapa 5 (#13): corregir o eliminar un movimiento ya registrado. Los campos que no se pueden
 * cambiar en este movimiento vienen bloqueados y la nota explica por qué.
 */
export default function TransactionEditModal({ tx, kind, onClose, onChanged }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const originalDate = tx.transactionDate.slice(0, 10);
  const [description, setDescription] = useState(tx.description);
  const [categoryId, setCategoryId] = useState<number | null>(tx.categoryId ?? null);
  const [amount, setAmount] = useState(String(tx.amount));
  const [date, setDate] = useState(originalDate);
  const [accountId, setAccountId] = useState(tx.accountId);
  const [cardId, setCardId] = useState<number | null>(tx.cardId ?? null);

  useEffect(() => {
    Promise.allSettled([
      request<Account[]>('/Accounts/me', { auth: true }).then((list) => setAccounts(list ?? [])),
      getCategoriesApi(kind === 'income' ? 1 : 2).then((list) => setCategories(list ?? [])),
    ]).finally(() => setLoading(false));
  }, [kind]);

  const accountOptions = useMemo(() => {
    const list = accounts.filter((a) => a.typeName !== 'Loan' && (kind === 'expense' || isLiquid(a)));
    const options = list.map((a) => ({ value: a.id, label: a.name, description: a.bankName ?? undefined }));
    // La cuenta actual siempre aparece, aunque ya no sea elegible
    if (!list.some((a) => a.id === tx.accountId)) options.unshift({ value: tx.accountId, label: tx.accountName, description: undefined });
    return options;
  }, [accounts, kind, tx.accountId, tx.accountName]);

  const selectedAccount = accounts.find((a) => a.id === accountId);
  const activeCards = selectedAccount?.cards.filter((c) => c.isActive) ?? [];
  const isPlan = !!tx.installmentPlanId;

  const handleSave = async () => {
    setError(null);
    if (tx.canEditDetails && !description.trim()) {
      setError('Escribe una descripción.');
      return;
    }

    const patch: UpdateTransactionPatch = {};
    if (description.trim() !== tx.description) patch.description = description.trim();
    if (categoryId != null && categoryId !== (tx.categoryId ?? null)) patch.categoryId = categoryId;
    const amountValue = Number(amount);
    if (tx.canEditAmount && amountValue !== tx.amount) {
      if (!(amountValue > 0)) {
        setError('El monto debe ser mayor a cero.');
        return;
      }
      patch.amount = amountValue;
    }
    if (tx.canEditDate && date !== originalDate) patch.transactionDate = date;
    if (tx.canMove && accountId !== tx.accountId) patch.accountId = accountId;
    if (tx.canMove && cardId != null && cardId !== (tx.cardId ?? null)) patch.cardId = cardId;

    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    try {
      await updateTransaction(tx.id, patch);
      onChanged('Movimiento actualizado.');
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el cambio.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const question = isPlan
      ? `¿Eliminar la compra en cuotas "${tx.description}" completa? Se eliminan todas sus cuotas y se libera el cupo.`
      : `¿Eliminar "${tx.description}" (${formatCLP(tx.amount)})? El saldo de la cuenta se corrige solo.`;
    const ok = await confirm(isPlan ? 'Eliminar compra en cuotas' : 'Eliminar movimiento', question, {
      confirmText: 'Eliminar',
    });
    if (!ok) return;

    setDeleting(true);
    setError(null);
    try {
      const result = await deleteTransaction(tx.id);
      onChanged(result?.message);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo eliminar el movimiento.'));
    } finally {
      setDeleting(false);
    }
  };

  const nothingEditable = !tx.canEditDetails && !tx.canEditAmount && !tx.canEditDate && !tx.canMove;

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">
        {isPlan ? 'Compra en cuotas' : kind === 'income' ? 'Editar ingreso' : 'Editar gasto'}
      </Text>
      <Text className="mb-5 text-sm text-neutral-500">
        {tx.description} · {formatCLP(tx.amount)}
      </Text>

      {!!tx.editNote && (
        <View className="mb-4 flex-row items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
          <Info size={16} color={colors.amber800} style={{ marginTop: 1 }} />
          <Text className="flex-1 text-xs font-medium text-amber-800">{tx.editNote}</Text>
        </View>
      )}

      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : (
        <View className="gap-4">
          <Field label="Descripción">
            <Input maxLength={200} editable={tx.canEditDetails} value={description} onChangeText={setDescription} />
          </Field>

          <Field label="Categoría">
            <Select
              disabled={!tx.canEditDetails}
              value={categoryId ?? ''}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              emptyLabel="Sin categoría"
              onChange={(v) => setCategoryId(v === '' ? null : Number(v))}
            />
          </Field>

          {!isPlan && (
            <View className="flex-row gap-3">
              <Field label="Monto" className="flex-1">
                <NumberInput editable={tx.canEditAmount} value={amount} onChangeText={setAmount} />
              </Field>
              <Field label="Fecha" className="flex-1">
                <DateField value={date} onChange={setDate} disabled={!tx.canEditDate} maxDate={todayISO()} />
              </Field>
            </View>
          )}

          {!isPlan && (
            <Field label={kind === 'income' ? 'Cuenta' : 'Cuenta o tarjeta'}>
              <Select
                disabled={!tx.canMove}
                value={accountId}
                options={accountOptions}
                onChange={(v) => {
                  if (v === '') return;
                  const next = accounts.find((a) => a.id === Number(v));
                  setAccountId(Number(v));
                  setCardId(next?.cards.find((c) => c.isActive)?.id ?? null);
                }}
              />
            </Field>
          )}

          {!isPlan && tx.canMove && activeCards.length > 1 && (
            <Field label="Tarjeta">
              <Select
                value={cardId ?? ''}
                options={activeCards.map((c) => ({
                  value: c.id,
                  label: `${c.name}${c.lastFourDigits ? ` ****${c.lastFourDigits}` : ''}`,
                }))}
                onChange={(v) => v !== '' && setCardId(Number(v))}
              />
            </Field>
          )}

          {!!error && <ErrorNote>{error}</ErrorNote>}

          {!nothingEditable && (
            <DarkButton onPress={handleSave} loading={saving} disabled={deleting}>
              Guardar cambios
            </DarkButton>
          )}

          {tx.canDelete && (
            <Pressable
              onPress={handleDelete}
              disabled={saving || deleting}
              className={`flex-row items-center justify-center gap-2 rounded-xl border border-red-100 py-3 active:bg-red-50 ${
                saving || deleting ? 'opacity-50' : ''
              }`}
            >
              {deleting ? <ActivityIndicator size="small" color={colors.red600} /> : <Trash2 size={16} color={colors.red600} />}
              <Text className="text-sm font-bold text-red-600">{isPlan ? 'Eliminar la compra completa' : 'Eliminar movimiento'}</Text>
            </Pressable>
          )}
        </View>
      )}
    </ModalSheet>
  );
}
