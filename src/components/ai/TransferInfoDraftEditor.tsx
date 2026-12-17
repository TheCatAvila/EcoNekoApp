import { useState } from 'react';
import { Text, View } from 'react-native';
import { getErrorMessage } from '../../lib/apiClient';
import type { AiDraft, TransferInfoDraftPayload } from '../../services/aiDraftsService';
import { TRANSFER_KIND_LABELS, formatRut, rutError, type TransferAccountKind } from '../../services/transferInfoService';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { Checkbox, ErrorNote, Field, Input, Select } from '../ui/form';

interface Props {
  draft: Extract<AiDraft, { type: 'transferInfo' }>;
  onClose: () => void;
  /** Confirma con los datos editados; si lanza error, el modal sigue abierto. */
  onSubmit: (payload: TransferInfoDraftPayload) => Promise<unknown>;
}

const KIND_OPTIONS = (Object.entries(TRANSFER_KIND_LABELS) as [TransferAccountKind, string][]).map(([value, label]) => ({
  value,
  label,
}));

/** Revisar y corregir los datos de transferencia que NekoAI entendió, antes de guardarlos. */
export default function TransferInfoDraftEditor({ draft, onClose, onSubmit }: Props) {
  const p = draft.payload;
  const [form, setForm] = useState({
    holderName: p.holderName,
    holderRut: formatRut(p.holderRut),
    bankName: p.bankName ?? '',
    accountKind: p.accountKind,
    accountNumber: p.accountNumber,
    email: p.email ?? '',
    isDefault: p.isDefault,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rutProblem = form.holderRut ? rutError(form.holderRut) : 'Escribe el RUT del titular.';

  const handleSubmit = async () => {
    if (!form.holderName.trim()) return setError('Escribe el nombre del titular.');
    if (rutProblem) return setError(rutProblem);
    if ((form.accountNumber.match(/\d/g) ?? []).length < 4) return setError('Escribe el número de cuenta.');

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        ...p,
        holderName: form.holderName.trim(),
        holderRut: form.holderRut,
        bankName: form.bankName.trim() || null,
        accountKind: form.accountKind,
        accountNumber: form.accountNumber.replace(/\s+/g, ' ').trim(),
        email: form.email.trim() || null,
        isDefault: form.isDefault,
      });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudieron guardar los datos.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">Datos de transferencia</Text>
      <Text className="mb-5 text-sm text-neutral-500">
        {p.accountName}
        {p.replacesExisting ? ' · reemplazan los que tenías guardados' : ''}
      </Text>

      <View className="gap-4">
        <Field label="Titular">
          <Input value={form.holderName} onChangeText={(v) => setForm({ ...form, holderName: v })} />
        </Field>
        <Field label="RUT">
          <Input
            value={form.holderRut}
            autoCapitalize="characters"
            onChangeText={(v) => setForm({ ...form, holderRut: formatRut(v) })}
          />
          {form.holderRut.length >= 8 && !!rutProblem && <Text className="mt-1 text-xs text-red-600">{rutProblem}</Text>}
        </Field>
        <Field label="Banco">
          <Input value={form.bankName} onChangeText={(v) => setForm({ ...form, bankName: v })} />
        </Field>
        <Field label="Tipo">
          <Select
            value={form.accountKind}
            onChange={(v) => v && setForm({ ...form, accountKind: v })}
            options={KIND_OPTIONS}
          />
        </Field>
        <Field label="N° de cuenta">
          <Input
            keyboardType="number-pad"
            value={form.accountNumber}
            onChangeText={(v) => setForm({ ...form, accountNumber: v.replace(/[^0-9 -]/g, '') })}
          />
        </Field>
        <Field label="Correo (opcional)">
          <Input
            keyboardType="email-address"
            autoCapitalize="none"
            value={form.email}
            onChangeText={(v) => setForm({ ...form, email: v })}
          />
        </Field>
        <Checkbox
          checked={form.isDefault}
          onChange={(v) => setForm({ ...form, isDefault: v })}
          label="Usar como mis datos principales"
        />

        {!!error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving}>
          Guardar datos
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
