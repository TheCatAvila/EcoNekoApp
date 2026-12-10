import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { formatGuideDate, payCard } from '../../services/guideService';
import type { Account } from '../../types/finance';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field, NumberInput, Select } from '../ui/form';

interface Props {
  card: Account | null;
  /** Todas las cuentas del usuario (se ofrecen las de dinero y ahorro como origen). */
  accounts: Account[];
  onClose: () => void;
  onSaved: (updated: Account) => void;
}

type PayKind = 'total' | 'minimum' | 'other';

const LAST_SOURCE_KEY = 'econeko_last_pay_source';
const SOURCE_TYPES = ['Checking', 'Prepaid', 'Cash', 'Savings'];

/**
 * v2 "Ya pagué": cuánto (total, mínimo u otro) y desde qué cuenta.
 * Deja "a pagar" en cero (si se pagó todo) y baja el saldo estimado de la cuenta de origen.
 * Reemplaza al modal antiguo de "Pagar tarjeta" (que registraba una transferencia).
 */
export default function PayCardModal({ card, accounts, onClose, onSaved }: Props) {
  const sources = useMemo(() => accounts.filter((a) => SOURCE_TYPES.includes(a.typeName)), [accounts]);

  const snapshot = card?.latestSnapshot;
  const pendingDue = snapshot?.amountDue != null ? snapshot.pendingDue : card?.paymentRequiredThisMonth ?? 0;
  const minimumDue = snapshot?.amountDue != null ? snapshot.minimumDue ?? null : null;
  const dueDate = snapshot?.dueDate ?? null;
  const isLine = card?.typeName === 'CreditLine';

  const [kind, setKind] = useState<PayKind>('total');
  const [otherAmount, setOtherAmount] = useState('');
  const [sourceId, setSourceId] = useState<number | ''>('');
  const [date, setDate] = useState(todayISO());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!card) return;
    let cancelled = false;
    AsyncStorage.getItem(LAST_SOURCE_KEY)
      .catch(() => null)
      .then((value) => {
        if (cancelled) return;
        const last = value ? Number(value) : null;
        const preferred = sources.find((s) => s.id === last) ?? (sources.length === 1 ? sources[0] : undefined);
        setSourceId(preferred?.id ?? '');
      });
    // Línea de crédito o sin monto a pagar: se paga "otro monto"
    setKind(isLine || pendingDue <= 0 ? 'other' : 'total');
    setOtherAmount(isLine ? String(Math.round(Math.max(card.balance, 0))) : '');
    setDate(todayISO());
    setError(null);
    return () => {
      cancelled = true;
    };
  }, [card, sources, isLine, pendingDue]);

  if (!card) return null;

  const amount = kind === 'total' ? pendingDue : kind === 'minimum' ? minimumDue ?? 0 : Number(otherAmount || 0);

  const handleSubmit = async () => {
    setError(null);
    if (!sourceId) return setError('Elige desde qué cuenta pagaste.');
    if (!amount || amount <= 0) return setError('Ingresa cuánto pagaste.');

    setSaving(true);
    try {
      const updated = await payCard<Account>(card.id, {
        amount,
        sourceAccountId: Number(sourceId),
        kind,
        paymentDate: date,
      });
      AsyncStorage.setItem(LAST_SOURCE_KEY, String(sourceId)).catch(() => undefined);
      onSaved(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos registrar el pago. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  };

  const option = (value: PayKind, title: string, detail: string, disabled = false) => (
    <Pressable
      key={value}
      onPress={() => setKind(value)}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: kind === value, disabled }}
      className={`flex-row items-start gap-3 rounded-2xl border p-3 ${
        kind === value ? 'border-neutral-900 bg-neutral-50' : 'border-neutral-200'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      <View
        className={`mt-0.5 h-4 w-4 items-center justify-center rounded-full border-2 ${
          kind === value ? 'border-neutral-900' : 'border-neutral-300'
        }`}
      >
        {kind === value && <View className="h-2 w-2 rounded-full bg-neutral-900" />}
      </View>
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-bold text-neutral-900">{title}</Text>
        <Text className="text-xs text-neutral-500">{detail}</Text>
      </View>
    </Pressable>
  );

  return (
    <ModalSheet open={card !== null} onClose={onClose}>
      <Text className="pr-8 text-xl font-black text-neutral-900">Ya pagué {card.name}</Text>
      <Text className="mb-5 mt-1 text-sm text-neutral-500">
        {isLine
          ? 'Cuéntanos cuánto devolviste a tu línea de crédito.'
          : dueDate
            ? `Tu estado de cuenta vence el ${formatGuideDate(dueDate)}.`
            : 'Cuéntanos cuánto pagaste.'}
      </Text>

      <View className="gap-4">
        {!isLine && (
          <View className="gap-2">
            {option('total', `Total: ${formatCLP(pendingDue)}`, 'Lo recomendado: así no pagas intereses.', pendingDue <= 0)}
            {minimumDue != null &&
              minimumDue > 0 &&
              option('minimum', `Mínimo: ${formatCLP(minimumDue)}`, 'Evita la mora, pero lo que queda cobra intereses.')}
            {option('other', 'Otro monto', 'Un abono parcial o un pago mayor.')}
          </View>
        )}

        {(kind === 'other' || isLine) && (
          <Field label="Monto pagado">
            <NumberInput value={otherAmount} onChangeText={setOtherAmount} placeholder="Ej: 150000" />
          </Field>
        )}

        {kind === 'minimum' && (
          <View className="rounded-xl border border-yellow-100 bg-yellow-50 px-3 py-2">
            <Text className="text-xs text-yellow-800">
              Pagar solo el mínimo deja {formatCLP(Math.max(pendingDue - (minimumDue ?? 0), 0))} sin pagar, y eso cobra
              intereses el próximo mes.
            </Text>
          </View>
        )}

        <Field label="¿Desde qué cuenta pagaste?">
          {sources.length === 0 ? (
            <Text className="text-sm text-neutral-500">Primero agrega una cuenta de dinero (corriente, vista o prepago).</Text>
          ) : (
            <Select
              value={sourceId}
              onChange={setSourceId}
              placeholder="Elige una cuenta"
              options={sources.map((s) => ({ value: s.id, label: s.name, description: formatCLP(s.balance) }))}
            />
          )}
        </Field>

        <Field label="Fecha del pago">
          <DateField value={date} onChange={setDate} maxDate={todayISO()} />
        </Field>

        {error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving} disabled={sources.length === 0}>
          {`Registrar pago de ${formatCLP(amount)}`}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
