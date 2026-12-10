import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { colors } from '../ui/theme';
import { Checkbox, DateField, ErrorNote, Field, Input, NumericValueInput, Select } from '../ui/form';
import { getCategoriesApi, type CategoryItem } from '../../services/categoriesService';
import {
  COMMITMENT_KIND_LABELS,
  FREQUENCY_LABELS,
  LOAN_TYPE_LABELS,
  type CommitmentDraft,
  type InstallmentPlanDraftPayload,
  type LoanDraftPayload,
  type LoanPaymentDraftPayload,
  type SubscriptionDraftPayload,
} from '../../services/aiDraftsService';
import type { Account } from '../../types/finance';

interface Bank {
  id: number;
  name: string;
}

type CommitmentPayload =
  | SubscriptionDraftPayload
  | InstallmentPlanDraftPayload
  | LoanDraftPayload
  | LoanPaymentDraftPayload;

interface Props {
  draft: CommitmentDraft;
  onClose: () => void;
  /** Confirma con el contenido editado. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (payload: CommitmentPayload) => Promise<unknown>;
}

const isLiquid = (a: Account) => ['Checking', 'Prepaid', 'Cash'].includes(a.typeName);
const isCredit = (a: Account) => a.typeName === 'CreditCard' || a.typeName === 'CreditLine';

/**
 * Editor de los borradores de compromisos (etapa 4): suscripción, compra en cuotas en curso,
 * crédito y pago de cuota de crédito. Guardar = confirmar con los cambios.
 */
export default function CommitmentDraftEditor({ draft, onClose, onSubmit }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [subscription, setSubscription] = useState<SubscriptionDraftPayload | null>(
    draft.type === 'subscription' ? { ...draft.payload } : null,
  );
  const [plan, setPlan] = useState<InstallmentPlanDraftPayload | null>(
    draft.type === 'installmentPlan' ? { ...draft.payload } : null,
  );
  const [loan, setLoan] = useState<LoanDraftPayload | null>(draft.type === 'loan' ? { ...draft.payload } : null);
  const [payment, setPayment] = useState<LoanPaymentDraftPayload | null>(
    draft.type === 'loanPayment' ? { ...draft.payload } : null,
  );

  useEffect(() => {
    const loads: Promise<unknown>[] = [
      request<Account[]>('/Accounts/me', { auth: true }).then((list) => setAccounts(list ?? [])),
    ];
    if (draft.type === 'subscription' || draft.type === 'installmentPlan')
      loads.push(getCategoriesApi(2).then((list) => setCategories(list ?? [])));
    if (draft.type === 'loan') loads.push(request<Bank[]>('/Banks', { auth: true }).then((list) => setBanks(list ?? [])));
    Promise.allSettled(loads).finally(() => setLoading(false));
  }, [draft.type]);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const accountOptions = (filter: (a: Account) => boolean) =>
    accounts.filter(filter).map((a) => ({ value: a.id, label: a.name, description: a.bankName ?? undefined }));

  const categoryName = (id?: number | null) => categories.find((c) => c.id === id)?.name ?? null;
  const firstCard = (accountId: number) => accountById.get(accountId)?.cards.find((c) => c.isActive) ?? null;

  /** Lo que en la web validaba el navegador (campos required, mínimos y máximos). */
  const validate = (): string | null => {
    if (subscription) {
      if (!subscription.name.trim()) return 'Escribe el nombre de la suscripción.';
      if (!(subscription.amount > 0)) return 'El monto debe ser mayor a cero.';
      if (!(subscription.interval >= 1)) return 'Indica cada cuántos ciclos se cobra.';
      if (!(subscription.executionDay >= 1 && subscription.executionDay <= 31)) return 'El día de cobro debe ser entre 1 y 31.';
      if (!subscription.accountId) return 'Elige en qué cuenta se cobra.';
      if (!subscription.categoryId) return 'Elige la categoría de la suscripción.';
    }
    if (plan) {
      if (!plan.description.trim()) return 'Escribe la descripción de la compra.';
      if (!(plan.monthlyAmount > 0)) return 'El valor de la cuota debe ser mayor a cero.';
      if (!(plan.totalInstallments >= 2)) return 'Una compra en cuotas tiene al menos 2 cuotas.';
      if (!(plan.currentInstallment >= 1 && plan.currentInstallment <= plan.totalInstallments))
        return 'La próxima cuota debe estar entre 1 y el total de cuotas.';
      if (!plan.accountId) return 'Elige la tarjeta.';
    }
    if (loan) {
      if (!loan.name.trim()) return 'Escribe el nombre del crédito.';
      if (!(loan.monthlyPayment > 0) || !(loan.originalAmount > 0)) return 'Completa la cuota y el monto original.';
      if (!(loan.paymentDay >= 1 && loan.paymentDay <= 31)) return 'El día de pago debe ser entre 1 y 31.';
      if (!(loan.totalInstallments >= 1) || loan.paidInstallments > loan.totalInstallments)
        return 'Revisa las cuotas pagadas y el total.';
    }
    if (payment) {
      if (!(payment.amount > 0)) return 'El monto debe ser mayor a cero.';
      if (!payment.sourceAccountId) return 'Elige desde qué cuenta pagas.';
    }
    return null;
  };

  const handleSubmit = async () => {
    setError(null);
    const invalid = validate();
    if (invalid) {
      setError(invalid);
      return;
    }

    let payload: CommitmentPayload | null = null;
    if (subscription) {
      const card = firstCard(subscription.accountId);
      payload = {
        ...subscription,
        accountName: accountById.get(subscription.accountId)?.name ?? subscription.accountName,
        cardId: card?.id ?? null,
        cardName: card?.name ?? null,
        categoryName: categoryName(subscription.categoryId),
      };
    } else if (plan) {
      const card = firstCard(plan.accountId);
      payload = {
        ...plan,
        accountName: accountById.get(plan.accountId)?.name ?? plan.accountName,
        cardId: card?.id ?? null,
        cardName: card?.name ?? null,
        categoryName: categoryName(plan.categoryId),
        nextInstallmentDate: plan.nextInstallmentDate || null,
      };
    } else if (loan) {
      payload = {
        ...loan,
        bankName: banks.find((b) => b.id === loan.bankId)?.name ?? loan.bankName ?? null,
        payFromAccountName: loan.payFromAccountId ? accountById.get(loan.payFromAccountId)?.name ?? null : null,
        outstandingBalance: loan.outstandingBalance ?? null,
      };
    } else if (payment) {
      payload = {
        ...payment,
        sourceAccountName: accountById.get(payment.sourceAccountId)?.name ?? payment.sourceAccountName,
      };
    }
    if (!payload) return;

    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo confirmar el borrador.'));
    } finally {
      setSaving(false);
    }
  };

  const categorySelect = (value: number | null | undefined, onChange: (id: number | null) => void, required = false) => (
    <Field label="Categoría">
      <Select
        value={value ?? ''}
        options={categories.map((c) => ({ value: c.id, label: c.name }))}
        emptyLabel={required ? undefined : 'Sin categoría'}
        placeholder="Selecciona una categoría"
        onChange={(v) => onChange(v === '' ? null : Number(v))}
      />
    </Field>
  );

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
          {/* -------------------------------------------- Suscripción */}
          {subscription && (
            <>
              <Field label="Nombre">
                <Input
                  maxLength={100}
                  value={subscription.name}
                  onChangeText={(name) => setSubscription({ ...subscription, name })}
                />
              </Field>
              <Field label="Tipo">
                <Select
                  value={subscription.kind ?? 1}
                  options={Object.entries(COMMITMENT_KIND_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                  onChange={(v) => v !== '' && setSubscription({ ...subscription, kind: Number(v) })}
                />
              </Field>
              <Field label="Monto de cada pago">
                <NumericValueInput
                  value={subscription.amount}
                  onChangeValue={(amount) => setSubscription({ ...subscription, amount })}
                />
              </Field>
              <View className="flex-row gap-3">
                <Field label="Frecuencia" className="flex-1">
                  <Select
                    value={subscription.frequency}
                    options={Object.entries(FREQUENCY_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                    onChange={(v) => setSubscription({ ...subscription, frequency: Number(v) })}
                  />
                </Field>
                <Field label="Cada" hint="1 = cada ciclo; 3 = trimestral" className="flex-1">
                  <NumericValueInput
                    maxLength={2}
                    value={subscription.interval}
                    onChangeValue={(interval) => setSubscription({ ...subscription, interval: Math.min(24, interval) })}
                  />
                </Field>
              </View>
              <Field label="Día de cobro">
                <NumericValueInput
                  maxLength={2}
                  value={subscription.executionDay}
                  onChangeValue={(day) => setSubscription({ ...subscription, executionDay: Math.min(31, day) })}
                />
              </Field>
              <Field label="Próximo pago" hint="Si este ciclo ya lo pagaste, pon el siguiente">
                <DateField
                  value={subscription.firstBillingDate}
                  onChange={(firstBillingDate) => setSubscription({ ...subscription, firstBillingDate })}
                />
              </Field>
              <Field label="Se paga con">
                <Select
                  value={subscription.accountId || ''}
                  options={accountOptions((a) => a.typeName !== 'Loan')}
                  placeholder="Selecciona una cuenta"
                  onChange={(v) => setSubscription({ ...subscription, accountId: Number(v) })}
                />
              </Field>
              {categorySelect(subscription.categoryId, (id) => setSubscription({ ...subscription, categoryId: id }), true)}
              <Text className="text-[11px] text-neutral-500">
                No se cobra solo: lo apartamos de "Te quedan" hasta su fecha. Si se paga desde una cuenta, marca "Ya lo
                pagué"; si se cobra en una tarjeta, se marca solo al subir el estado de cuenta.
              </Text>
            </>
          )}

          {/* -------------------------------------------- Compra en cuotas en curso */}
          {plan && (
            <>
              <Field label="Descripción">
                <Input maxLength={120} value={plan.description} onChangeText={(description) => setPlan({ ...plan, description })} />
              </Field>
              <Field label="Valor de la cuota">
                <NumericValueInput value={plan.monthlyAmount} onChangeValue={(monthlyAmount) => setPlan({ ...plan, monthlyAmount })} />
              </Field>
              <View className="flex-row gap-3">
                <Field label="Próxima cuota (N°)" className="flex-1">
                  <NumericValueInput
                    maxLength={2}
                    value={plan.currentInstallment}
                    onChangeValue={(currentInstallment) => setPlan({ ...plan, currentInstallment })}
                  />
                </Field>
                <Field label="Total de cuotas" className="flex-1">
                  <NumericValueInput
                    maxLength={2}
                    value={plan.totalInstallments}
                    onChangeValue={(totalInstallments) => setPlan({ ...plan, totalInstallments: Math.min(60, totalInstallments) })}
                  />
                </Field>
              </View>
              <Field label="Fecha de la próxima cuota" hint="Vacío = el próximo día de pago de la tarjeta">
                <DateField
                  value={plan.nextInstallmentDate ?? ''}
                  onChange={(nextInstallmentDate) => setPlan({ ...plan, nextInstallmentDate })}
                />
                {!!plan.nextInstallmentDate && (
                  <Pressable onPress={() => setPlan({ ...plan, nextInstallmentDate: null })} hitSlop={6} className="mt-1 self-start">
                    <Text className="text-[11px] font-bold text-neutral-500">Quitar fecha</Text>
                  </Pressable>
                )}
              </Field>
              <Field label="Tarjeta">
                <Select
                  value={plan.accountId || ''}
                  options={accountOptions(isCredit)}
                  placeholder="Selecciona una tarjeta"
                  onChange={(v) => setPlan({ ...plan, accountId: Number(v) })}
                />
              </Field>
              {categorySelect(plan.categoryId, (id) => setPlan({ ...plan, categoryId: id }))}
              <View className="gap-1">
                <Checkbox
                  checked={!plan.impactAccountBalance}
                  onChange={(checked) => setPlan({ ...plan, impactAccountBalance: !checked })}
                  label="Esta deuda ya está en el cupo utilizado de la tarjeta"
                  labelClassName="text-sm font-bold text-neutral-800"
                />
                <Text className="pl-7 text-xs text-neutral-500">
                  Márcalo si al crear la tarjeta ingresaste un cupo utilizado que ya incluía esta compra.
                </Text>
              </View>
            </>
          )}

          {/* -------------------------------------------- Crédito */}
          {loan && (
            <>
              <Field label="Nombre">
                <Input maxLength={100} value={loan.name} onChangeText={(name) => setLoan({ ...loan, name })} />
              </Field>
              <Field label="Tipo">
                <Select
                  value={loan.loanType}
                  options={Object.entries(LOAN_TYPE_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                  onChange={(v) => setLoan({ ...loan, loanType: Number(v) })}
                />
              </Field>
              <Field label="Institución" hint={loan.bankId ? undefined : loan.bankName ? `Leído: ${loan.bankName}` : undefined}>
                <Select
                  value={loan.bankId ?? ''}
                  options={banks.map((b) => ({ value: b.id, label: b.name }))}
                  emptyLabel="Sin institución"
                  onChange={(v) => setLoan({ ...loan, bankId: v === '' ? null : Number(v) })}
                />
              </Field>
              <View className="flex-row gap-3">
                <Field label="Cuota mensual" className="flex-1">
                  <NumericValueInput value={loan.monthlyPayment} onChangeValue={(monthlyPayment) => setLoan({ ...loan, monthlyPayment })} />
                </Field>
                <Field label="Día de pago" className="flex-1">
                  <NumericValueInput
                    maxLength={2}
                    value={loan.paymentDay}
                    onChangeValue={(paymentDay) => setLoan({ ...loan, paymentDay: Math.min(31, paymentDay) })}
                  />
                </Field>
              </View>
              <View className="flex-row gap-3">
                <Field label="Cuotas pagadas" className="flex-1">
                  <NumericValueInput
                    maxLength={3}
                    value={loan.paidInstallments}
                    onChangeValue={(paidInstallments) => setLoan({ ...loan, paidInstallments })}
                  />
                </Field>
                <Field label="Total de cuotas" className="flex-1">
                  <NumericValueInput
                    maxLength={3}
                    value={loan.totalInstallments}
                    onChangeValue={(totalInstallments) => setLoan({ ...loan, totalInstallments })}
                  />
                </Field>
              </View>
              <Field label="Monto original">
                <NumericValueInput value={loan.originalAmount} onChangeValue={(originalAmount) => setLoan({ ...loan, originalAmount })} />
              </Field>
              <Field label="Deuda pendiente" hint="Vacío = cuotas que faltan × cuota">
                <NumericValueInput
                  value={loan.outstandingBalance}
                  onChangeValue={(outstandingBalance) => setLoan({ ...loan, outstandingBalance })}
                  onClear={() => setLoan({ ...loan, outstandingBalance: null })}
                />
              </Field>
              <Field label="Se paga desde (opcional)">
                <Select
                  value={loan.payFromAccountId ?? ''}
                  options={accountOptions(isLiquid)}
                  emptyLabel="Sin cuenta habitual"
                  onChange={(v) => setLoan({ ...loan, payFromAccountId: v === '' ? null : Number(v) })}
                />
              </Field>
            </>
          )}

          {/* -------------------------------------------- Pago de crédito */}
          {payment && (
            <>
              <View className="rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
                <Text className="text-xs font-bold uppercase tracking-wider text-neutral-400">Crédito</Text>
                <Text className="text-sm font-bold text-neutral-800">
                  {payment.loanName}
                  {payment.installmentNumber
                    ? ` · cuota ${payment.installmentNumber}${payment.totalInstallments ? `/${payment.totalInstallments}` : ''}`
                    : ''}
                </Text>
              </View>
              <Field label="Monto">
                <NumericValueInput value={payment.amount} onChangeValue={(amount) => setPayment({ ...payment, amount })} />
              </Field>
              <Field label="Pagar desde">
                <Select
                  value={payment.sourceAccountId || ''}
                  options={accountOptions(isLiquid)}
                  placeholder="Selecciona una cuenta"
                  onChange={(v) => setPayment({ ...payment, sourceAccountId: Number(v) })}
                />
              </Field>
              <Field label="Fecha">
                <DateField value={payment.date} onChange={(date) => setPayment({ ...payment, date })} />
              </Field>
            </>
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
