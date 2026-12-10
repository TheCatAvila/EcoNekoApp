import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { ChevronLeft, Landmark, Plus } from 'lucide-react-native';
import { getErrorMessage } from '../../lib/apiClient';
import {
  TRANSFER_KIND_LABELS,
  deleteTransferInfo,
  formatRut,
  getTransferInfo,
  rutError,
  saveTransferInfo,
  type TransferAccountKind,
  type TransferInfo,
  type TransferInfoOverview,
} from '../../services/transferInfoService';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { Checkbox, ErrorNote, Field, Input, Select } from '../ui/form';
import { confirm } from '../ui/feedback';
import { colors } from '../ui/theme';
import TransferInfoDetails from './TransferInfoDetails';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Abre directo en esta cuenta (desde su tarjeta en Cuentas). Sin cuenta, muestra todas. */
  accountId?: number | null;
}

type ViewState = { kind: 'list' } | { kind: 'edit'; accountId: number };

interface FormState {
  holderName: string;
  holderRut: string;
  bankName: string;
  accountKind: TransferAccountKind;
  accountNumber: string;
  email: string;
  isDefault: boolean;
}

const KIND_OPTIONS = (Object.keys(TRANSFER_KIND_LABELS) as TransferAccountKind[]).map((k) => ({
  value: k,
  label: TRANSFER_KIND_LABELS[k],
}));

/**
 * Datos de transferencia: se guardan una vez por cuenta y se copian o comparten sin abrir la app del banco.
 * NekoAI también los muestra en pantalla si se los pides por chat o en la llamada ("pásame mis datos").
 */
export default function TransferInfoModal({ open, onClose, accountId }: Props) {
  const [data, setData] = useState<TransferInfoOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewState>({ kind: 'list' });
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const overview = await getTransferInfo();
      setData(overview);
      setError(null);
      return overview;
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar tus datos de transferencia.'));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const startEdit = useCallback((overview: TransferInfoOverview, id: number) => {
    const existing = overview.items.find((i) => i.accountId === id);
    const candidate = overview.withoutData.find((c) => c.accountId === id);
    setForm(
      existing
        ? {
            holderName: existing.holderName,
            holderRut: existing.holderRut,
            bankName: existing.bankName,
            accountKind: existing.accountKind,
            accountNumber: existing.accountNumber,
            email: existing.email ?? '',
            isDefault: existing.isDefault,
          }
        : {
            holderName: overview.suggestedHolderName,
            holderRut: overview.items[0]?.holderRut ?? '',
            bankName: candidate?.bankName ?? '',
            accountKind: candidate?.suggestedKind ?? 'corriente',
            accountNumber: '',
            email: overview.suggestedEmail ?? '',
            isDefault: overview.items.length === 0,
          },
    );
    setError(null);
    setView({ kind: 'edit', accountId: id });
  }, []);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setView({ kind: 'list' });
    setForm(null);
    load().then((overview) => {
      // Desde la tarjeta de una cuenta sin datos: directo al formulario
      if (overview && accountId && !overview.items.some((i) => i.accountId === accountId)) startEdit(overview, accountId);
    });
  }, [open, accountId, load, startEdit]);

  const handleSave = async () => {
    if (!form || view.kind !== 'edit') return;
    if (!form.holderName.trim() || !form.bankName.trim() || !form.accountNumber.trim()) {
      setError('Completa el titular, el banco y el número de cuenta.');
      return;
    }
    const rutProblem = rutError(form.holderRut);
    if (rutProblem) {
      setError(`RUT: ${rutProblem}`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveTransferInfo(view.accountId, {
        holderName: form.holderName.trim(),
        holderRut: form.holderRut,
        bankName: form.bankName.trim() || null,
        accountKind: form.accountKind,
        accountNumber: form.accountNumber.trim(),
        email: form.email.trim() || null,
        isDefault: form.isDefault,
      });
      await load();
      setView({ kind: 'list' });
      setForm(null);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudieron guardar los datos.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (info: TransferInfo) => {
    const ok = await confirm('Borrar datos de transferencia', `¿Borrar los datos de ${info.accountName}?`, {
      confirmText: 'Borrar',
    });
    if (!ok) return;
    setDeleting(info.accountId);
    try {
      await deleteTransferInfo(info.accountId);
      await load();
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'No se pudieron borrar los datos.'));
    } finally {
      setDeleting(null);
    }
  };

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  // Desde una cuenta con datos, se muestra solo esa
  const items = data?.items ?? [];
  const focused = accountId ? items.filter((i) => i.accountId === accountId) : [];
  const shown = focused.length > 0 ? focused : items;
  const editingName =
    view.kind === 'edit'
      ? (items.find((i) => i.accountId === view.accountId)?.accountName ??
        data?.withoutData.find((c) => c.accountId === view.accountId)?.accountName)
      : null;
  const canGoBack = view.kind === 'edit' && items.length + (data?.withoutData.length ?? 0) > 1;

  return (
    <ModalSheet open={open} onClose={onClose}>
      <View className="gap-5">
        {/* Encabezado */}
        <View className="flex-row items-center gap-3 pr-8">
          {canGoBack ? (
            <Pressable
              onPress={() => {
                setView({ kind: 'list' });
                setError(null);
              }}
              accessibilityLabel="Volver"
              className="h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 active:bg-neutral-200"
            >
              <ChevronLeft size={20} color={colors.neutral600} />
            </Pressable>
          ) : (
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-green-100">
              <Landmark size={20} color={colors.green700} />
            </View>
          )}
          <View className="flex-1">
            <Text className="text-lg font-bold text-neutral-900">
              {view.kind === 'edit' ? `Datos de ${editingName ?? 'la cuenta'}` : 'Mis datos de transferencia'}
            </Text>
            <Text className="text-xs text-neutral-500">
              {view.kind === 'edit'
                ? 'Los guardas una vez y los copias cuando quieras, sin abrir la app del banco.'
                : 'Cópialos o compártelos en un toque. También puedes pedírselos a NekoAI.'}
            </Text>
          </View>
        </View>

        {loading && (
          <View className="items-center py-8">
            <ActivityIndicator color={colors.neutral400} />
          </View>
        )}

        {!loading && !!error && <ErrorNote>{error}</ErrorNote>}

        {/* Lista */}
        {!loading && data && view.kind === 'list' && (
          <View className="gap-3">
            {shown.length === 0 && data.withoutData.length > 0 && (
              <Text className="text-sm text-neutral-500">
                Todavía no guardas datos de transferencia. Elige una cuenta para agregarlos.
              </Text>
            )}

            {shown.map((info) => (
              <TransferInfoDetails
                key={info.accountId}
                info={info}
                onEdit={() => startEdit(data, info.accountId)}
                onDelete={() => handleDelete(info)}
                deleting={deleting === info.accountId}
              />
            ))}

            {focused.length > 0 && items.length > 1 && (
              <Text className="text-xs text-neutral-500">
                También tienes datos de {items.length - 1} cuenta{items.length - 1 === 1 ? '' : 's'} más en "Mis datos" de
                Cuentas.
              </Text>
            )}

            {focused.length === 0 && data.withoutData.length > 0 && (
              <View className="pt-2">
                <Text className="mb-2 text-xs font-bold uppercase tracking-wide text-neutral-400">Agregar datos de</Text>
                <View className="flex-row flex-wrap gap-2">
                  {data.withoutData.map((c) => (
                    <Pressable
                      key={c.accountId}
                      onPress={() => startEdit(data, c.accountId)}
                      className="flex-row items-center gap-1.5 rounded-xl bg-neutral-100 px-3 py-2 active:bg-neutral-200"
                    >
                      <Plus size={14} color={colors.neutral700} />
                      <Text className="text-xs font-bold text-neutral-700">{c.accountName}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {items.length === 0 && data.withoutData.length === 0 && (
              <Text className="text-sm text-neutral-500">
                Agrega primero una cuenta corriente, vista, prepago o de ahorro: esas son las que reciben transferencias.
              </Text>
            )}
          </View>
        )}

        {/* Formulario */}
        {!loading && form && view.kind === 'edit' && (
          <View className="gap-4">
            <Field label="Nombre del titular">
              <Input value={form.holderName} maxLength={100} onChangeText={(v) => update('holderName', v)} />
            </Field>
            <View className="flex-row gap-3">
              <Field label="RUT" className="flex-1">
                <Input
                  value={form.holderRut}
                  placeholder="12.345.678-9"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  onChangeText={(v) => update('holderRut', formatRut(v))}
                />
              </Field>
              <Field label="Banco" className="flex-1">
                <Input value={form.bankName} maxLength={60} onChangeText={(v) => update('bankName', v)} />
              </Field>
            </View>
            <View className="flex-row gap-3">
              <Field label="Tipo de cuenta" className="flex-1">
                <Select
                  value={form.accountKind}
                  options={KIND_OPTIONS}
                  onChange={(v) => v && update('accountKind', v)}
                />
              </Field>
              <Field label="N° de cuenta" className="flex-1">
                <Input
                  value={form.accountNumber}
                  maxLength={30}
                  keyboardType="number-pad"
                  onChangeText={(v) => update('accountNumber', v.replace(/[^0-9\- ]/g, ''))}
                />
              </Field>
            </View>
            <Field label="Correo (opcional)" hint="Para que te avisen cuando transfieran.">
              <Input
                value={form.email}
                maxLength={150}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                onChangeText={(v) => update('email', v)}
              />
            </Field>
            <View className="gap-1">
              <Checkbox
                checked={form.isDefault}
                onChange={(v) => update('isDefault', v)}
                label="Usar por defecto"
                labelClassName="text-sm font-bold text-neutral-800"
              />
              <Text className="pl-7 text-[11px] text-neutral-400">
                Es la que te muestra NekoAI cuando pides "mis datos" sin decir de qué cuenta.
              </Text>
            </View>

            <DarkButton onPress={handleSave} loading={saving}>
              Guardar datos
            </DarkButton>
          </View>
        )}
      </View>
    </ModalSheet>
  );
}
