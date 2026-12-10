import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { formatGuideDate } from '../../services/guideService';
import { markCommitmentPaid, paidActionLabel, type Commitment } from '../../services/commitmentsService';
import type { Account } from '../../types/finance';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field, NumberInput, Select } from '../ui/form';

interface Props {
  commitment: Commitment | null;
  accounts: Account[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

const MONEY_TYPES = ['Checking', 'Prepaid', 'Cash', 'Savings'];

/**
 * v2 "Ya lo pagué" / "Ya se cobró" / "Ya lo recibí".
 * - Desde una cuenta de dinero o crédito: monto, fecha y cuenta (registra el gasto o paga la cuota).
 * - En tarjeta o cheque: solo la fecha (el movimiento llega con el estado de cuenta o lo registra el cheque).
 */
export default function MarkPaidModal({ commitment, accounts, onClose, onSaved }: Props) {
  const moneyAccounts = useMemo(() => accounts.filter((a) => MONEY_TYPES.includes(a.typeName)), [accounts]);

  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [sourceId, setSourceId] = useState<number | ''>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!commitment) return;
    setAmount(String(Math.round(commitment.amount)));
    setDate(todayISO());
    const preferred =
      moneyAccounts.find((a) => a.id === commitment.accountId) ?? (moneyAccounts.length === 1 ? moneyAccounts[0] : undefined);
    setSourceId(preferred?.id ?? '');
    setError(null);
  }, [commitment, moneyAccounts]);

  if (!commitment) return null;

  const isLoan = commitment.source === 'loan';
  const isCheque = commitment.source === 'cheque';
  const simple = commitment.isCardCharged || isCheque;
  const action = paidActionLabel(commitment);

  const handleSubmit = async () => {
    setError(null);
    const value = Number(amount);
    if (!simple && !value) return setError('Ingresa el monto.');
    if (!simple && !sourceId) return setError('Elige desde qué cuenta pagaste.');

    setSaving(true);
    try {
      const result = await markCommitmentPaid(commitment.source, commitment.id, {
        paidOn: date,
        amount: simple ? null : value,
        sourceAccountId: simple ? null : Number(sourceId),
      });
      onSaved(result?.message ?? 'Listo.');
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos registrarlo. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open={commitment !== null} onClose={onClose}>
      <Text className="pr-8 text-xl font-black text-neutral-900">
        {action}: {commitment.name}
      </Text>
      <Text className="mb-5 mt-1 text-sm text-neutral-500">
        {commitment.isCardCharged
          ? `Lo marcamos como cobrado en tu ${commitment.cardName ?? commitment.accountName}. El gasto aparece cuando subas su estado de cuenta.`
          : isCheque
            ? commitment.isIncome
              ? `Lo sumamos a ${commitment.accountName} como depositado.`
              : `Lo descontamos de ${commitment.accountName} como cobrado.`
            : isLoan
              ? `Cuota ${(commitment.paidInstallments ?? 0) + 1} de ${commitment.totalInstallments}: baja tu deuda y la plata sale de la cuenta que elijas.`
              : `Registramos el gasto y pasamos al próximo cobro${commitment.dueDate ? ` (era el ${formatGuideDate(commitment.dueDate)})` : ''}.`}
      </Text>

      <View className="gap-4">
        {!simple && (
          <>
            <Field label="Monto pagado" hint={`El compromiso es de ${formatCLP(commitment.amount)}: cámbialo si pagaste otro monto.`}>
              <NumberInput value={amount} onChangeText={setAmount} />
            </Field>
            <Field label="¿Desde qué cuenta?">
              <Select
                value={sourceId}
                onChange={setSourceId}
                placeholder="Elige una cuenta"
                options={moneyAccounts.map((a) => ({ value: a.id, label: a.name, description: formatCLP(a.balance) }))}
              />
            </Field>
          </>
        )}

        <Field label="Fecha">
          <DateField value={date} onChange={setDate} maxDate={todayISO()} />
        </Field>

        {error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving}>
          {action}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
