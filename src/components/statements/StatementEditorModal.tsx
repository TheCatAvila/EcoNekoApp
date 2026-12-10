import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AlertTriangle, FileWarning, Plus, Trash2 } from 'lucide-react-native';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { getErrorMessage } from '../../lib/apiClient';
import DetectedSubscriptionsSection from '../subscriptions/DetectedSubscriptionsSection';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { confirm } from '../ui/feedback';
import { colors } from '../ui/theme';
import { DateField, ErrorNote, Field, Input, NumericValueInput } from '../ui/form';
import {
  statementPeriodLabel,
  type StatementDraft,
  type StatementSummary,
  type StatementTransaction,
} from '../../services/statementsService';

interface Props {
  mode: 'new' | 'edit';
  initialDraft: StatementDraft;
  accountName?: string;
  /** Estados ya guardados de la cuenta, para avisar si el periodo se repite. */
  existingStatements?: StatementSummary[];
  /** Id del estado que se edita (se excluye del aviso de periodo repetido). */
  editingId?: number;
  onCancel: () => void;
  /** Guarda; si lanza error, el modal sigue abierto y muestra el mensaje. */
  onSubmit: (draft: StatementDraft) => Promise<void>;
}

/** Revisar un estado de cuenta recién analizado o editar uno guardado. Cada movimiento es una tarjeta. */
export default function StatementEditorModal({
  mode,
  initialDraft,
  accountName,
  existingStatements = [],
  editingId,
  onCancel,
  onSubmit,
}: Props) {
  const [draft, setDraft] = useState<StatementDraft>(initialDraft);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  const isEdit = mode === 'edit';

  const update = (changes: Partial<StatementDraft>) => {
    setDraft((prev) => ({ ...prev, ...changes }));
    setIsDirty(true);
  };

  const updateTransaction = (index: number, changes: Partial<StatementTransaction>) => {
    setDraft((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t, i) => (i === index ? { ...t, ...changes } : t)),
    }));
    setIsDirty(true);
  };

  const removeTransaction = (index: number) => {
    setDraft((prev) => ({ ...prev, transactions: prev.transactions.filter((_, i) => i !== index) }));
    setIsDirty(true);
  };

  const addTransaction = () => {
    setDraft((prev) => ({
      ...prev,
      transactions: [...prev.transactions, { id: null, date: todayISO(), description: '', amount: 0 }],
    }));
    setIsDirty(true);
  };

  const handleCancel = async () => {
    if (isSaving) return;
    // Un borrador nuevo siempre se pierde; uno guardado solo si hubo cambios.
    if (!isEdit || isDirty) {
      const ok = await confirm(
        isEdit ? 'Descartar cambios' : 'Descartar estado de cuenta',
        isEdit ? 'El estado de cuenta queda como estaba.' : 'No se guardará ningún dato.',
        { confirmText: 'Descartar' },
      );
      if (!ok) return;
    }
    onCancel();
  };

  const handleSubmit = async () => {
    const month = Number(draft.detectedMonth);
    if (!(month >= 1 && month <= 12) || !(Number(draft.detectedYear) >= 2000)) {
      setError('Revisa el mes (1 a 12) y el año del estado de cuenta.');
      return;
    }
    if (!draft.emissionDate || !draft.dueDate) {
      setError('Completa la fecha de emisión y la de pago.');
      return;
    }
    if (draft.transactions.some((t) => !t.description.trim() || !t.date)) {
      setError('Todos los movimientos necesitan fecha y descripción.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await onSubmit(draft);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el estado de cuenta. Inténtalo nuevamente.'));
      setIsSaving(false);
    }
  };

  const transactionsTotal = draft.transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const discrepancy = Math.abs(Number(draft.officialTotalBilled) - transactionsTotal);

  const duplicate = useMemo(
    () =>
      existingStatements.find(
        (s) =>
          s.id !== editingId &&
          Number(s.detectedMonth) === Number(draft.detectedMonth) &&
          Number(s.detectedYear) === Number(draft.detectedYear),
      ),
    [existingStatements, editingId, draft.detectedMonth, draft.detectedYear],
  );

  return (
    <ModalSheet open onClose={handleCancel}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">
        {isEdit
          ? `Editar estado de ${statementPeriodLabel(initialDraft.detectedMonth, initialDraft.detectedYear)}`
          : 'Revisa tu estado de cuenta'}
      </Text>
      <Text className="text-sm text-neutral-500">
        {isEdit
          ? 'Corrige los datos o los movimientos. Al guardar se reemplazan los movimientos de este estado de cuenta.'
          : 'Verifica que los datos detectados sean correctos. Puedes editarlos antes de guardar: aún no se ha guardado nada.'}
      </Text>
      {!!accountName && (
        <Text className="mt-3 text-xs font-bold uppercase tracking-wide text-neutral-400">Cuenta: {accountName}</Text>
      )}
      {draft.requiresManualReview && !!draft.message && (
        <View className="mt-4 flex-row items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 p-4">
          <FileWarning size={20} color={colors.amber500} />
          <Text className="flex-1 text-sm text-amber-800">{draft.message}</Text>
        </View>
      )}
      {duplicate && (
        <View className="mt-4 flex-row items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 p-4">
          <AlertTriangle size={20} color={colors.amber500} />
          <Text className="flex-1 text-sm text-amber-800">
            Ya tienes un estado de cuenta de{' '}
            <Text className="font-bold">{statementPeriodLabel(duplicate.detectedMonth, duplicate.detectedYear)}</Text> para esta
            cuenta. Revisa el mes y año{isEdit ? '' : ' o edita el que ya existe'}.
          </Text>
        </View>
      )}

      <View className="mt-6 gap-5">
        <View className="flex-row gap-3">
          <Field label="Mes" className="flex-1">
            <NumericValueInput
              maxLength={2}
              value={draft.detectedMonth}
              onChangeValue={(v) => update({ detectedMonth: Math.min(12, v) })}
            />
          </Field>
          <Field label="Año" className="flex-1">
            <NumericValueInput maxLength={4} value={draft.detectedYear} onChangeValue={(v) => update({ detectedYear: v })} />
          </Field>
        </View>
        <View className="flex-row gap-3">
          <Field label="Emisión" className="flex-1">
            <DateField value={(draft.emissionDate ?? '').slice(0, 10)} onChange={(emissionDate) => update({ emissionDate })} />
          </Field>
          <Field label="Pago" className="flex-1">
            <DateField value={(draft.dueDate ?? '').slice(0, 10)} onChange={(dueDate) => update({ dueDate })} />
          </Field>
        </View>

        {!isEdit && (draft.detectedSubscriptions?.length ?? 0) > 0 && (
          <DetectedSubscriptionsSection
            items={draft.detectedSubscriptions ?? []}
            onChange={(detectedSubscriptions) => update({ detectedSubscriptions })}
          />
        )}

        <Field label="Total facturado">
          <NumericValueInput
            allowNegative
            value={draft.officialTotalBilled}
            onChangeValue={(officialTotalBilled) => update({ officialTotalBilled })}
          />
        </Field>

        {/* v2: pago mínimo y cuotas de los próximos meses (van a la foto de la tarjeta) */}
        {!isEdit && (
          <>
            <Field label="Pago mínimo" hint="Pagar solo el mínimo te cobra intereses por el resto.">
              <NumericValueInput
                value={draft.minimumDue ?? null}
                onChangeValue={(minimumDue) => update({ minimumDue })}
                onClear={() => update({ minimumDue: null })}
              />
            </Field>
            <View>
              <Text className="mb-1 text-sm font-bold text-neutral-700">Cuotas de los próximos meses</Text>
              {draft.futureInstallments && draft.futureInstallments.length > 0 ? (
                <View className="flex-row flex-wrap gap-2">
                  {draft.futureInstallments.map((f) => (
                    <View key={`${f.year}-${f.month}`} className="rounded-lg bg-neutral-100 px-2.5 py-1.5">
                      <Text className="text-xs text-neutral-500">
                        {new Date(f.year, f.month - 1, 1).toLocaleDateString('es-CL', { month: 'short', year: '2-digit' })}{' '}
                        <Text className="font-bold text-neutral-800">{formatCLP(f.amount)}</Text>
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text className="text-xs text-neutral-500">
                  No encontramos la tabla de cuotas: las calculamos con las compras en cuotas del estado de cuenta.
                </Text>
              )}
            </View>
          </>
        )}

        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-bold text-neutral-700">Movimientos ({draft.transactions.length})</Text>
            <Pressable
              onPress={addTransaction}
              className="flex-row items-center gap-1.5 rounded-xl bg-neutral-100 px-3 py-2 active:bg-neutral-200"
            >
              <Plus size={14} color={colors.neutral700} />
              <Text className="text-xs font-bold text-neutral-700">Agregar</Text>
            </Pressable>
          </View>
          <Text className="text-[11px] text-neutral-400">Usa un monto negativo para devoluciones o reversos.</Text>

          {draft.transactions.length === 0 && (
            <View className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
              <Text className="text-center text-sm text-neutral-500">
                {isEdit ? 'Este estado de cuenta no tiene movimientos.' : 'No se detectaron movimientos.'} Puedes agregarlos
                manualmente.
              </Text>
            </View>
          )}

          {draft.transactions.map((tx, index) => (
            <View key={tx.id != null ? `id-${tx.id}` : `new-${index}`} className="gap-2 rounded-2xl border border-neutral-100 bg-neutral-50 p-3">
              <View className="flex-row items-start gap-2">
                <View className="flex-1">
                  <Input
                    placeholder="Descripción"
                    accessibilityLabel="Descripción"
                    value={tx.description}
                    onChangeText={(description) => updateTransaction(index, { description })}
                  />
                </View>
                <Pressable
                  onPress={() => removeTransaction(index)}
                  accessibilityLabel="Eliminar movimiento"
                  hitSlop={6}
                  className="rounded-xl p-2.5 active:bg-red-50"
                >
                  <Trash2 size={16} color={colors.neutral400} />
                </Pressable>
              </View>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <DateField value={String(tx.date ?? '').slice(0, 10)} onChange={(date) => updateTransaction(index, { date })} />
                </View>
                <View className="flex-1">
                  <NumericValueInput
                    allowNegative
                    accessibilityLabel="Monto (negativo si es devolución)"
                    value={tx.amount}
                    onChangeValue={(amount) => updateTransaction(index, { amount })}
                    className={tx.amount < 0 ? 'text-green-700' : ''}
                  />
                </View>
              </View>
              {(!!tx.categoryName || (tx.installmentTotal ?? 0) > 1) && (
                <View className="flex-row flex-wrap gap-2 px-1">
                  {!!tx.categoryName && (
                    <View className="rounded-md border border-neutral-100 bg-white px-2 py-1">
                      <Text className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">{tx.categoryName}</Text>
                    </View>
                  )}
                  {(tx.installmentTotal ?? 0) > 1 && (
                    <View className="rounded-md border border-neutral-100 bg-white px-2 py-1">
                      <Text className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Cuota {tx.installmentCurrent}/{tx.installmentTotal}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>
          ))}

          <View className="mt-2 gap-2 px-1">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm text-neutral-500">Suma de movimientos</Text>
              <Text className="text-sm font-bold text-neutral-900">{formatCLP(transactionsTotal)}</Text>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm text-neutral-500">Diferencia con lo facturado</Text>
              <Text className={`text-sm font-bold ${Math.round(discrepancy) > 0 ? 'text-amber-600' : 'text-green-600'}`}>
                {formatCLP(discrepancy)}
              </Text>
            </View>
          </View>
        </View>

        {!!error && <ErrorNote>{error}</ErrorNote>}

        <View className="gap-2">
          <DarkButton onPress={handleSubmit} loading={isSaving} disabled={isEdit && !isDirty} className="w-full">
            {isEdit ? 'Guardar cambios' : 'Confirmar y guardar'}
          </DarkButton>
          <Pressable
            onPress={handleCancel}
            disabled={isSaving}
            className={`items-center rounded-xl bg-neutral-100 py-3.5 active:bg-neutral-200 ${isSaving ? 'opacity-50' : ''}`}
          >
            <Text className="text-sm font-bold text-neutral-600">Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </ModalSheet>
  );
}
