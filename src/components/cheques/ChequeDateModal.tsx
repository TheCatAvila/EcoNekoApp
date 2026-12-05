import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { formatShortDate, todayISO } from '../../lib/dates';
import type { Cheque } from '../../services/chequesService';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field } from '../ui/form';

interface Props {
  cheque: Cheque;
  title: string;
  /** Explicación bajo el campo (qué pasa con el saldo). */
  description: string;
  submitLabel: string;
  /** Fecha inicial 'YYYY-MM-DD'. */
  initialDate: string;
  onClose: () => void;
  /** Recibe la fecha elegida. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (date: string) => Promise<unknown>;
}

/**
 * Etapa 6b: elegir la fecha real al cobrar, depositar, anular o protestar un cheque, o corregirla después.
 * Antes siempre quedaba la fecha de hoy.
 */
export default function ChequeDateModal({ cheque, title, description, submitLabel, initialDate, onClose, onSubmit }: Props) {
  const today = todayISO();
  const issue = cheque.issueDate.slice(0, 10);
  const cashDate = cheque.cashDate.slice(0, 10);
  const [date, setDate] = useState(initialDate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (date > today) return setError('La fecha no puede ser futura.');
    if (date < issue) return setError(`La fecha no puede ser anterior a la emisión (${formatShortDate(issue)}).`);
    setSaving(true);
    setError(null);
    try {
      await onSubmit(date);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo actualizar el cheque.'));
      setSaving(false);
    }
  };

  const quick = [
    { label: 'Hoy', value: today },
    ...(cashDate <= today && cashDate !== today ? [{ label: `Fecha del cheque (${formatShortDate(cashDate)})`, value: cashDate }] : []),
  ];

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">{title}</Text>
      <Text className="mb-5 text-sm text-neutral-500">
        N° {cheque.number} · {cheque.counterpartName} · {formatCLP(cheque.amount)}
      </Text>
      <View className="gap-4">
        <Field label="Fecha" hint={description}>
          <DateField value={date} onChange={setDate} minDate={issue} maxDate={today} />
        </Field>
        <View className="flex-row flex-wrap gap-2">
          {quick.map((q) => (
            <Pressable
              key={q.label}
              onPress={() => setDate(q.value)}
              className={`rounded-xl border px-3 py-1.5 ${date === q.value ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-200'}`}
            >
              <Text className={`text-xs font-bold ${date === q.value ? 'text-white' : 'text-neutral-700'}`}>{q.label}</Text>
            </Pressable>
          ))}
        </View>
        {!!error && <ErrorNote>{error}</ErrorNote>}
        <DarkButton onPress={handleSubmit} loading={saving}>
          {submitLabel}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
