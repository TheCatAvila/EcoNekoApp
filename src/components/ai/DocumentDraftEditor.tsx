import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { AlertTriangle, Copy as CopyIcon, Trash2 } from 'lucide-react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { colors } from '../ui/theme';
import { Checkbox, DateField, ErrorNote, Field, Input, NumericValueInput, Select } from '../ui/form';
import { getCategoriesApi, type CategoryItem } from '../../services/categoriesService';
import {
  BATCH_KIND_LABELS,
  CARD_BRAND_LABELS,
  type AccountDraftPayload,
  type AiDraft,
  type BatchDraftItem,
  type BatchItemKind,
  type MovementBatchDraftPayload,
  type StatementDraftItem,
  type StatementDraftPayload,
} from '../../services/aiDraftsService';
import type { Account } from '../../types/finance';
import DetectedSubscriptionsSection from '../subscriptions/DetectedSubscriptionsSection';
import type { DetectedSubscription } from '../../services/subscriptionDetectionService';

interface Bank {
  id: number;
  name: string;
}

type DocumentDraft = Extract<AiDraft, { type: 'statement' | 'movementBatch' }>;

interface Props {
  draft: DocumentDraft;
  onClose: () => void;
  /** Confirma con el contenido editado. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (payload: StatementDraftPayload | MovementBatchDraftPayload) => Promise<unknown>;
}

/** Copia profunda (structuredClone no está garantizado en Hermes). */
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Editor de los borradores que salen de un documento: un estado de cuenta (con todos sus movimientos y,
 * si hace falta, la tarjeta nueva) o una cartola (movimientos para marcar o desmarcar).
 * En la web cada movimiento era una fila de tabla; en el teléfono es una tarjeta.
 * Guardar = confirmar con los cambios.
 */
export default function DocumentDraftEditor({ draft, onClose, onSubmit }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CategoryItem[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<CategoryItem[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statement, setStatement] = useState<StatementDraftPayload | null>(
    draft.type === 'statement' ? clone(draft.payload) : null,
  );
  const [batch, setBatch] = useState<MovementBatchDraftPayload | null>(
    draft.type === 'movementBatch' ? clone(draft.payload) : null,
  );

  const newAccount = statement?.newAccount ?? batch?.newAccount ?? null;
  const createsAccount = !(statement?.accountId ?? batch?.accountId) && !!newAccount;

  useEffect(() => {
    Promise.allSettled([
      request<Account[]>('/Accounts/me', { auth: true }).then((list) => setAccounts(list ?? [])),
      getCategoriesApi(2).then((list) => setExpenseCategories(list ?? [])),
      getCategoriesApi(1).then((list) => setIncomeCategories(list ?? [])),
      createsAccount ? request<Bank[]>('/Banks', { auth: true }).then((list) => setBanks(list ?? [])) : Promise.resolve(),
    ]).finally(() => setLoading(false));
  }, [createsAccount]);

  const creditAccounts = useMemo(
    () => accounts.filter((a) => a.typeName === 'CreditCard' || a.typeName === 'CreditLine'),
    [accounts],
  );

  const toOptions = (list: CategoryItem[]) => list.map((c) => ({ value: c.id, label: c.name }));

  // ------------------------------------------------------------ cuenta nueva
  const setNewAccount = (patch: Partial<AccountDraftPayload>) => {
    if (statement?.newAccount) setStatement({ ...statement, newAccount: { ...statement.newAccount, ...patch } });
    if (batch?.newAccount) setBatch({ ...batch, newAccount: { ...batch.newAccount, ...patch } });
  };

  // ------------------------------------------------------------ estado de cuenta
  const setStatementItem = (index: number, patch: Partial<StatementDraftItem>) =>
    statement &&
    setStatement({
      ...statement,
      transactions: statement.transactions.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    });

  const removeStatementItem = (index: number) =>
    statement && setStatement({ ...statement, transactions: statement.transactions.filter((_, i) => i !== index) });

  const statementSum = statement?.transactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0) ?? 0;

  // ------------------------------------------------------------ cartola
  const setBatchItem = (index: number, patch: Partial<BatchDraftItem>) =>
    batch && setBatch({ ...batch, items: batch.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  const included = batch?.items.filter((i) => i.include) ?? [];
  const batchOut = included.filter((i) => i.kind === 'expense' || i.kind === 'cardPayment').reduce((s, i) => s + i.amount, 0);
  const batchIn = included.filter((i) => i.kind === 'income' || i.kind === 'refund').reduce((s, i) => s + i.amount, 0);

  const categoriesFor = (kind: BatchItemKind) => (kind === 'income' ? incomeCategories : expenseCategories);

  // ------------------------------------------------------------ suscripciones detectadas
  const detectedSubscriptions = statement?.detectedSubscriptions ?? batch?.detectedSubscriptions ?? [];
  const setDetectedSubscriptions = (items: DetectedSubscription[]) => {
    if (statement) setStatement({ ...statement, detectedSubscriptions: items });
    if (batch) setBatch({ ...batch, detectedSubscriptions: items });
  };
  const subscriptionsToCreate = detectedSubscriptions.filter((s) => s.include).length;

  // ------------------------------------------------------------ enviar
  const handleSubmit = async () => {
    setError(null);

    const categoryName = (list: CategoryItem[], id?: number | null) => list.find((c) => c.id === id)?.name ?? null;

    let payload: StatementDraftPayload | MovementBatchDraftPayload;
    if (statement) {
      if (statement.transactions.length === 0) {
        setError('El estado de cuenta debe tener al menos un movimiento.');
        return;
      }
      if (statement.transactions.some((t) => !t.description.trim() || !t.date)) {
        setError('Todos los movimientos necesitan fecha y descripción.');
        return;
      }
      payload = {
        ...statement,
        transactions: statement.transactions.map((t) => ({
          ...t,
          amount: Number(t.amount) || 0,
          categoryName: categoryName(expenseCategories, t.categoryId),
        })),
      };
    } else if (batch) {
      const missingCard = batch.items.find((i) => i.include && i.kind === 'cardPayment' && !i.creditAccountId);
      if (missingCard) {
        setError(`Elige qué tarjeta se pagó con "${missingCard.description}".`);
        return;
      }
      if (batch.items.some((i) => i.include && !(Number(i.amount) > 0))) {
        setError('Los movimientos marcados deben tener un monto mayor a cero.');
        return;
      }
      payload = {
        ...batch,
        items: batch.items.map((i) => ({
          ...i,
          amount: Number(i.amount) || 0,
          categoryId: i.kind === 'cardPayment' ? null : i.categoryId ?? null,
          categoryName: i.kind === 'cardPayment' ? null : categoryName(categoriesFor(i.kind), i.categoryId),
          creditAccountId: i.kind === 'cardPayment' ? i.creditAccountId ?? null : null,
          creditAccountName:
            i.kind === 'cardPayment' ? creditAccounts.find((a) => a.id === i.creditAccountId)?.name ?? null : null,
        })),
      };
    } else {
      return;
    }

    const account = 'newAccount' in payload ? payload.newAccount : null;
    if (account && createsAccount) {
      if (!account.name.trim()) return setError('Escribe el nombre de la cuenta nueva.');
      if (!account.bankId) return setError('Elige el banco de la cuenta nueva.');
      if ((account.accountType === 4 || account.accountType === 5) && account.creditLimit == null)
        return setError('Completa el cupo total de la tarjeta nueva.');
      const bank = banks.find((b) => b.id === account.bankId);
      payload = { ...payload, newAccount: { ...account, bankName: bank?.name ?? account.bankName ?? null } };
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

  const accountName = statement?.accountName ?? batch?.accountName ?? newAccount?.name ?? 'Cuenta';
  const isCreditNew = !!newAccount && (newAccount.accountType === 4 || newAccount.accountType === 5);
  const sourceFileName = statement?.sourceFileName ?? batch?.sourceFileName;

  return (
    <ModalSheet open onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">Revisar y confirmar</Text>
      <Text className="mb-6 text-sm text-neutral-500">
        {draft.typeLabel}
        {sourceFileName ? ` · ${sourceFileName}` : ''}
      </Text>

      {loading ? (
        <View className="items-center py-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : (
        <View className="gap-6">
          {/* ------------------------------------------------ Cuenta */}
          <View className="gap-4 rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
            {createsAccount && newAccount ? (
              <>
                <Text className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Se creará {isCreditNew ? 'la tarjeta' : 'la cuenta'} al confirmar
                </Text>
                <Field label="Nombre">
                  <Input maxLength={60} value={newAccount.name} onChangeText={(name) => setNewAccount({ name })} />
                </Field>
                <Field label="Banco o institución" hint={newAccount.bankId ? undefined : `Leído: ${newAccount.bankName ?? '—'}`}>
                  <Select
                    value={newAccount.bankId ?? ''}
                    options={banks.map((b) => ({ value: b.id, label: b.name }))}
                    placeholder="Selecciona un banco"
                    onChange={(v) => setNewAccount({ bankId: v === '' ? null : Number(v) })}
                  />
                </Field>
                {batch && (
                  <Field label="Tipo">
                    <Select
                      value={newAccount.accountType}
                      options={[
                        { value: 1, label: 'Cuenta corriente / vista' },
                        { value: 2, label: 'Prepago' },
                      ]}
                      onChange={(v) => setNewAccount({ accountType: Number(v) })}
                    />
                  </Field>
                )}
                {isCreditNew && (
                  <>
                    <Field label="Cupo total">
                      <NumericValueInput
                        value={newAccount.creditLimit}
                        onChangeValue={(v) => setNewAccount({ creditLimit: v })}
                        onClear={() => setNewAccount({ creditLimit: null })}
                      />
                    </Field>
                    <View className="flex-row gap-3">
                      <Field label="Día facturación" className="flex-1">
                        <NumericValueInput
                          maxLength={2}
                          value={newAccount.billingDay}
                          onChangeValue={(v) => setNewAccount({ billingDay: Math.min(31, v) })}
                          onClear={() => setNewAccount({ billingDay: null })}
                        />
                      </Field>
                      <Field label="Día de pago" className="flex-1">
                        <NumericValueInput
                          maxLength={2}
                          value={newAccount.dueDay}
                          onChangeValue={(v) => setNewAccount({ dueDay: Math.min(31, v) })}
                          onClear={() => setNewAccount({ dueDay: null })}
                        />
                      </Field>
                    </View>
                    <View className="flex-row gap-3">
                      <Field label="Marca" className="flex-1">
                        <Select
                          value={newAccount.cardBrand}
                          options={Object.entries(CARD_BRAND_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                          onChange={(v) => setNewAccount({ cardBrand: Number(v) })}
                        />
                      </Field>
                      <Field label="Últimos 4 dígitos" className="flex-1">
                        <Input
                          keyboardType="number-pad"
                          maxLength={4}
                          value={newAccount.cardLastFourDigits ?? ''}
                          onChangeText={(v) => setNewAccount({ cardLastFourDigits: v.replace(/\D/g, '') || null })}
                        />
                      </Field>
                    </View>
                  </>
                )}
                <Text className="text-[11px] text-neutral-500">
                  {isCreditNew
                    ? 'El cupo utilizado lo calcula EcoNeko con este estado de cuenta y sus cuotas por venir.'
                    : 'La cuenta queda con el saldo final de la cartola (si lo marcas abajo).'}
                </Text>
              </>
            ) : (
              <View>
                <Text className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                  {statement ? 'Tarjeta' : 'Cuenta'}
                </Text>
                <Text className="text-sm font-bold text-neutral-800">{accountName}</Text>
                <Text className="mt-1 text-[11px] text-neutral-500">
                  ¿No es esta? Cierra y usa «Cambiar cuenta» en el borrador: no hace falta volver a subir el documento.
                </Text>
              </View>
            )}
          </View>

          {/* ------------------------------------------------ Estado de cuenta */}
          {statement && (
            <>
              <View className="gap-3">
                <View className="flex-row gap-3">
                  <Field label="Mes" className="flex-1">
                    <NumericValueInput
                      maxLength={2}
                      value={statement.periodMonth}
                      onChangeValue={(v) => setStatement({ ...statement, periodMonth: Math.min(12, v) })}
                    />
                  </Field>
                  <Field label="Año" className="flex-1">
                    <NumericValueInput
                      maxLength={4}
                      value={statement.periodYear}
                      onChangeValue={(v) => setStatement({ ...statement, periodYear: v })}
                    />
                  </Field>
                </View>
                <Field label="Emisión">
                  <DateField value={statement.emissionDate} onChange={(v) => setStatement({ ...statement, emissionDate: v })} />
                </Field>
                <Field label="Vencimiento">
                  <DateField value={statement.dueDate} onChange={(v) => setStatement({ ...statement, dueDate: v })} />
                </Field>
                <Field label="Total facturado">
                  <NumericValueInput
                    value={statement.officialTotalBilled}
                    onChangeValue={(v) => setStatement({ ...statement, officialTotalBilled: v })}
                  />
                </Field>
              </View>

              {Math.abs(statementSum - statement.officialTotalBilled) > 10 && (
                <View className="flex-row items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2">
                  <AlertTriangle size={16} color={colors.amber700} />
                  <Text className="flex-1 text-xs font-medium text-amber-800">
                    La suma de los movimientos ({formatCLP(statementSum)}) no cuadra con el total facturado (
                    {formatCLP(statement.officialTotalBilled)}).
                  </Text>
                </View>
              )}

              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-sm font-bold text-neutral-700">Movimientos ({statement.transactions.length})</Text>
                  <Text className="text-xs text-neutral-500">Negativo = devolución</Text>
                </View>
                {statement.transactions.map((t, index) => (
                  <View key={index} className="gap-2 rounded-2xl border border-neutral-100 bg-white p-3">
                    <View className="flex-row items-start gap-2">
                      <View className="flex-1">
                        <Input
                          maxLength={120}
                          value={t.description}
                          onChangeText={(description) => setStatementItem(index, { description })}
                          className="py-2 text-xs"
                        />
                      </View>
                      <Pressable
                        onPress={() => removeStatementItem(index)}
                        accessibilityLabel="Quitar movimiento"
                        hitSlop={6}
                        className="rounded-lg p-2 active:bg-red-50"
                      >
                        <Trash2 size={16} color={colors.neutral400} />
                      </Pressable>
                    </View>
                    {!!t.matchedTransactionId && (
                      <View className="flex-row items-center gap-1">
                        <CopyIcon size={12} color={colors.green700} />
                        <Text className="text-[10px] font-semibold text-green-700">Ya registrada: no se duplica</Text>
                      </View>
                    )}
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <DateField value={t.date} onChange={(date) => setStatementItem(index, { date })} />
                      </View>
                      <View className="flex-1">
                        <NumericValueInput
                          allowNegative
                          value={t.amount}
                          onChangeValue={(amount) => setStatementItem(index, { amount })}
                          className={t.amount < 0 ? 'text-green-700' : ''}
                        />
                      </View>
                    </View>
                    <View className="flex-row items-center gap-2">
                      <View className="flex-1">
                        <Select
                          value={t.categoryId ?? ''}
                          options={toOptions(expenseCategories)}
                          emptyLabel="Sin categoría"
                          onChange={(v) => setStatementItem(index, { categoryId: v === '' ? null : Number(v) })}
                        />
                      </View>
                      {!!t.installmentTotal && t.installmentTotal > 1 && (
                        <Text className="text-xs text-neutral-500">
                          Cuota {t.installmentCurrent}/{t.installmentTotal}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
                <Text className="text-right text-xs text-neutral-500">
                  Suma: <Text className="font-bold text-neutral-800">{formatCLP(statementSum)}</Text>
                </Text>
              </View>
            </>
          )}

          {/* ------------------------------------------------ Cartola */}
          {batch && (
            <>
              {batch.closingBalance != null && (
                <View className="gap-1 rounded-2xl border border-neutral-100 p-4">
                  <Checkbox
                    checked={batch.setBalanceToClosing}
                    onChange={(checked) => setBatch({ ...batch, setBalanceToClosing: checked })}
                    label={`Dejar la cuenta con el saldo de la cartola (${formatCLP(batch.closingBalance)})`}
                    labelClassName="text-sm font-bold text-neutral-800"
                  />
                  <Text className="pl-7 text-xs text-neutral-500">
                    Recomendado si la cartola es reciente: corrige cualquier diferencia con el saldo real del banco.
                  </Text>
                </View>
              )}

              <View className="gap-2">
                <Text className="text-sm font-bold text-neutral-700">
                  Movimientos ({included.length} de {batch.items.length} marcados)
                </Text>
                <Text className="text-xs text-neutral-500">
                  Cargos {formatCLP(batchOut)} · Abonos {formatCLP(batchIn)}
                </Text>
                {batch.items.map((item, index) => (
                  <View
                    key={index}
                    className={`gap-2 rounded-2xl border border-neutral-100 bg-white p-3 ${item.include ? '' : 'opacity-60'}`}
                  >
                    <Checkbox
                      checked={item.include}
                      onChange={(include) => setBatchItem(index, { include })}
                      label={item.include ? 'Se registra' : 'No se registra'}
                    />
                    <Input
                      maxLength={120}
                      value={item.description}
                      onChangeText={(description) => setBatchItem(index, { description })}
                      className="py-2 text-xs"
                    />
                    {!!item.note && (
                      <Text
                        className={`text-[10px] font-semibold ${item.possibleDuplicate ? 'text-green-700' : 'text-amber-700'}`}
                      >
                        {item.note}
                      </Text>
                    )}
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <DateField value={item.date} onChange={(date) => setBatchItem(index, { date })} />
                      </View>
                      <View className="flex-1">
                        <NumericValueInput
                          value={item.amount}
                          onChangeValue={(amount) => setBatchItem(index, { amount })}
                          className={item.kind === 'income' || item.kind === 'refund' ? 'text-green-700' : ''}
                        />
                      </View>
                    </View>
                    <View className="flex-row gap-2">
                      <View className="flex-1">
                        <Select
                          value={item.kind}
                          options={Object.entries(BATCH_KIND_LABELS).map(([value, label]) => ({
                            value: value as BatchItemKind,
                            label,
                          }))}
                          onChange={(v) => v && setBatchItem(index, { kind: v as BatchItemKind, categoryId: null })}
                        />
                      </View>
                      <View className="flex-1">
                        {item.kind === 'cardPayment' ? (
                          <Select
                            value={item.creditAccountId ?? ''}
                            options={creditAccounts.map((a) => ({ value: a.id, label: a.name }))}
                            placeholder="¿Qué tarjeta?"
                            onChange={(v) => setBatchItem(index, { creditAccountId: v === '' ? null : Number(v) })}
                          />
                        ) : (
                          <Select
                            value={item.categoryId ?? ''}
                            options={toOptions(categoriesFor(item.kind))}
                            emptyLabel="Sin categoría"
                            onChange={(v) => setBatchItem(index, { categoryId: v === '' ? null : Number(v) })}
                          />
                        )}
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </>
          )}

          <DetectedSubscriptionsSection
            items={detectedSubscriptions}
            onChange={setDetectedSubscriptions}
            chargedIn={statement ? 'card' : 'account'}
          />

          {!!error && <ErrorNote>{error}</ErrorNote>}

          <DarkButton onPress={handleSubmit} loading={saving}>
            {statement
              ? 'Guardar y registrar estado de cuenta'
              : included.length === 0 && subscriptionsToCreate > 0
                ? `Crear ${subscriptionsToCreate} ${subscriptionsToCreate === 1 ? 'suscripción' : 'suscripciones'}`
                : `Registrar ${included.length} movimientos`}
          </DarkButton>
        </View>
      )}
    </ModalSheet>
  );
}
