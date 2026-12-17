import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import type { Account, CardItem } from '../../types/finance';
import { getErrorMessage } from '../../lib/apiClient';
import { createCard, getCardProducts, updateCard, type CardProduct } from '../../services/accountsService';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { ErrorNote, Field, Input, NumberInput, Select } from '../ui/form';
import { colors } from '../ui/theme';
import { BRAND_OPTIONS } from '../cards/shared';
import CardArt from './CardArt';

const BRAND_NAMES: Record<number, string> = { 0: 'Unknown', 1: 'Visa', 2: 'Mastercard', 3: 'Amex' };

/** Tipo de plástico que emite cada tipo de cuenta (igual que Account.AddCard en la API). */
const cardTypeFor = (account?: Account) =>
  !account ? 'Debit' : account.isCreditAccount ? 'Credit' : account.typeName === 'Prepaid' ? 'Prepaid' : 'Debit';

interface Props {
  open: boolean;
  /** Cuentas que admiten tarjetas (para elegir cuando no viene una fija). */
  accounts: Account[];
  /** Cuenta preseleccionada (desde su tile o su panel). */
  accountId?: number | null;
  /** Si viene, se edita esa tarjeta. */
  card?: CardItem | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Agregar o editar una tarjeta, con vista previa en vivo y su diseño (automático o del catálogo). */
export default function CardFormModal({ open, accounts, accountId, card, onClose, onSaved }: Props) {
  const isEdit = Boolean(card);
  const [selectedAccountId, setSelectedAccountId] = useState<number | ''>('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState(0);
  const [lastFour, setLastFour] = useState('');
  const [productId, setProductId] = useState<number | null>(null);
  const [products, setProducts] = useState<CardProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reiniciar el formulario cada vez que se abre (`accounts` queda fuera: se recalcula en cada render del padre)
  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedAccountId(card?.accountId ?? accountId ?? accounts[0]?.id ?? '');
    setName(card?.name ?? '');
    setBrand(card?.brandCode ?? 0);
    setLastFour(card?.lastFourDigits ?? '');
    setProductId(card?.cardProductId ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, card, accountId]);

  const account = accounts.find((a) => a.id === selectedAccountId);
  const cardType = cardTypeFor(account);
  const bankId = account?.bankId ?? null;

  // Catálogo del banco de la cuenta
  useEffect(() => {
    if (!open || !bankId) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    setLoadingProducts(true);
    getCardProducts(bankId, cardType)
      .then((list) => !cancelled && setProducts(list))
      .finally(() => !cancelled && setLoadingProducts(false));
    return () => {
      cancelled = true;
    };
  }, [open, bankId, cardType]);

  const product = products.find((p) => p.id === productId) ?? null;
  const brandName = BRAND_NAMES[brand] ?? 'Unknown';

  const preview = useMemo(
    () => ({
      name: name.trim() || 'Mi tarjeta',
      cardTypeName: cardType,
      brandName,
      lastFourDigits: lastFour.length === 4 ? lastFour : null,
      imageUrl: product?.imageUrl ?? null,
      productName: product?.name ?? null,
    }),
    [name, cardType, brandName, lastFour, product],
  );

  const pickProduct = (p: CardProduct | null) => {
    setProductId(p?.id ?? null);
    // La marca del producto se propone si aún no se eligió una
    if (p && brand === 0 && p.brandCode > 0) setBrand(p.brandCode);
  };

  const handleSubmit = async () => {
    if (!selectedAccountId) return setError('Selecciona la cuenta a la que pertenece la tarjeta.');
    if (name.trim().length < 2) return setError('Escribe el nombre de la tarjeta (ej: Física, Virtual).');
    if (lastFour && lastFour.length !== 4) return setError('Los últimos dígitos deben ser 4 números.');

    setSaving(true);
    setError(null);
    const payload = { name: name.trim(), brand, lastFourDigits: lastFour || null, cardProductId: productId };
    try {
      if (card) await updateCard(card.id, payload);
      else await createCard(Number(selectedAccountId), payload);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar la tarjeta. Inténtalo nuevamente.'));
    } finally {
      setSaving(false);
    }
  };

  const designOptions: { key: string; label: string; product: CardProduct | null }[] = [
    { key: 'auto', label: account?.bankName ? `Diseño ${account.bankName}` : 'Diseño automático', product: null },
    ...products.map((p) => ({ key: `p-${p.id}`, label: p.name, product: p })),
  ];

  return (
    <ModalSheet open={open} onClose={onClose}>
      <Text className="mb-1 pr-8 text-xl font-bold text-neutral-900">{isEdit ? 'Editar tarjeta' : 'Agregar tarjeta'}</Text>
      <Text className="mb-5 text-sm text-neutral-500">
        {account ? [account.name, account.bankName].filter(Boolean).join(' · ') : 'Elige la cuenta a la que pertenece'}
      </Text>

      {/* Vista previa en vivo */}
      <View className="mb-6 self-center" style={{ width: '88%', maxWidth: 300 }}>
        <CardArt
          card={preview}
          bankName={account?.bankName}
          bankColor={account?.bankColor}
          bankLogoUrl={account?.bankLogoUrl}
          size="lg"
        />
      </View>

      <View className="gap-4">
        {!isEdit && !accountId && (
          <Field label="Cuenta">
            <Select
              value={selectedAccountId}
              onChange={(v) => {
                setSelectedAccountId(v);
                setProductId(null);
              }}
              placeholder="Selecciona una cuenta"
              options={accounts.map((a) => ({ value: a.id, label: `${a.name}${a.bankName ? ` (${a.bankName})` : ''}` }))}
            />
          </Field>
        )}

        {/* Diseño: automático o del catálogo */}
        {!!bankId && (
          <View>
            <View className="mb-2 flex-row items-center gap-2">
              <Text className="text-sm font-bold text-neutral-700">Diseño</Text>
              {loadingProducts && <ActivityIndicator size="small" color={colors.neutral400} />}
            </View>
            <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
              {designOptions.map((opt) => {
                const selected = (opt.product?.id ?? null) === productId;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => pickProduct(opt.product)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    style={{ width: '31%' }}
                    className={`rounded-xl p-1.5 ${selected ? 'border-2 border-neutral-900 bg-neutral-50' : 'border border-neutral-200'}`}
                  >
                    <CardArt
                      card={{ name: opt.label, cardTypeName: cardType, brandName, imageUrl: opt.product?.imageUrl }}
                      bankColor={account?.bankColor}
                      size="sm"
                    />
                    <Text numberOfLines={2} className="mt-1.5 text-[11px] font-bold text-neutral-700">
                      {opt.label}
                    </Text>
                    {selected && (
                      <View className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-neutral-900">
                        <Check size={12} color={colors.white} />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
            {!loadingProducts && products.length === 0 && (
              <Text className="mt-2 text-[11px] text-neutral-400">
                Aún no tenemos la imagen de las tarjetas de este banco; usamos sus colores y su logo.
              </Text>
            )}
          </View>
        )}

        <Field label="Nombre de la tarjeta">
          <Input placeholder="Ej: Física, Virtual, Adicional…" value={name} onChangeText={setName} maxLength={100} />
        </Field>

        <View className="flex-row gap-4">
          <Field label="Marca" className="flex-1">
            <Select value={brand} onChange={(v) => setBrand(v === '' ? 0 : v)} options={BRAND_OPTIONS} />
          </Field>
          <Field label="Últimos 4 dígitos" className="flex-1">
            <NumberInput maxLength={4} placeholder="Opcional" value={lastFour} onChangeText={setLastFour} />
          </Field>
        </View>

        {!!error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving} disabled={!selectedAccountId}>
          {isEdit ? 'Guardar cambios' : 'Guardar tarjeta'}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
