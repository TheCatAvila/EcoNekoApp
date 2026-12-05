import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { colors } from '../ui/theme';
import { Checkbox, DateField, ErrorNote, Field, Input, NumericValueInput, Select } from '../ui/form';
import type { AiDraft, ChequeDraftItem, ChequesDraftPayload } from '../../services/aiDraftsService';
import type { Account } from '../../types/finance';

interface Props {
  draft: Extract<AiDraft, { type: 'cheques' }>;
  onClose: () => void;
  /** Confirma con el contenido editado. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (payload: ChequesDraftPayload) => Promise<unknown>;
}

const LIQUID = ['Checking', 'Prepaid', 'Cash'];
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function SmallButton({ label, onPress, icon }: { label: string; onPress: () => void; icon?: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 active:border-neutral-900"
    >
      {icon}
      <Text className="text-xs font-bold text-neutral-700">{label}</Text>
    </Pressable>
  );
}

/** Editor del borrador de cheques (uno desde el chat o varios desde un listado). Cada cheque es una tarjeta. */
export default function ChequesDraftEditor({ draft, onClose, onSubmit }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ChequesDraftPayload>(() => clone(draft.payload));

  useEffect(() => {
    request<Account[]>('/Accounts/me', { auth: true })
      .then((list) => setAccounts((list ?? []).filter((a) => LIQUID.includes(a.typeName))))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const setItem = (index: number, patch: Partial<ChequeDraftItem>) =>
    setPayload((prev) => ({ ...prev, items: prev.items.map((c, i) => (i === index ? { ...c, ...patch } : c)) }));

  const removeItem = (index: number) => setPayload((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));

  const today = todayISO();
  const addItem = () =>
    setPayload((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          include: true,
          direction: 1,
          number: '',
          counterpartName: '',
          amount: 0,
          issueDate: today,
          cashDate: today,
          possibleDuplicate: false,
        },
      ],
    }));

  const included = payload.items.filter((c) => c.include);
  const account = accounts.find((a) => a.id === payload.accountId);
  const hasIssued = included.some((c) => c.direction === 1);
  const cashedIncluded = included.filter((c) => c.cashed);
  const anyPast = payload.items.some((c) => c.cashDate < today);

  // Etapa 6b: atajos para planes de pago (ej: "solo se cobraron hasta octubre")
  const onlyCashed = () => setPayload((prev) => ({ ...prev, items: prev.items.map((c) => ({ ...c, include: !!c.cashed })) }));
  const markPastAsCashed = () =>
    setPayload((prev) => ({
      ...prev,
      items: prev.items.map((c) => (c.cashDate < today ? { ...c, cashed: true, cashedDate: c.cashedDate ?? c.cashDate } : c)),
    }));

  const handleSubmit = async () => {
    setError(null);
    if (!payload.accountId) return setError('Elige la cuenta de los cheques.');
    if (included.length === 0) return setError('Marca al menos un cheque para registrar.');
    const incomplete = included.find((c) => !c.number.trim() || !c.counterpartName.trim() || !(c.amount > 0));
    if (incomplete) return setError('Cada cheque marcado necesita número, nombre y monto.');
    if (included.some((c) => c.cashDate < c.issueDate)) return setError('La fecha de cobro no puede ser antes de la emisión.');
    if (hasIssued && account && account.typeName !== 'Checking') {
      return setError('Los cheques emitidos deben salir de una cuenta corriente.');
    }
    const badCashed = cashedIncluded.find((c) => {
      const on = c.cashedDate ?? c.cashDate;
      return on > today || on < c.issueDate;
    });
    if (badCashed) return setError(`La fecha de cobro del cheque N° ${badCashed.number} debe estar entre su emisión y hoy.`);

    setSaving(true);
    try {
      await onSubmit({ ...payload, accountName: account?.name ?? payload.accountName });
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo confirmar el borrador.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">Revisar y confirmar</Text>
      <Text className="mb-6 text-sm text-neutral-500">
        Cheques{payload.sourceFileName ? ` · ${payload.sourceFileName}` : ''}
      </Text>

      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : (
        <View className="gap-5">
          <Field label="Cuenta" hint="Emitidos: la cuenta corriente de la que salen. Recibidos: donde los depositarás.">
            <Select
              value={payload.accountId || ''}
              options={accounts.map((a) => ({ value: a.id, label: a.name, description: a.bankName ?? undefined }))}
              placeholder="Selecciona una cuenta"
              onChange={(v) => setPayload({ ...payload, accountId: Number(v) })}
            />
          </Field>

          <View className="gap-2">
            <Text className="text-sm font-bold text-neutral-700">
              {included.length} de {payload.items.length} marcados · {formatCLP(included.reduce((s, c) => s + c.amount, 0))}
              {cashedIncluded.length > 0 && (
                <Text className="font-semibold text-neutral-500"> · {cashedIncluded.length} ya cobrados</Text>
              )}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {anyPast && <SmallButton label="Cobrados los ya vencidos" onPress={markPastAsCashed} />}
              {payload.items.some((c) => c.cashed) && payload.items.some((c) => !c.cashed) && (
                <SmallButton label="Solo los ya cobrados" onPress={onlyCashed} />
              )}
              <SmallButton label="Agregar cheque" onPress={addItem} icon={<Plus size={14} color={colors.neutral700} />} />
            </View>
          </View>

          {payload.items.map((c, index) => (
            <View key={index} className={`gap-2 rounded-2xl border border-neutral-100 bg-white p-3 ${c.include ? '' : 'opacity-60'}`}>
              <View className="flex-row items-center justify-between">
                <Checkbox checked={c.include} onChange={(include) => setItem(index, { include })} label="Registrar este cheque" />
                <Pressable onPress={() => removeItem(index)} accessibilityLabel="Quitar cheque" hitSlop={6} className="rounded-lg p-1.5">
                  <Trash2 size={16} color={colors.neutral400} />
                </Pressable>
              </View>
              <View className="flex-row gap-2">
                <View className="flex-1">
                  <Select
                    value={c.direction}
                    options={[
                      { value: 1, label: 'Emitido' },
                      { value: 2, label: 'Recibido' },
                    ]}
                    onChange={(v) => setItem(index, { direction: Number(v) as 1 | 2 })}
                  />
                </View>
                <View className="flex-1">
                  <Input placeholder="N°" maxLength={30} value={c.number} onChangeText={(number) => setItem(index, { number })} />
                </View>
              </View>
              <Input
                placeholder={c.direction === 2 ? 'De' : 'A nombre de'}
                maxLength={120}
                value={c.counterpartName}
                onChangeText={(counterpartName) => setItem(index, { counterpartName })}
              />
              {c.direction === 2 && (
                <Input
                  placeholder="Banco del cheque"
                  maxLength={100}
                  value={c.drawerBankName ?? ''}
                  onChangeText={(v) => setItem(index, { drawerBankName: v || null })}
                />
              )}
              {c.possibleDuplicate && <Text className="text-[10px] font-semibold text-green-700">Ya estaba registrado</Text>}
              <Field label="Monto">
                <NumericValueInput value={c.amount || null} onChangeValue={(amount) => setItem(index, { amount })} />
              </Field>
              <View className="flex-row gap-2">
                <Field label="Emisión" className="flex-1">
                  <DateField value={c.issueDate} onChange={(issueDate) => setItem(index, { issueDate })} />
                </Field>
                <Field label="Cobro" className="flex-1">
                  <DateField value={c.cashDate} onChange={(cashDate) => setItem(index, { cashDate })} />
                </Field>
              </View>
              <Checkbox
                checked={!!c.cashed}
                onChange={(checked) =>
                  setItem(index, {
                    cashed: checked,
                    cashedDate: checked ? c.cashedDate ?? (c.cashDate <= today ? c.cashDate : today) : null,
                  })
                }
                label={c.direction === 2 ? 'Ya se depositó' : 'Ya se cobró'}
                labelClassName="text-xs font-semibold text-neutral-600"
              />
              {c.cashed && (
                <Field label="Fecha real del cobro">
                  <DateField value={c.cashedDate ?? c.cashDate} onChange={(cashedDate) => setItem(index, { cashedDate })} />
                </Field>
              )}
            </View>
          ))}

          <Text className="text-[11px] text-neutral-500">
            Los marcados como cobrados se descuentan (o suman, si son recibidos) en su fecha de cobro al confirmar. El resto no
            mueve saldo hasta que los marques en la sección Cheques.
          </Text>
          {cashedIncluded.length > 0 && (
            <View className="flex-row gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
              <AlertTriangle size={14} color={colors.amber600} style={{ marginTop: 1 }} />
              <Text className="flex-1 text-[11px] text-amber-900">
                {cashedIncluded.length} cheque{cashedIncluded.length === 1 ? '' : 's'} por{' '}
                {formatCLP(cashedIncluded.reduce((s, c) => s + c.amount, 0))} van a mover el saldo de la cuenta. Si tu saldo en
                EcoNeko ya refleja esos pagos, desmárcalos como cobrados para no descontarlos dos veces.
              </Text>
            </View>
          )}

          {!!error && <ErrorNote>{error}</ErrorNote>}

          <DarkButton onPress={handleSubmit} loading={saving}>
            {`Registrar ${included.length} cheque${included.length === 1 ? '' : 's'}`}
          </DarkButton>
        </View>
      )}
    </ModalSheet>
  );
}
