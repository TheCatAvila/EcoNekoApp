import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Camera, ChevronDown, ChevronUp, CircleHelp, Plus, Trash2 } from 'lucide-react-native';
import { getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { todayISO } from '../../lib/dates';
import { formatGuideDate, monthLabel, recordSnapshot, type MonthAmount } from '../../services/guideService';
import { getDrafts, type AiDraft } from '../../services/aiDraftsService';
import {
  DOCUMENT_MIME_TYPES,
  MAX_DOCUMENT_BYTES,
  processDocument,
  uploadDocument,
} from '../../services/documentsService';
import type { Account } from '../../types/finance';
import DraftCard from '../ai/DraftCard';
import BankGuideModal from '../habit/BankGuideModal';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field, NumberInput, Select } from '../ui/form';
import { colors } from '../ui/theme';

interface Props {
  account: Account | null;
  onClose: () => void;
  /** Cuenta actualizada (o null si se actualizó confirmando un borrador de un documento). */
  onSaved: (updated: Account | null) => void;
}

interface InstallmentRow {
  /** 'YYYY-MM' */
  month: string;
  amount: string;
}

/** Mes siguiente al de una fecha 'YYYY-MM-DD' (o al de hoy), como 'YYYY-MM'. */
const nextMonthOf = (iso?: string | null, offset = 1) => {
  const base = iso ? new Date(`${iso.slice(0, 10)}T12:00:00`) : new Date();
  const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Meses que se pueden elegir para las cuotas: los próximos 24 (en web era un <input type="month">). */
const MONTH_OPTIONS = Array.from({ length: 24 }, (_, i) => {
  const value = nextMonthOf(null, i + 1);
  const [y, m] = value.split('-').map(Number);
  const label = monthLabel(m);
  return { value, label: `${label.charAt(0).toUpperCase()}${label.slice(1)} ${y}` };
});

const toNumber = (value: string) => {
  const clean = value.replace(/[^\d-]/g, '');
  return clean === '' || clean === '-' ? null : Number(clean);
};

/**
 * v2 "Actualizar saldo": una foto de lo que dice el banco hoy.
 * - Dinero, ahorro y créditos: un solo número.
 * - Tarjetas: cupo usado (y cupo total); el estado de cuenta es opcional. Si no se completa,
 *   se mantiene el anterior (foto parcial).
 */
export default function UpdateBalanceModal({ account, onClose, onSaved }: Props) {
  const isCredit = account?.isCreditAccount ?? false;
  const isCard = account?.typeName === 'CreditCard';
  const previous = account?.latestSnapshot ?? null;

  const [balance, setBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [showStatement, setShowStatement] = useState(false);
  const [amountDue, setAmountDue] = useState('');
  const [minimumDue, setMinimumDue] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [billingDate, setBillingDate] = useState('');
  const [installments, setInstallments] = useState<InstallmentRow[]>([]);
  const [showHelp, setShowHelp] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // v2: captura o PDF leído por NekoAI
  const [reading, setReading] = useState(false);
  const [docMessage, setDocMessage] = useState<string | null>(null);
  const [docDrafts, setDocDrafts] = useState<AiDraft[]>([]);

  useEffect(() => {
    if (!account) return;
    setBalance(String(Math.round(account.balance)));
    setCreditLimit(account.creditLimit != null ? String(Math.round(account.creditLimit)) : '');
    // Sin estado de cuenta previo, se abre la sección para invitar a completarlo
    setShowStatement(isCard && !(previous?.amountDue != null));
    setAmountDue('');
    setMinimumDue('');
    setDueDate('');
    setBillingDate('');
    setInstallments([]);
    setShowHelp(false);
    setError(null);
    setDocMessage(null);
    setDocDrafts([]);
  }, [account, isCard, previous?.amountDue]);

  if (!account) return null;

  const addInstallmentRow = () =>
    setInstallments((rows) => [
      ...rows,
      {
        month: rows.length > 0 ? nextMonthOf(`${rows[rows.length - 1].month}-01`) : nextMonthOf(dueDate || null),
        amount: '',
      },
    ]);

  const handlePickFile = async () => {
    let asset: DocumentPicker.DocumentPickerAsset | undefined;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: DOCUMENT_MIME_TYPES,
        multiple: false,
        copyToCacheDirectory: true,
      });
      asset = result.canceled ? undefined : result.assets?.[0];
    } catch {
      setError('No se pudo abrir el selector de archivos.');
      return;
    }
    if (!asset) return;
    if (asset.size && asset.size > MAX_DOCUMENT_BYTES) {
      setError('El archivo pesa más de 10 MB.');
      return;
    }

    setError(null);
    setDocMessage(null);
    setDocDrafts([]);
    setReading(true);
    try {
      const uploaded = await uploadDocument({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        size: asset.size,
      });
      const processed = await processDocument(uploaded.id, { accountId: account.id });
      const result = processed.result;
      setDocMessage(result?.error ?? result?.question ?? result?.message ?? processed.summary ?? null);
      if (result?.draftIds?.length) {
        const pending = await getDrafts('pending');
        setDocDrafts(pending.filter((d) => result.draftIds.includes(d.id)));
      }
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos leer el archivo. Prueba con otra captura o el PDF original.'));
    } finally {
      setReading(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);

    const balanceValue = toNumber(balance);
    if (balanceValue === null) {
      setError(isCredit ? 'Ingresa el cupo usado.' : 'Ingresa el saldo.');
      return;
    }

    const sendsStatement = isCard && showStatement && (amountDue.trim() !== '' || dueDate !== '' || installments.length > 0);
    const future: MonthAmount[] = installments
      .map((row) => {
        const [y, m] = row.month.split('-').map(Number);
        return { year: y, month: m, amount: toNumber(row.amount) ?? 0 };
      })
      .filter((i) => i.year && i.month && i.amount > 0);

    setSaving(true);
    try {
      const updated = await recordSnapshot<Account>(account.id, {
        balance: balanceValue,
        creditLimit: isCredit ? toNumber(creditLimit) : null,
        effectiveDate: todayISO(),
        ...(sendsStatement
          ? {
              amountDue: toNumber(amountDue),
              minimumDue: toNumber(minimumDue),
              dueDate: dueDate || null,
              billingDate: billingDate || null,
              futureInstallments: future,
            }
          : {}),
        source: 'manual',
      });
      onSaved(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos guardar la actualización. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open={account !== null} onClose={onClose}>
      <Text className="pr-8 text-xl font-black text-neutral-900">Actualizar {account.name}</Text>
      <Text className="mb-5 mt-1 text-sm text-neutral-500">
        {isCredit
          ? 'Copia lo que dice la app de tu banco hoy. Así EcoNeko queda igual que tu banco, sin nada que cuadrar.'
          : '¿Cuánto dice tu banco hoy? Con este número EcoNeko queda al día, sin nada que cuadrar.'}
        {account.typeName !== 'Cash' && (
          <Text className="font-bold text-sky-700" onPress={() => setGuideOpen(true)}>
            {' '}¿Dónde encuentro esto?
          </Text>
        )}
      </Text>

      <BankGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        bankName={account.bankName}
        accountName={account.name}
        topic="balance"
      />

      {/* v2: que NekoAI lo lea de una captura o del PDF */}
      <View className="mb-5 rounded-2xl border border-dashed border-neutral-300 p-4">
        <Pressable
          onPress={handlePickFile}
          disabled={reading}
          accessibilityRole="button"
          className={`flex-row items-center justify-center gap-2 ${reading ? 'opacity-60' : ''}`}
        >
          {reading ? <ActivityIndicator size="small" color={colors.neutral800} /> : <Camera size={16} color={colors.neutral800} />}
          <Text className="text-sm font-bold text-neutral-800">
            {reading ? 'NekoAI está leyendo...' : 'Subir una captura o el PDF'}
          </Text>
        </Pressable>
        <Text className="mt-1 text-center text-[11px] text-neutral-500">
          {isCredit
            ? 'Captura de la app del banco o tu estado de cuenta. NekoAI lo lee por ti (usa créditos).'
            : 'Captura de la app del banco o tu cartola. NekoAI lo lee por ti (usa créditos).'}
        </Text>
        {!!docMessage && <Text className="mt-3 text-xs text-neutral-700">{docMessage}</Text>}
        {docDrafts.length > 0 && (
          <View className="mt-3 gap-2">
            {docDrafts.map((d) => (
              <DraftCard
                key={d.id}
                draft={d}
                onChange={(updated) => {
                  setDocDrafts((list) => list.map((x) => (x.id === updated.id ? updated : x)));
                  if (updated.status === 'confirmed') onSaved(null);
                }}
              />
            ))}
          </View>
        )}
      </View>

      <Text className="mb-3 text-xs font-bold text-neutral-400">O escríbelo tú</Text>

      <View className="gap-4">
        <Field
          label={isCredit ? 'Cupo usado' : account.typeName === 'Loan' ? 'Deuda pendiente' : 'Saldo disponible'}
          hint={
            isCredit
              ? 'Lo que has gastado de tu cupo (incluye compras en cuotas).'
              : 'Si anotaste gastos desde la última vez, este número los reemplaza.'
          }
        >
          <NumberInput value={balance} onChangeText={setBalance} />
        </Field>

        {isCredit && (
          <Field label="Cupo total">
            <NumberInput value={creditLimit} onChangeText={setCreditLimit} />
          </Field>
        )}

        {isCard && (
          <View className="rounded-2xl border border-neutral-200">
            <Pressable
              onPress={() => setShowStatement((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showStatement }}
              className="flex-row items-center justify-between px-4 py-3"
            >
              <Text className="text-sm font-bold text-neutral-800">
                Datos del estado de cuenta {previous?.amountDue != null ? '(opcional)' : ''}
              </Text>
              {showStatement ? <ChevronUp size={16} color={colors.neutral500} /> : <ChevronDown size={16} color={colors.neutral500} />}
            </Pressable>

            {!showStatement && previous?.amountDue != null && (
              <Text className="px-4 pb-3 text-xs text-neutral-500">
                Mantenemos tu último estado de cuenta: a pagar {formatCLP(previous.pendingDue)}
                {previous.dueDate ? `, vence el ${formatGuideDate(previous.dueDate)}` : ''}.
              </Text>
            )}

            {showStatement && (
              <View className="gap-4 px-4 pb-4">
                <Pressable onPress={() => setShowHelp((v) => !v)} className="flex-row items-center gap-1.5 self-start" hitSlop={6}>
                  <CircleHelp size={14} color={colors.blue700} />
                  <Text className="text-xs font-bold text-blue-700">¿Dónde encuentro estos datos?</Text>
                </Pressable>
                {showHelp && (
                  <View className="gap-1 rounded-xl border border-blue-100 bg-blue-50 p-3">
                    <Text className="text-xs text-neutral-600">
                      Están en tu <Text className="font-bold">estado de cuenta</Text> mensual (PDF o en la app del banco, sección tarjeta de crédito).
                    </Text>
                    <Text className="text-xs text-neutral-600">
                      <Text className="font-bold">Monto total facturado a pagar</Text> es lo que debes pagar este mes para no pagar
                      intereses. El <Text className="font-bold">pago mínimo</Text> evita la mora, pero el resto sí cobra intereses.
                    </Text>
                    <Text className="text-xs text-neutral-600">
                      Las <Text className="font-bold">cuotas de los próximos meses</Text> aparecen en una tabla de vencimientos al final del estado de cuenta.
                    </Text>
                  </View>
                )}

                <View className="flex-row gap-3">
                  <Field label="Monto total a pagar" className="flex-1">
                    <NumberInput value={amountDue} onChangeText={setAmountDue} />
                  </Field>
                  <Field label="Pago mínimo" className="flex-1">
                    <NumberInput value={minimumDue} onChangeText={setMinimumDue} />
                  </Field>
                </View>
                <Field label="Pagar hasta">
                  <DateField value={dueDate} onChange={setDueDate} />
                </Field>
                <Field label="Fecha de facturación">
                  <DateField value={billingDate} onChange={setBillingDate} />
                </Field>

                <View>
                  <Text className="mb-1 text-sm font-bold text-neutral-700">Cuotas de los próximos meses</Text>
                  <Text className="mb-2 text-[11px] text-neutral-400">
                    La del primer mes se aparta desde ya; las siguientes te las mostramos como alerta.
                  </Text>
                  <View className="gap-2">
                    {installments.map((row, i) => (
                      <View key={i} className="flex-row items-center gap-2">
                        <View className="flex-1">
                          <Select
                            value={row.month}
                            options={MONTH_OPTIONS.some((o) => o.value === row.month) ? MONTH_OPTIONS : [{ value: row.month, label: row.month }, ...MONTH_OPTIONS]}
                            onChange={(v) =>
                              v && setInstallments((rows) => rows.map((r, j) => (j === i ? { ...r, month: v } : r)))
                            }
                          />
                        </View>
                        <View className="flex-1">
                          <NumberInput
                            value={row.amount}
                            placeholder="Monto"
                            onChangeText={(v) =>
                              setInstallments((rows) => rows.map((r, j) => (j === i ? { ...r, amount: v } : r)))
                            }
                          />
                        </View>
                        <Pressable
                          onPress={() => setInstallments((rows) => rows.filter((_, j) => j !== i))}
                          accessibilityRole="button"
                          accessibilityLabel="Quitar mes"
                          hitSlop={6}
                          className="rounded-lg p-2 active:bg-red-50"
                        >
                          <Trash2 size={16} color={colors.neutral400} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                  <Pressable onPress={addInstallmentRow} className="mt-2 flex-row items-center gap-1.5 self-start" hitSlop={6}>
                    <Plus size={14} color={colors.neutral700} />
                    <Text className="text-xs font-bold text-neutral-700">Agregar mes</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        )}

        {error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving}>
          Guardar
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
