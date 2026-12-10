import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { todayISO } from '../../lib/dates';
import type { CategoryItem } from '../../services/categoriesService';
import {
  createCommitment,
  updateCommitment,
  type Commitment,
  type CommitmentFrequency,
  type EditableKind,
} from '../../services/commitmentsService';
import type { Account } from '../../types/finance';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field, Input, NumberInput, Select } from '../ui/form';

interface Props {
  open: boolean;
  /** Compromiso a editar (solo suscripciones, cuentas, arriendo u otros). */
  editing?: Commitment | null;
  accounts: Account[];
  categories: CategoryItem[];
  onClose: () => void;
  onSaved: () => void;
}

const KINDS: { key: EditableKind; label: string; hint: string; categoryId: number }[] = [
  { key: 'subscription', label: 'Suscripción', hint: 'Netflix, Spotify, gimnasio', categoryId: 7 },
  { key: 'bill', label: 'Cuenta básica', hint: 'Luz, agua, gas, internet, celular', categoryId: 4 },
  { key: 'rent', label: 'Arriendo', hint: 'Arriendo, dividendo o pensión', categoryId: 4 },
  { key: 'other', label: 'Otro', hint: 'Mesada, cuota de un curso, lo que sea', categoryId: 11 },
];

const FREQUENCIES: { value: CommitmentFrequency; label: string }[] = [
  { value: 'monthly', label: 'Cada mes' },
  { value: 'weekly', label: 'Cada semana' },
  { value: 'yearly', label: 'Cada año' },
  { value: 'once', label: 'Una sola vez' },
];

/** Nuevo o editar: suscripción, cuenta básica, arriendo u otro compromiso. */
export default function CommitmentFormModal({ open, editing, accounts, categories, onClose, onSaved }: Props) {
  const payable = useMemo(() => accounts.filter((a) => a.typeName !== 'Loan'), [accounts]);
  const expenseCategories = useMemo(() => categories.filter((c) => (c.typeCode ?? 2) === 2), [categories]);

  const [kind, setKind] = useState<EditableKind>('subscription');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<CommitmentFrequency>('monthly');
  const [nextDate, setNextDate] = useState(todayISO());
  const [accountId, setAccountId] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setKind((['subscription', 'bill', 'rent', 'other'] as string[]).includes(editing.kind) ? (editing.kind as EditableKind) : 'other');
      setName(editing.name);
      setAmount(String(Math.round(editing.amount)));
      setFrequency(editing.frequency ?? 'monthly');
      setNextDate(editing.dueDate ?? todayISO());
      setAccountId(editing.accountId ?? '');
      setCategoryId(editing.categoryId ?? '');
    } else {
      setKind('subscription');
      setName('');
      setAmount('');
      setFrequency('monthly');
      setNextDate(todayISO());
      setAccountId(payable.length === 1 ? payable[0].id : '');
      setCategoryId('');
    }
    setError(null);
  }, [open, editing, payable]);

  const selectedAccount = payable.find((a) => a.id === accountId);
  const onCard = selectedAccount?.isCreditAccount ?? false;
  const kindInfo = KINDS.find((k) => k.key === kind);

  const handleSubmit = async () => {
    setError(null);
    const value = Number(amount);
    if (!name.trim()) return setError('Ponle un nombre.');
    if (!value) return setError('Ingresa el monto.');
    if (!accountId) return setError('Elige con qué lo pagas.');
    if (!nextDate) return setError('Elige la fecha del próximo cobro.');

    const input = {
      name,
      amount: value,
      kind,
      frequency,
      nextBillingDate: nextDate,
      executionDay: Number(nextDate.slice(8, 10)),
      accountId: Number(accountId),
      // Si la cuenta tiene una sola tarjeta, el cobro queda en ella
      cardId: selectedAccount?.cards.length === 1 ? selectedAccount.cards[0].id : null,
      categoryId: categoryId ? Number(categoryId) : kindInfo?.categoryId ?? null,
    };

    setSaving(true);
    try {
      if (editing) await updateCommitment(editing.id, input);
      else await createCommitment(input);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos guardar el compromiso. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open={open} onClose={onClose}>
      <Text className="pr-8 text-xl font-black text-neutral-900">{editing ? 'Editar compromiso' : 'Nuevo compromiso'}</Text>
      <Text className="mb-5 mt-1 text-sm text-neutral-500">
        Plata que ya sabes que vas a pagar. EcoNeko la aparta de lo que te queda para que no te sorprenda.
      </Text>

      <View className="gap-4">
        <View className="flex-row flex-wrap gap-2">
          {KINDS.map((k) => (
            <Pressable
              key={k.key}
              onPress={() => setKind(k.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: kind === k.key }}
              className={`w-[48%] rounded-2xl border p-3 ${kind === k.key ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200'}`}
            >
              <Text className="text-sm font-bold text-neutral-900">{k.label}</Text>
              <Text className="text-[11px] text-neutral-500">{k.hint}</Text>
            </Pressable>
          ))}
        </View>

        <Field label="Nombre">
          <Input value={name} onChangeText={setName} placeholder={kindInfo?.hint.split(',')[0]} />
        </Field>

        <View className="flex-row gap-3">
          <Field label="Monto" className="flex-1">
            <NumberInput value={amount} onChangeText={setAmount} />
          </Field>
          <Field label="¿Cada cuánto?" className="flex-1">
            <Select value={frequency} options={FREQUENCIES} onChange={(v) => v && setFrequency(v)} />
          </Field>
        </View>

        <Field label={frequency === 'once' ? 'Fecha del pago' : 'Próximo cobro'}>
          <DateField value={nextDate} onChange={setNextDate} />
        </Field>

        <Field
          label="¿Con qué lo pagas?"
          hint={
            onCard
              ? 'En tarjeta: viene dentro de su estado de cuenta, así que solo te lo mostramos.'
              : 'Desde una cuenta: lo apartamos de lo que te queda hasta que toques "Ya lo pagué".'
          }
        >
          <Select
            value={accountId}
            onChange={setAccountId}
            placeholder="Elige una cuenta o tarjeta"
            options={payable.map((a) => ({ value: a.id, label: a.name }))}
          />
        </Field>

        <Field label="Categoría (opcional)">
          <Select
            value={categoryId}
            onChange={setCategoryId}
            emptyLabel={`La sugerida para ${kindInfo?.label.toLowerCase()}`}
            placeholder={`La sugerida para ${kindInfo?.label.toLowerCase()}`}
            options={expenseCategories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Field>

        {error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving}>
          {editing ? 'Guardar cambios' : 'Agregar compromiso'}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
