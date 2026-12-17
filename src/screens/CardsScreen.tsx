import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  HandCoins,
  Landmark,
  PiggyBank,
  Plus,
  Share2,
  Wallet,
  X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { formatCLP } from '../lib/currency';
import { getErrorMessage, request } from '../lib/apiClient';
import { onAppEvents } from '../lib/events';
import type { Account, CardItem } from '../types/finance';
import { deleteLoan, getLoans, type Loan } from '../services/loansService';
import { deleteAccount, deleteCard } from '../services/accountsService';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import { TRANSACTIONS_CHANGED_EVENT } from '../services/transactionsService';
import StatementsModal from '../components/statements/StatementsModal';
import UpdateBalanceModal from '../components/guide/UpdateBalanceModal';
import ConfirmDeleteModal from '../components/ui/ConfirmDeleteModal';
import NekoUploadHint from '../components/neko/NekoUploadHint';
import NekoPageTip from '../components/neko/NekoPageTip';
import LoanCard from '../components/loans/LoanCard';
import AddLoanModal from '../components/loans/AddLoanModal';
import PayLoanModal from '../components/loans/PayLoanModal';
import AddAccountModal from '../components/cards/AddAccountModal';
import AccountDrawer from '../components/accounts/AccountDrawer';
import CardFormModal from '../components/accounts/CardFormModal';
import { CreditAccountTile, MoneyAccountTile } from '../components/accounts/AccountTiles';
import EditAccountModal from '../components/cards/EditAccountModal';
import PayCardModal from '../components/guide/PayCardModal';
import TransferInfoModal from '../components/transfer/TransferInfoModal';
import {
  ACCOUNT_GROUPS,
  ACCOUNT_TYPE_LABELS,
  canHaveCards,
  getAccountGroupKey,
  isLiquidAccount,
  type AccountGroupKey,
} from '../components/cards/shared';
import { PageHeader } from '../components/ui/PageHeader';
import { ActionButton } from '../components/ui/buttons';
import { Screen } from '../components/ui/Screen';
import { LoadingView, confirm } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';

type FilterTab = 'all' | AccountGroupKey;

// Qué se está por eliminar (abre el modal de confirmación)
type DeleteTarget = { kind: 'account'; account: Account } | { kind: 'card'; card: CardItem; account: Account };

// Ícono y colores de cada grupo (los textos están en ACCOUNT_GROUPS)
const GROUP_ICONS: Record<AccountGroupKey, { Icon: LucideIcon; color: string; bg: string }> = {
  credit: { Icon: CreditCard, color: colors.yellow400, bg: 'bg-neutral-900' },
  checking: { Icon: Landmark, color: colors.green600, bg: 'bg-green-100' },
  prepaid: { Icon: PiggyBank, color: colors.blue600, bg: 'bg-blue-100' },
  cash: { Icon: Banknote, color: '#d97706', bg: 'bg-amber-100' },
  savings: { Icon: PiggyBank, color: colors.sky700, bg: 'bg-sky-100' },
  loan: { Icon: HandCoins, color: colors.red500, bg: 'bg-red-100' },
  other: { Icon: Wallet, color: colors.neutral500, bg: 'bg-neutral-100' },
};

function SummaryTile({
  label,
  value,
  valueClass,
  hint,
}: {
  label: string;
  value: number;
  valueClass: string;
  hint?: string;
}) {
  return (
    <View className="flex-1 rounded-2xl border border-neutral-100 bg-white p-4 shadow-sm">
      <Text numberOfLines={1} className="text-xs font-bold text-neutral-500">
        {label}
      </Text>
      <Text numberOfLines={1} adjustsFontSizeToFit className={`text-xl font-black ${valueClass}`}>
        {formatCLP(value)}
      </Text>
      {!!hint && (
        <Text numberOfLines={1} className="text-[11px] text-neutral-400">
          {hint}
        </Text>
      )}
    </View>
  );
}

export default function CardsScreen() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('all');

  // Créditos (línea aparte de las tarjetas)
  const [loans, setLoans] = useState<Loan[]>([]);
  const [isAddLoanOpen, setIsAddLoanOpen] = useState(false);
  const [payingLoan, setPayingLoan] = useState<Loan | null>(null);
  const [deletingLoanId, setDeletingLoanId] = useState<number | null>(null);

  // Estados de cuenta de una tarjeta (subir, historial, editar, eliminar)
  const [statementsAccount, setStatementsAccount] = useState<Account | null>(null);

  // Eliminar cuenta o tarjeta (con historial se archiva)
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // v2: "Actualizar saldo" (foto de lo que dice el banco)
  const [updatingAccount, setUpdatingAccount] = useState<Account | null>(null);

  // Modales
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  // Agregar tarjeta (con cuenta fija o a elegir) o editar una existente
  const [cardForm, setCardForm] = useState<{ accountId?: number | null; card?: CardItem | null } | null>(null);
  // Hoja con el detalle de una cuenta (se toma de la lista para que se refresque sola)
  const [selectedAccountId, setSelectedAccountId] = useState<number | null>(null);
  const [payingAccount, setPayingAccount] = useState<Account | null>(null);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  // Datos de transferencia: null = cerrado, 0 = todas las cuentas, id = una cuenta
  const [transferAccountId, setTransferAccountId] = useState<number | null>(null);

  const accountsWithCards = accounts.filter(canHaveCards);
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;
  const liquidAccounts = accounts.filter(isLiquidAccount);

  // Cuentas agrupadas por tipo, en el orden de ACCOUNT_GROUPS (solo grupos con cuentas)
  const accountGroups = ACCOUNT_GROUPS.map((group) => ({
    ...group,
    accounts: accounts
      .filter((a) => getAccountGroupKey(a) === group.key)
      // Tarjetas antes que líneas de crédito; después por nombre
      .sort(
        (a, b) =>
          Number(a.typeName === 'CreditLine') - Number(b.typeName === 'CreditLine') ||
          a.name.localeCompare(b.name, 'es'),
      ),
  }))
    // Los créditos de /Loans también cuentan para el grupo "Créditos"
    .map((group) => ({ ...group, count: group.accounts.length + (group.key === 'loan' ? loans.length : 0) }))
    .filter((group) => group.count > 0);

  const filtered =
    activeTab === 'all' ? accountGroups : accountGroups.filter((g) => g.key === activeTab);
  const visibleGroups = filtered.length > 0 ? filtered : accountGroups;

  // Resumen general. Solo tarjetas y líneas de crédito usan cupo: los créditos (Loan) van aparte.
  const creditAccounts = accounts.filter((a) => getAccountGroupKey(a) === 'credit');
  const totalLiquid = liquidAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const totalCreditUsed = creditAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
  const totalCreditAvailable = creditAccounts.reduce((sum, a) => sum + (a.availableCredit || 0), 0);
  const totalCardsPaymentThisMonth = creditAccounts.reduce(
    (sum, a) => sum + (a.paymentRequiredThisMonth || 0),
    0,
  );
  const totalLoansPaymentThisMonth = loans
    .filter((l) => !l.isCurrentMonthPaid && l.paidInstallments < l.totalInstallments)
    .reduce((sum, l) => sum + (l.monthlyPayment || 0), 0);
  const totalPaymentThisMonth = totalCardsPaymentThisMonth + totalLoansPaymentThisMonth;

  const groupSummary = (key: AccountGroupKey, list: Account[]) => {
    const total = list.reduce((sum, a) => sum + (a.balance || 0), 0);
    if (key === 'credit') return `Utilizado ${formatCLP(total)}`;
    if (key === 'loan') {
      const loansDebt = loans.reduce((sum, l) => sum + (l.outstandingBalance || 0), 0);
      return `Deuda ${formatCLP(total + loansDebt)}`;
    }
    return `Saldo ${formatCLP(total)}`;
  };

  const fetchAccounts = useCallback(async () => {
    try {
      const [accountsResponse, loansResponse] = await Promise.all([
        request<Account[]>('/Accounts/me', { auth: true }),
        // Si /Loans/me falla, la pantalla sigue mostrando cuentas y tarjetas
        getLoans().catch(() => [] as Loan[]),
      ]);
      setAccounts(accountsResponse);
      setLoans(Array.isArray(loansResponse) ? loansResponse : []);
      setError(null);
    } catch {
      setError('No pudimos cargar tus cuentas y tarjetas.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  // Lo que NekoAI registra (borradores confirmados) mueve saldos y cupos: se recargan solos
  useEffect(() => onAppEvents([DRAFTS_CHANGED_EVENT, TRANSACTIONS_CHANGED_EVENT], () => fetchAccounts()), [fetchAccounts]);

  /* ── Eliminar cuenta o tarjeta ── */

  const askDelete = (target: DeleteTarget) => {
    setDeleteError(null);
    setDeleteTarget(target);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const result =
        deleteTarget.kind === 'account' ? await deleteAccount(deleteTarget.account.id) : await deleteCard(deleteTarget.card.id);
      setNotice(result?.message || (deleteTarget.kind === 'account' ? 'Cuenta eliminada.' : 'Tarjeta eliminada.'));
      setDeleteTarget(null);
      fetchAccounts();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'No se pudo eliminar. Inténtalo nuevamente.'));
    } finally {
      setIsDeleting(false);
    }
  };

  // Texto del modal de confirmación según lo que se elimina
  const deleteDialog = (() => {
    if (!deleteTarget) return null;

    if (deleteTarget.kind === 'card') {
      const { card, account } = deleteTarget;
      const digits = card.lastFourDigits ? ` •••• ${card.lastFourDigits}` : '';
      return {
        title: `¿Eliminar la tarjeta "${card.name}"?`,
        description: `${card.name}${digits} · ${account.name}`,
        consequences: [
          'Deja de aparecer y de ofrecerse al registrar gastos.',
          `El saldo y el cupo son de la cuenta ${account.name}, así que no cambian.`,
          'Si tiene movimientos, se archiva: esos movimientos se conservan.',
        ],
        confirmLabel: 'Eliminar tarjeta',
      };
    }

    const { account } = deleteTarget;
    const isCredit = account.isCreditAccount;
    const consequences = [
      'Si tiene movimientos, se archiva: desaparece de tus cuentas y totales, pero sus movimientos se mantienen en tus meses anteriores.',
      'Ya no podrás registrar movimientos en ella.',
    ];
    if (Math.round(account.balance || 0) !== 0) {
      consequences.push(`Su ${isCredit ? 'cupo utilizado' : 'saldo'} (${formatCLP(account.balance)}) dejará de contar en tus totales.`);
    }
    if (account.cards.length > 0) {
      consequences.push(
        account.cards.length === 1 ? 'Su tarjeta también se elimina.' : `Sus ${account.cards.length} tarjetas también se eliminan.`,
      );
    }
    consequences.push('Sus egresos e ingresos fijos se pausan (no se generan cobros ni ingresos nuevos).');

    return {
      title: `¿Eliminar la cuenta "${account.name}"?`,
      description: [account.bankName, ACCOUNT_TYPE_LABELS[account.typeName] ?? account.typeName].filter(Boolean).join(' · '),
      consequences,
      confirmLabel: 'Eliminar cuenta',
    };
  })();

  const handleDeleteLoan = async (loan: Loan) => {
    const ok = await confirm(
      'Eliminar crédito',
      `¿Eliminar el crédito "${loan.name}"? Los pagos ya registrados no se borran.`,
      { confirmText: 'Eliminar' },
    );
    if (!ok) return;
    setDeletingLoanId(loan.id);
    try {
      await deleteLoan(loan.id);
      fetchAccounts();
    } catch (err) {
      Alert.alert('Error', getErrorMessage(err, 'No se pudo eliminar el crédito. Inténtalo nuevamente.'));
    } finally {
      setDeletingLoanId(null);
    }
  };

  const afterSave = (close: () => void) => () => {
    close();
    fetchAccounts();
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <LoadingView message="Cargando tus tarjetas y cuentas..." />
      </Screen>
    );
  }

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'all', label: `Todas (${accounts.length + loans.length})` },
    ...accountGroups.map((g) => ({
      key: g.key as FilterTab,
      label: `${g.shortLabel} (${g.count})`,
    })),
  ];

  return (
    <Screen
      contentClassName="p-4 gap-6 pb-24"
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        fetchAccounts();
      }}
    >
      <ConfirmDeleteModal
        open={deleteDialog !== null}
        title={deleteDialog?.title ?? ''}
        description={deleteDialog?.description}
        consequences={deleteDialog?.consequences}
        confirmLabel={deleteDialog?.confirmLabel}
        loading={isDeleting}
        error={deleteError}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      {statementsAccount && (
        <StatementsModal account={statementsAccount} onClose={() => setStatementsAccount(null)} onChanged={fetchAccounts} />
      )}

      <UpdateBalanceModal
        account={updatingAccount}
        onClose={() => setUpdatingAccount(null)}
        onSaved={(updated) => {
          setUpdatingAccount(null);
          setNotice(updated ? `${updated.name} quedó al día.` : 'Listo: registramos lo que leyó NekoAI.');
          fetchAccounts();
        }}
      />

      <AddAccountModal
        open={isAddAccountModalOpen}
        onClose={() => setIsAddAccountModalOpen(false)}
        onSaved={afterSave(() => setIsAddAccountModalOpen(false))}
      />

      <EditAccountModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSaved={afterSave(() => setEditingAccount(null))}
      />

      {/* v2: "Ya pagué" la tarjeta (total, mínimo u otro monto) */}
      <PayCardModal
        card={payingAccount}
        accounts={accounts}
        onClose={() => setPayingAccount(null)}
        onSaved={(updated) => {
          setPayingAccount(null);
          setNotice(`Pago registrado en ${updated.name}.`);
          fetchAccounts();
        }}
      />

      <TransferInfoModal
        open={transferAccountId !== null}
        accountId={transferAccountId || null}
        onClose={() => setTransferAccountId(null)}
      />

      <AccountDrawer
        account={selectedAccount}
        onClose={() => setSelectedAccountId(null)}
        onPay={setPayingAccount}
        onStatements={setStatementsAccount}
        onUpdateBalance={setUpdatingAccount}
        onTransferInfo={(account) => setTransferAccountId(account.id)}
        onEdit={setEditingAccount}
        onDelete={(account) => askDelete({ kind: 'account', account })}
        onAddCard={(account) => setCardForm({ accountId: account.id })}
        onEditCard={(card) => setCardForm({ card })}
        onDeleteCard={(card, account) => askDelete({ kind: 'card', card, account })}
      />

      <CardFormModal
        open={cardForm !== null}
        accounts={accountsWithCards}
        accountId={cardForm?.accountId ?? null}
        card={cardForm?.card ?? null}
        onClose={() => setCardForm(null)}
        onSaved={afterSave(() => setCardForm(null))}
      />

      <AddLoanModal
        open={isAddLoanOpen}
        payFromAccounts={liquidAccounts}
        onClose={() => setIsAddLoanOpen(false)}
        onSaved={afterSave(() => setIsAddLoanOpen(false))}
      />

      <PayLoanModal
        loan={payingLoan}
        payFromAccounts={liquidAccounts}
        onClose={() => setPayingLoan(null)}
        onSaved={afterSave(() => setPayingLoan(null))}
      />

      <PageHeader
        title="Cuentas y tarjetas"
        subtitle="Administra tus saldos y cupos, paga tus tarjetas y sube estados de cuenta"
        actions={
          <>
            <ActionButton
              onPress={() => setIsAddAccountModalOpen(true)}
              icon={<Plus size={16} color={colors.white} />}
              label="Nueva cuenta"
            />
            <ActionButton
              variant="light"
              onPress={() => setCardForm({})}
              disabled={accountsWithCards.length === 0}
              icon={<CreditCard size={16} color={colors.neutral700} />}
              label="Nueva tarjeta"
            />
            <ActionButton
              variant="light"
              onPress={() => setIsAddLoanOpen(true)}
              icon={<HandCoins size={16} color={colors.neutral700} />}
              label="Nuevo crédito"
            />
            <ActionButton
              variant="light"
              onPress={() => setTransferAccountId(0)}
              icon={<Share2 size={16} color={colors.neutral700} />}
              label="Datos para transferir"
            />
          </>
        }
      />
      <NekoPageTip pathname="/tarjetas" />

      {!!error && (
        <View className="flex-row items-center gap-3 rounded-2xl border border-red-100 bg-red-50 p-4">
          <AlertTriangle size={20} color={colors.red600} />
          <Text className="flex-1 text-sm text-red-700">{error}</Text>
        </View>
      )}

      {!!notice && (
        <View accessibilityLiveRegion="polite" className="flex-row items-start gap-3 rounded-2xl border border-green-100 bg-green-50 p-4">
          <CheckCircle2 size={20} color={colors.green600} />
          <Text className="flex-1 text-sm text-green-800">{notice}</Text>
          <Pressable onPress={() => setNotice(null)} accessibilityLabel="Cerrar aviso" hitSlop={8}>
            <X size={16} color={colors.green700} />
          </Pressable>
        </View>
      )}

      {/* Resumen general */}
      {(accounts.length > 0 || loans.length > 0) && (
        <View className="gap-3">
          <View className="flex-row gap-3">
            <SummaryTile label="Saldo en cuentas" value={totalLiquid} valueClass="text-neutral-900" hint="Vista, prepago y efectivo" />
            <SummaryTile
              label="Cupo utilizado"
              value={totalCreditUsed}
              valueClass="text-red-500"
              hint={`${creditAccounts.length} ${creditAccounts.length === 1 ? 'cuenta de crédito' : 'cuentas de crédito'}`}
            />
          </View>
          <View className="flex-row gap-3">
            <SummaryTile label="Cupo disponible" value={totalCreditAvailable} valueClass="text-green-600" />
            <SummaryTile
              label="A pagar este mes"
              value={totalPaymentThisMonth}
              valueClass="text-neutral-900"
              hint={loans.length > 0 ? 'Tarjetas + cuotas de créditos' : 'Suma de tus tarjetas'}
            />
          </View>
        </View>
      )}

      {/* Filtros por tipo de cuenta */}
      {accountGroups.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                className={`rounded-xl px-4 py-2 ${
                  active ? 'bg-neutral-900' : 'border border-neutral-200 bg-white'
                }`}
              >
                <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-neutral-600'}`}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Listado de Cuentas y Tarjetas */}
      {accounts.length === 0 && loans.length === 0 ? (
        <View className="items-center rounded-3xl border border-neutral-100 bg-white p-8 shadow-sm">
          <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100">
            <Landmark size={24} color={colors.neutral500} />
          </View>
          <Text className="mb-1 font-bold text-neutral-900">Aún no tienes cuentas</Text>
          <Text className="mb-5 text-center text-sm text-neutral-500">
            Crea una cuenta para registrar tus saldos. Después podrás vincularle tus tarjetas.
          </Text>
          <View className="items-center gap-2">
            <Pressable
              onPress={() => setIsAddAccountModalOpen(true)}
              className="flex-row items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 active:bg-neutral-800"
            >
              <Plus size={16} color={colors.white} />
              <Text className="text-sm font-bold text-white">Crear mi primera cuenta</Text>
            </Pressable>
            <NekoUploadHint
              label="Subir estado de cuenta o cartola"
              hint="NekoAI crea la cuenta o tarjeta por ti a partir del documento."
            />
          </View>
        </View>
      ) : (
        <View className="gap-8">
          {visibleGroups.map((group) => {
            const { Icon, color, bg } = GROUP_ICONS[group.key];
            return (
              <View key={group.key} className="gap-3" accessibilityLabel={group.title}>
                <View className="flex-row items-end justify-between gap-3 px-1">
                  <View className="flex-1 flex-row items-center gap-3">
                    <View className={`h-9 w-9 items-center justify-center rounded-xl ${bg}`}>
                      <Icon size={16} color={color} />
                    </View>
                    <View className="flex-1">
                      <Text numberOfLines={1} className="font-bold text-neutral-900">
                        {group.title}{' '}
                        <Text className="font-medium text-neutral-400">({group.count})</Text>
                      </Text>
                      {!!group.description && (
                        <Text numberOfLines={1} className="text-xs text-neutral-500">
                          {group.description}
                        </Text>
                      )}
                    </View>
                  </View>
                  <Text className="text-xs font-bold text-neutral-500">
                    {groupSummary(group.key, group.accounts)}
                  </Text>
                </View>

                <View className="gap-4">
                  {group.key === 'loan' &&
                    loans.map((loan) => (
                      <LoanCard
                        key={`loan-${loan.id}`}
                        loan={loan}
                        isDeleting={deletingLoanId === loan.id}
                        onPay={setPayingLoan}
                        onDelete={handleDeleteLoan}
                      />
                    ))}
                  {group.accounts.map((account) =>
                    account.isCreditAccount ? (
                      <CreditAccountTile
                        key={account.id}
                        account={account}
                        onOpen={() => setSelectedAccountId(account.id)}
                        onPay={() => setPayingAccount(account)}
                        onStatements={() => setStatementsAccount(account)}
                      />
                    ) : (
                      <MoneyAccountTile
                        key={account.id}
                        account={account}
                        onOpen={() => setSelectedAccountId(account.id)}
                        onUpdateBalance={() => setUpdatingAccount(account)}
                        onTransferInfo={() => setTransferAccountId(account.id)}
                        onAddCard={() => setCardForm({ accountId: account.id })}
                      />
                    ),
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
