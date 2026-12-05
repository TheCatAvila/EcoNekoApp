import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { todayISO } from '../../lib/dates';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { colors } from '../ui/theme';
import { DateField, ErrorNote, Field, Input, NumberInput, Select } from '../ui/form';
import { getCategoriesApi, type CategoryItem } from '../../services/categoriesService';
import type {
  AnyDraftPayload,
  ExpectedIncomeDraftPayload,
  IncomePlanDraft,
  RecurringIncomeAmountStep,
  RecurringIncomeDraftPayload,
} from '../../services/aiDraftsService';
import type { Account } from '../../types/finance';

const isLiquid = (a: Account) => ['Checking', 'Prepaid', 'Cash'].includes(a.typeName);

/** IncomeFrequency que se pueden elegir para un ingreso fijo. */
const FREQUENCIES: { value: number; label: string }[] = [
  { value: 3, label: 'Mensual' },
  { value: 2, label: 'Quincenal' },
  { value: 1, label: 'Semanal' },
];

interface Props {
  draft: IncomePlanDraft;
  onClose: () => void;
  /** Confirma con el contenido editado. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (payload: AnyDraftPayload) => Promise<unknown>;
}

/**
 * Editar y confirmar un ingreso fijo nuevo (con sus cambios de monto programados) o un ingreso por recibir
 * de una sola vez. Guardar = confirmar con los cambios.
 */
export default function IncomeDraftEditor({ draft, onClose, onSubmit }: Props) {
  const isRecurring = draft.type === 'recurringIncome';
  const recurring = isRecurring ? (draft.payload as RecurringIncomeDraftPayload) : null;
  const expected = !isRecurring ? (draft.payload as ExpectedIncomeDraftPayload) : null;

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [amount, setAmount] = useState(String(draft.payload.amount));
  const [description, setDescription] = useState(draft.payload.description);
  const [accountId, setAccountId] = useState(draft.payload.accountId);
  const [categoryId, setCategoryId] = useState<number | ''>(draft.payload.categoryId ?? '');
  const [frequency, setFrequency] = useState(recurring?.frequency ?? 3);
  const [day, setDay] = useState(recurring?.executionDay ? String(recurring.executionDay) : '');
  const [date, setDate] = useState((recurring?.firstPaymentDate ?? expected?.expectedDate ?? todayISO()).slice(0, 10));
  const [steps, setSteps] = useState<{ effectiveFrom: string; amount: string }[]>(
    (recurring?.amountChanges ?? []).map((s) => ({ effectiveFrom: s.effectiveFrom.slice(0, 10), amount: String(s.amount) })),
  );

  useEffect(() => {
    Promise.allSettled([
      request<Account[]>('/Accounts/me', { auth: true }).then((list) => setAccounts(list ?? [])),
      getCategoriesApi(1).then((list) => setCategories(list ?? [])),
    ]).finally(() => setLoading(false));
  }, []);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const isMonthly = isRecurring && frequency === 3;

  const updateStep = (index: number, key: 'effectiveFrom' | 'amount', value: string) =>
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, [key]: value } : s)));

  const buildPayload = (): AnyDraftPayload | string => {
    const total = Math.round(Number(amount));
    if (!(total > 0)) return 'El monto debe ser mayor a cero.';
    if (!description.trim()) return 'Falta la descripción.';
    if (!accountId) return 'Elige la cuenta donde llega el ingreso.';
    if (!date || date < todayISO()) return isRecurring ? 'El primer pago debe ser hoy o una fecha futura.' : 'La fecha debe ser hoy o futura.';

    const category = categories.find((c) => c.id === categoryId);
    const common = {
      accountId,
      accountName: accountById.get(accountId)?.name ?? draft.payload.accountName,
      amount: total,
      description: description.trim(),
      categoryId: category?.id ?? null,
      categoryName: category?.name ?? null,
    };

    if (!isRecurring) {
      const payload: ExpectedIncomeDraftPayload = { ...common, expectedDate: date };
      return payload;
    }

    const dayNumber = Number(day);
    if (isMonthly && !(dayNumber >= 1 && dayNumber <= 31)) return 'El día de pago debe estar entre 1 y 31.';

    const amountChanges: RecurringIncomeAmountStep[] = [];
    for (const s of steps) {
      if (!s.effectiveFrom && !s.amount) continue; // fila vacía
      const value = Math.round(Number(s.amount));
      if (!s.effectiveFrom || !(value > 0)) return 'Completa la fecha y el monto de cada cambio programado.';
      if (s.effectiveFrom <= date) return 'Los cambios de monto deben ser posteriores al primer pago.';
      if (amountChanges.some((c) => c.effectiveFrom === s.effectiveFrom)) return 'Hay dos cambios de monto en la misma fecha.';
      amountChanges.push({ effectiveFrom: s.effectiveFrom, amount: value });
    }
    amountChanges.sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

    const payload: RecurringIncomeDraftPayload = {
      ...common,
      frequency,
      executionDay: isMonthly ? dayNumber : null,
      firstPaymentDate: date,
      amountChanges,
    };
    return payload;
  };

  const handleSubmit = async () => {
    setError(null);
    const payload = buildPayload();
    if (typeof payload === 'string') {
      setError(payload);
      return;
    }

    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo confirmar el borrador.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">Editar y confirmar</Text>
      <Text className="mb-6 text-sm text-neutral-500">{draft.typeLabel} propuesto por NekoAI</Text>

      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : (
        <View className="gap-4">
          <Field label={isRecurring ? 'Monto del primer pago' : 'Monto'} hint={isRecurring ? 'Lo que te depositan (líquido).' : undefined}>
            <NumberInput value={amount} onChangeText={setAmount} />
          </Field>

          <Field label="Descripción">
            <Input maxLength={120} value={description} onChangeText={setDescription} />
          </Field>

          <Field label="Cuenta donde llega">
            <Select
              value={accountId || ''}
              options={accounts.filter(isLiquid).map((a) => ({ value: a.id, label: a.name, description: a.bankName ?? undefined }))}
              placeholder="Selecciona una cuenta"
              onChange={(v) => setAccountId(Number(v))}
            />
          </Field>

          <Field label="Categoría">
            <Select
              value={categoryId}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              emptyLabel="Sin categoría"
              onChange={(v) => setCategoryId(v === '' ? '' : Number(v))}
            />
          </Field>

          {isRecurring && (
            <View className="flex-row gap-3">
              <Field label="Frecuencia" className="flex-1">
                <Select value={frequency} options={FREQUENCIES} onChange={(v) => setFrequency(Number(v))} />
              </Field>
              {isMonthly && (
                <Field label="Día de pago" className="flex-1">
                  <NumberInput maxLength={2} value={day} onChangeText={setDay} />
                </Field>
              )}
            </View>
          )}

          <Field
            label={isRecurring ? 'Primer pago por recibir' : 'Se espera el'}
            hint={isRecurring && isMonthly ? 'Si cambias el día, el primer pago se ajusta a ese día.' : undefined}
          >
            <DateField value={date} onChange={setDate} />
          </Field>

          {isRecurring && (
            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-neutral-700">Cambios de monto programados</Text>
                <Pressable
                  onPress={() => setSteps((prev) => [...prev, { effectiveFrom: '', amount: '' }])}
                  hitSlop={6}
                  className="flex-row items-center gap-1"
                >
                  <Plus size={14} color={colors.green700} />
                  <Text className="text-xs font-bold text-green-700">Agregar</Text>
                </Pressable>
              </View>
              {steps.length === 0 ? (
                <Text className="text-xs text-neutral-500">Ninguno: todos los pagos son del mismo monto.</Text>
              ) : (
                steps.map((s, i) => (
                  <View key={i} className="flex-row items-center gap-2">
                    <View className="flex-1">
                      <DateField value={s.effectiveFrom} onChange={(v) => updateStep(i, 'effectiveFrom', v)} />
                    </View>
                    <View className="flex-1">
                      <NumberInput placeholder="Monto" value={s.amount} onChangeText={(v) => updateStep(i, 'amount', v)} />
                    </View>
                    <Pressable
                      onPress={() => setSteps((prev) => prev.filter((_, idx) => idx !== i))}
                      accessibilityLabel="Quitar cambio"
                      hitSlop={6}
                      className="rounded-lg p-2 active:bg-red-50"
                    >
                      <Trash2 size={16} color={colors.neutral400} />
                    </Pressable>
                  </View>
                ))
              )}
              <Text className="text-[11px] text-neutral-400">Cada monto rige desde su fecha hasta el siguiente cambio.</Text>
            </View>
          )}

          {!!error && <ErrorNote>{error}</ErrorNote>}

          <DarkButton onPress={handleSubmit} loading={saving}>
            Guardar y confirmar
          </DarkButton>
        </View>
      )}
    </ModalSheet>
  );
}
