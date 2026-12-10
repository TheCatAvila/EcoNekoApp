import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getErrorMessage, request } from '../../lib/apiClient';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { colors } from '../ui/theme';
import { DateField, ErrorNote, Field, Input, NumericValueInput, Select } from '../ui/form';
import { getCategoriesApi, type CategoryItem } from '../../services/categoriesService';
import {
  ACCOUNT_TYPE_LABELS,
  CARD_BRAND_LABELS,
  type AccountDraftPayload,
  type AnyDraftPayload,
  type BasicDraft,
  type CardPaymentDraftPayload,
  type ExpenseDraftPayload,
  type IncomeDraftPayload,
  type TransferDraftPayload,
} from '../../services/aiDraftsService';
import type { Account } from '../../types/finance';

interface Bank {
  id: number;
  name: string;
}

/** Notas de voz: el gasto o ingreso puede venir sin cuenta y se destaca el campo. */
const MISSING_ACCOUNT_HINT = 'Falta este dato: no se dijo en el audio.';
const MISSING_BOX = 'rounded-xl border-2 border-amber-400';

const isLiquid = (a: Account) => ['Checking', 'Prepaid', 'Cash'].includes(a.typeName);
const isCredit = (a: Account) => a.typeName === 'CreditCard' || a.typeName === 'CreditLine';

interface Props {
  /** Documentos, cheques y compromisos tienen sus propios editores. */
  draft: BasicDraft;
  onClose: () => void;
  /** Confirma con el contenido editado. Debe lanzar error si falla (el modal lo muestra). */
  onSubmit: (payload: AnyDraftPayload) => Promise<unknown>;
}

/** Editar un borrador antes de confirmarlo. Guardar = confirmar con los cambios. */
export default function DraftEditorModal({ draft, onClose, onSubmit }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Copia editable del contenido (los campos dependen del tipo)
  const [form, setForm] = useState<Record<string, unknown>>({ ...draft.payload });
  const set = (key: string, value: unknown) => setForm((prev) => ({ ...prev, [key]: value }));
  const num = (key: string) => Number(form[key] ?? 0);
  const str = (key: string) => String(form[key] ?? '');

  useEffect(() => {
    const loads: Promise<unknown>[] = [];
    if (draft.type !== 'account') {
      loads.push(request<Account[]>('/Accounts/me', { auth: true }).then((list) => setAccounts(list ?? [])));
    }
    if (draft.type === 'expense' || draft.type === 'income') {
      loads.push(getCategoriesApi(draft.type === 'expense' ? 2 : 1).then((list) => setCategories(list ?? [])));
    }
    if (draft.type === 'account') {
      loads.push(request<Bank[]>('/Banks', { auth: true }).then((list) => setBanks(list ?? [])));
    }
    Promise.allSettled(loads).finally(() => setLoading(false));
  }, [draft.type]);

  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const selectedAccount = accountById.get(num('accountId'));

  const accountOptions = (filter: (a: Account) => boolean) =>
    accounts.filter(filter).map((a) => ({ value: a.id, label: a.name, description: a.bankName ?? undefined }));

  const categoryOptions = categories.map((c) => ({ value: c.id, label: c.name }));

  const buildPayload = (): AnyDraftPayload => {
    const name = (id: number) => accountById.get(id)?.name ?? '';
    switch (draft.type) {
      case 'expense': {
        const account = accountById.get(num('accountId'));
        const card = account?.cards.find((c) => c.id === Number(form.cardId));
        const category = categories.find((c) => c.id === Number(form.categoryId));
        const payload: ExpenseDraftPayload = {
          accountId: num('accountId'),
          accountName: name(num('accountId')),
          cardId: card?.id ?? null,
          cardName: card?.name ?? null,
          amount: num('amount'),
          description: str('description').trim(),
          categoryId: category?.id ?? null,
          categoryName: category?.name ?? null,
          date: str('date'),
          installments: account && isCredit(account) ? Math.max(1, num('installments')) : 1,
        };
        return payload;
      }
      case 'income': {
        const category = categories.find((c) => c.id === Number(form.categoryId));
        const payload: IncomeDraftPayload = {
          accountId: num('accountId'),
          accountName: name(num('accountId')),
          amount: num('amount'),
          description: str('description').trim(),
          categoryId: category?.id ?? null,
          categoryName: category?.name ?? null,
          date: str('date'),
        };
        return payload;
      }
      case 'cardPayment': {
        const payload: CardPaymentDraftPayload = {
          sourceAccountId: num('sourceAccountId'),
          sourceAccountName: name(num('sourceAccountId')),
          creditAccountId: num('creditAccountId'),
          creditAccountName: name(num('creditAccountId')),
          amount: num('amount'),
          date: str('date'),
        };
        return payload;
      }
      case 'transfer': {
        const payload: TransferDraftPayload = {
          sourceAccountId: num('sourceAccountId'),
          sourceAccountName: name(num('sourceAccountId')),
          destinationAccountId: num('destinationAccountId'),
          destinationAccountName: name(num('destinationAccountId')),
          amount: num('amount'),
          description: str('description').trim() || 'Traspaso entre cuentas',
          date: str('date'),
        };
        return payload;
      }
      case 'account': {
        const type = num('accountType');
        const credit = type === 4 || type === 5;
        const bank = banks.find((b) => b.id === Number(form.bankId));
        const lastFour = str('cardLastFourDigits').trim();
        const payload: AccountDraftPayload = {
          name: str('name').trim(),
          accountType: type,
          bankId: type === 3 ? null : bank?.id ?? null,
          bankName: type === 3 ? null : bank?.name ?? null,
          currency: str('currency') || 'CLP',
          initialBalance: num('initialBalance'),
          creditLimit: credit ? num('creditLimit') : null,
          billingDay: credit && num('billingDay') > 0 ? num('billingDay') : null,
          dueDay: credit && num('dueDay') > 0 ? num('dueDay') : null,
          createCard: type !== 3,
          cardBrand: num('cardBrand'),
          cardLastFourDigits: lastFour || null,
        };
        return payload;
      }
    }
  };

  /** Lo que en la web validaba el navegador (campos required). */
  const validate = (payload: AnyDraftPayload): string | null => {
    if ('amount' in payload && !((payload.amount ?? 0) > 0)) return 'El monto debe ser mayor a cero.';
    if ('description' in payload && 'accountId' in payload && !payload.description) return 'Escribe una descripción.';
    if ((draft.type === 'expense' || draft.type === 'income') && !num('accountId')) return 'Elige una cuenta.';
    if (draft.type === 'cardPayment' && (!num('creditAccountId') || !num('sourceAccountId')))
      return 'Elige la tarjeta y la cuenta desde la que pagas.';
    if (draft.type === 'transfer' && (!num('sourceAccountId') || !num('destinationAccountId')))
      return 'Elige ambas cuentas.';
    if (draft.type === 'account') {
      const p = payload as AccountDraftPayload;
      if (!p.name) return 'Escribe el nombre de la cuenta.';
      if (p.accountType !== 3 && !p.bankId) return 'Elige el banco o institución.';
      if ((p.accountType === 4 || p.accountType === 5) && !(Number(p.creditLimit) > 0)) return 'Completa el cupo total.';
      if (p.cardLastFourDigits && !/^\d{4}$/.test(p.cardLastFourDigits)) return 'Los últimos dígitos deben ser 4.';
    }
    return null;
  };

  const handleSubmit = async () => {
    setError(null);
    const payload = buildPayload();
    const invalid = validate(payload);
    if (invalid) {
      setError(invalid);
      return;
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

  const amountField = (
    <Field label="Monto">
      <NumericValueInput value={num('amount')} onChangeValue={(v) => set('amount', v)} placeholder="0" />
    </Field>
  );

  const dateField = (
    <Field label="Fecha">
      <DateField value={str('date')} onChange={(v) => set('date', v)} />
    </Field>
  );

  const descriptionField = (
    <Field label="Descripción">
      <Input maxLength={120} value={str('description')} onChangeText={(v) => set('description', v)} />
    </Field>
  );

  const categoryField = (
    <Field label="Categoría">
      <Select
        value={form.categoryId ? Number(form.categoryId) : ''}
        options={categoryOptions}
        emptyLabel="Sin categoría"
        onChange={(v) => set('categoryId', v === '' ? null : v)}
      />
    </Field>
  );

  const accountType = num('accountType');
  const accountIsCredit = accountType === 4 || accountType === 5;
  const activeCards = selectedAccount?.cards.filter((c) => c.isActive) ?? [];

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
          {draft.type === 'expense' && (
            <>
              {amountField}
              {descriptionField}
              <Field label="Cuenta o tarjeta" hint={num('accountId') ? undefined : MISSING_ACCOUNT_HINT}>
                <View className={num('accountId') ? '' : MISSING_BOX}>
                  <Select
                    value={num('accountId') || ''}
                    options={accountOptions(() => true)}
                    placeholder="Selecciona una cuenta"
                    onChange={(v) => {
                      const account = accountById.get(Number(v));
                      setForm((prev) => ({
                        ...prev,
                        accountId: Number(v),
                        cardId: account?.cards.find((c) => c.isActive)?.id ?? null,
                        installments: account && isCredit(account) ? prev.installments : 1,
                      }));
                    }}
                  />
                </View>
              </Field>
              {activeCards.length > 1 && (
                <Field label="Tarjeta">
                  <Select
                    value={form.cardId ? Number(form.cardId) : ''}
                    options={activeCards.map((c) => ({
                      value: c.id,
                      label: `${c.name}${c.lastFourDigits ? ` ****${c.lastFourDigits}` : ''}`,
                    }))}
                    onChange={(v) => set('cardId', v === '' ? null : v)}
                  />
                </Field>
              )}
              {categoryField}
              {selectedAccount && isCredit(selectedAccount) && (
                <Field label="Cuotas" hint="1 = al contado. Si es en cuotas, el monto es el total de la compra.">
                  <NumericValueInput
                    value={num('installments') || 1}
                    maxLength={2}
                    onChangeValue={(v) => set('installments', Math.min(48, v))}
                  />
                </Field>
              )}
              {dateField}
            </>
          )}

          {draft.type === 'income' && (
            <>
              {amountField}
              {descriptionField}
              <Field label="Cuenta" hint={num('accountId') ? undefined : MISSING_ACCOUNT_HINT}>
                <View className={num('accountId') ? '' : MISSING_BOX}>
                  <Select
                    value={num('accountId') || ''}
                    options={accountOptions(isLiquid)}
                    placeholder="Selecciona una cuenta"
                    onChange={(v) => set('accountId', Number(v))}
                  />
                </View>
              </Field>
              {categoryField}
              {dateField}
            </>
          )}

          {draft.type === 'cardPayment' && (
            <>
              {amountField}
              <Field label="Tarjeta a pagar">
                <Select
                  value={num('creditAccountId') || ''}
                  options={accountOptions(isCredit)}
                  placeholder="Selecciona una tarjeta"
                  onChange={(v) => set('creditAccountId', Number(v))}
                />
              </Field>
              <Field label="Pagar desde">
                <Select
                  value={num('sourceAccountId') || ''}
                  options={accountOptions(isLiquid)}
                  placeholder="Selecciona una cuenta"
                  onChange={(v) => set('sourceAccountId', Number(v))}
                />
              </Field>
              {dateField}
            </>
          )}

          {draft.type === 'transfer' && (
            <>
              {amountField}
              <Field label="Desde">
                <Select
                  value={num('sourceAccountId') || ''}
                  options={accountOptions(() => true)}
                  placeholder="Selecciona una cuenta"
                  onChange={(v) => set('sourceAccountId', Number(v))}
                />
              </Field>
              <Field label="Hacia">
                <Select
                  value={num('destinationAccountId') || ''}
                  options={accountOptions((a) => a.id !== num('sourceAccountId'))}
                  placeholder="Selecciona una cuenta"
                  onChange={(v) => set('destinationAccountId', Number(v))}
                />
              </Field>
              {descriptionField}
              {dateField}
            </>
          )}

          {draft.type === 'account' && (
            <>
              <Field label="Nombre">
                <Input maxLength={100} value={str('name')} onChangeText={(v) => set('name', v)} />
              </Field>
              <Field label="Tipo">
                <Select
                  value={accountType}
                  options={Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                  onChange={(v) => set('accountType', Number(v))}
                />
              </Field>
              {accountType !== 3 && (
                <Field label="Banco o institución">
                  <Select
                    value={form.bankId ? Number(form.bankId) : ''}
                    options={banks.map((b) => ({ value: b.id, label: b.name }))}
                    placeholder="Selecciona un banco"
                    onChange={(v) => set('bankId', v === '' ? null : Number(v))}
                  />
                </Field>
              )}
              <Field label={accountIsCredit ? 'Cupo utilizado' : 'Saldo actual'}>
                <NumericValueInput value={num('initialBalance')} onChangeValue={(v) => set('initialBalance', v)} />
              </Field>
              {accountIsCredit && (
                <>
                  <Field label="Cupo total">
                    <NumericValueInput value={num('creditLimit') || null} onChangeValue={(v) => set('creditLimit', v)} />
                  </Field>
                  <View className="flex-row gap-3">
                    <Field label="Día de facturación" className="flex-1">
                      <NumericValueInput
                        maxLength={2}
                        value={num('billingDay') || null}
                        onChangeValue={(v) => set('billingDay', Math.min(31, v))}
                      />
                    </Field>
                    <Field label="Día de pago" className="flex-1">
                      <NumericValueInput
                        maxLength={2}
                        value={num('dueDay') || null}
                        onChangeValue={(v) => set('dueDay', Math.min(31, v))}
                      />
                    </Field>
                  </View>
                </>
              )}
              {accountType !== 3 && (
                <View className="flex-row gap-3">
                  <Field label="Marca" className="flex-1">
                    <Select
                      value={num('cardBrand')}
                      options={Object.entries(CARD_BRAND_LABELS).map(([value, label]) => ({ value: Number(value), label }))}
                      onChange={(v) => set('cardBrand', Number(v))}
                    />
                  </Field>
                  <Field label="Últimos 4 dígitos" className="flex-1">
                    <Input
                      keyboardType="number-pad"
                      maxLength={4}
                      value={str('cardLastFourDigits')}
                      onChangeText={(v) => set('cardLastFourDigits', v.replace(/\D/g, ''))}
                    />
                  </Field>
                </View>
              )}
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
