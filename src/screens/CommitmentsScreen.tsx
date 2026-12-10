import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileText,
  Home,
  Landmark,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Trash2,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import { request, getErrorMessage } from '../lib/apiClient';
import { formatCLP } from '../lib/currency';
import { onAppEvents } from '../lib/events';
import { getCategoriesApi, type CategoryItem } from '../services/categoriesService';
import {
  deleteCommitment,
  getCommitments,
  paidActionLabel,
  type Commitment,
  type CommitmentGroup,
  type CommitmentKind,
  type CommitmentsOverview,
} from '../services/commitmentsService';
import { formatGuideDate } from '../services/guideService';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import CommitmentFormModal from '../components/commitments/CommitmentFormModal';
import MarkPaidModal from '../components/commitments/MarkPaidModal';
import AddChequeModal from '../components/cheques/AddChequeModal';
import NekoPageTip from '../components/neko/NekoPageTip';
import { Screen } from '../components/ui/Screen';
import { PageHeader } from '../components/ui/PageHeader';
import { ActionButton } from '../components/ui/buttons';
import { LoadingView, confirm } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';
import type { Account } from '../types/finance';

const KIND_STYLE: Record<CommitmentKind, { Icon: LucideIcon; chip: string; color: string }> = {
  subscription: { Icon: Repeat, chip: 'bg-purple-100', color: colors.purple600 },
  bill: { Icon: Zap, chip: 'bg-yellow-100', color: colors.amber700 },
  rent: { Icon: Home, chip: 'bg-orange-100', color: colors.orange700 },
  other: { Icon: Receipt, chip: 'bg-neutral-100', color: colors.neutral600 },
  loan: { Icon: Landmark, chip: 'bg-red-100', color: colors.red600 },
  chequeIssued: { Icon: FileText, chip: 'bg-blue-100', color: colors.blue600 },
  chequeReceived: { Icon: Banknote, chip: 'bg-green-100', color: colors.green600 },
};

const GROUPS: { key: CommitmentGroup; title: string; description: (o: CommitmentsOverview) => string }[] = [
  { key: 'thisWeek', title: 'Esta semana', description: () => 'Lo que vence en los próximos 7 días (y lo atrasado).' },
  {
    key: 'beforePayday',
    title: 'Antes de tu sueldo',
    description: (o) =>
      o.periodIsCalendarMonth ? 'Lo que vence antes de fin de mes.' : `Lo que vence antes del ${formatGuideDate(o.periodEnd)}.`,
  },
  { key: 'later', title: 'Más adelante', description: () => 'Después de tu próximo sueldo: todavía no lo apartamos.' },
];

function SummaryTile({ label, value, hint, dark = false, valueClass }: { label: string; value: number; hint: string; dark?: boolean; valueClass: string }) {
  return (
    <View className={`flex-1 rounded-3xl p-4 ${dark ? 'bg-neutral-900' : 'border border-neutral-100 bg-white'}`}>
      <Text className={`text-xs ${dark ? 'text-neutral-400' : 'text-neutral-500'}`}>{label}</Text>
      <Text className={`mt-1 text-xl font-black ${valueClass}`} numberOfLines={1} adjustsFontSizeToFit>
        {formatCLP(value)}
      </Text>
      <Text className="mt-1 text-[11px] text-neutral-400">{hint}</Text>
    </View>
  );
}

/**
 * v2 (etapa 3): Compromisos. Toda la plata que ya sabes que vas a pagar (o recibir) en un solo lugar:
 * suscripciones, cuentas básicas, arriendo, otros, cuotas de créditos y cheques. Con "Ya lo pagué".
 */
export default function CommitmentsScreen() {
  const [overview, setOverview] = useState<CommitmentsOverview | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Commitment | null>(null);
  const [paying, setPaying] = useState<Commitment | null>(null);
  const [chequeOpen, setChequeOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [data, accountList, categoryList] = await Promise.all([
        getCommitments(),
        request<Account[]>('/Accounts/me', { auth: true }),
        getCategoriesApi(2).catch(() => [] as CategoryItem[]),
      ]);
      setOverview(data);
      setAccounts(accountList ?? []);
      setCategories(categoryList ?? []);
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos cargar tus compromisos.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // "Ya lo pagué" por chat o voz llega como borrador: al confirmarlo se recarga
  useEffect(() => onAppEvents([DRAFTS_CHANGED_EVENT], () => load()), [load]);

  const grouped = useMemo(() => {
    const map: Record<CommitmentGroup, Commitment[]> = { thisWeek: [], beforePayday: [], later: [] };
    overview?.items.forEach((item) => map[item.group].push(item));
    return map;
  }, [overview]);

  const handleDelete = async (item: Commitment) => {
    const ok = await confirm('Eliminar compromiso', `¿Eliminar "${item.name}" de tus compromisos?`, { confirmText: 'Eliminar' });
    if (!ok) return;
    setDeletingId(item.id);
    try {
      await deleteCommitment(item.id);
      setNotice(`${item.name} se eliminó.`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo eliminar. Inténtalo nuevamente.'));
    } finally {
      setDeletingId(null);
    }
  };

  const renderItem = (item: Commitment, index: number) => {
    const style = KIND_STYLE[item.kind] ?? KIND_STYLE.other;
    const overdue = item.status === 'overdue';
    const payWith = item.isCardCharged ? item.cardName ?? item.accountName : item.accountName;

    return (
      <View key={`${item.source}-${item.id}`} className={`gap-3 py-4 ${index > 0 ? 'border-t border-neutral-100' : ''}`}>
        <View className="flex-row items-start gap-3">
          <View className={`h-10 w-10 items-center justify-center rounded-xl ${style.chip}`}>
            <style.Icon size={20} color={style.color} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="font-bold text-neutral-900" numberOfLines={1}>
              {item.name}
            </Text>
            <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
              <Text className="text-xs text-neutral-500">{item.kindLabel}</Text>
              {!!payWith && (
                <View className="flex-row items-center gap-1">
                  {item.isCardCharged && <CreditCard size={12} color={colors.neutral500} />}
                  <Text className="text-xs text-neutral-500">
                    {item.isCardCharged ? `en ${payWith}` : item.source === 'loan' ? payWith : `desde ${payWith}`}
                  </Text>
                </View>
              )}
              {item.source === 'loan' && !!item.totalInstallments && (
                <Text className="text-xs text-neutral-500">
                  cuota {(item.paidInstallments ?? 0) + 1} de {item.totalInstallments}
                </Text>
              )}
            </View>
            {item.paidThisCycle && !!item.lastPaidOn && (
              <View className="mt-0.5 flex-row items-center gap-1">
                <CheckCircle2 size={12} color={colors.green700} />
                <Text className="text-[11px] font-semibold text-green-700">Cobrado el {formatGuideDate(item.lastPaidOn)}</Text>
              </View>
            )}
            <Text className="mt-0.5 text-[11px] text-neutral-400">{item.explanation}</Text>
          </View>
          <View className="items-end">
            <Text className={`font-black ${item.isIncome ? 'text-green-600' : 'text-neutral-900'}`}>
              {item.isIncome ? '+' : ''}
              {formatCLP(item.amount)}
            </Text>
            <Text
              className={`text-[11px] font-bold ${overdue ? 'text-red-500' : item.status === 'due' ? 'text-yellow-700' : 'text-neutral-400'}`}
            >
              {item.statusLabel}
              {item.dueDate ? ` · ${formatGuideDate(item.dueDate)}` : ''}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center justify-end gap-2">
          {item.source === 'subscription' && (
            <>
              <Pressable
                onPress={() => {
                  setEditing(item);
                  setFormOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Editar ${item.name}`}
                hitSlop={6}
                className="rounded-lg p-2 active:bg-neutral-100"
              >
                <Pencil size={16} color={colors.neutral400} />
              </Pressable>
              <Pressable
                onPress={() => handleDelete(item)}
                disabled={deletingId === item.id}
                accessibilityRole="button"
                accessibilityLabel={`Eliminar ${item.name}`}
                hitSlop={6}
                className={`rounded-lg p-2 active:bg-red-50 ${deletingId === item.id ? 'opacity-50' : ''}`}
              >
                <Trash2 size={16} color={colors.neutral400} />
              </Pressable>
            </>
          )}
          <Pressable
            onPress={() => setPaying(item)}
            accessibilityRole="button"
            className={`rounded-xl px-3 py-2 ${overdue ? 'bg-red-500 active:bg-red-600' : 'bg-neutral-900 active:bg-neutral-800'}`}
          >
            <Text className="text-xs font-bold text-white">{paidActionLabel(item)}</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <Screen scroll={false}>
        <LoadingView message="Cargando tus compromisos..." />
      </Screen>
    );
  }

  return (
    <Screen
      contentClassName="p-4 gap-6 pb-28"
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        load();
      }}
    >
      <CommitmentFormModal
        open={formOpen}
        editing={editing}
        accounts={accounts}
        categories={categories}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => {
          setNotice(editing ? 'Compromiso actualizado.' : 'Compromiso agregado.');
          setFormOpen(false);
          setEditing(null);
          load();
        }}
      />

      <MarkPaidModal
        commitment={paying}
        accounts={accounts}
        onClose={() => setPaying(null)}
        onSaved={(message) => {
          setPaying(null);
          setNotice(message);
          load();
        }}
      />

      <AddChequeModal
        open={chequeOpen}
        initialDirection="Issued"
        accounts={accounts}
        onClose={() => setChequeOpen(false)}
        onSaved={() => {
          setChequeOpen(false);
          setNotice('Cheque agregado.');
          load();
        }}
      />

      <PageHeader
        title="Compromisos"
        subtitle="Lo que ya sabes que vas a pagar o recibir, en un solo lugar"
        actions={
          <View className="flex-row flex-wrap gap-2">
            <ActionButton
              variant="light"
              onPress={() => setChequeOpen(true)}
              icon={<FileText size={16} color={colors.neutral700} />}
              label="Cheque"
            />
            <ActionButton
              onPress={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              icon={<Plus size={16} color={colors.white} />}
              label="Nuevo compromiso"
            />
          </View>
        }
      />
      <NekoPageTip pathname="/compromisos" />

      {!!notice && (
        <View accessibilityLiveRegion="polite" className="flex-row items-start gap-3 rounded-2xl border border-green-100 bg-green-50 p-4">
          <CheckCircle2 size={20} color={colors.green600} />
          <Text className="flex-1 text-sm text-green-800">{notice}</Text>
          <Pressable onPress={() => setNotice(null)} accessibilityLabel="Cerrar aviso" hitSlop={8}>
            <X size={16} color={colors.green700} />
          </Pressable>
        </View>
      )}

      {!!error && (
        <View className="flex-row items-center gap-3 rounded-2xl border border-red-100 bg-red-50 p-4">
          <AlertTriangle size={20} color={colors.red600} />
          <Text className="flex-1 text-sm text-red-700">{error}</Text>
        </View>
      )}

      {overview && (
        <>
          {/* Resumen */}
          <View className="gap-3">
            <View className="flex-row gap-3">
              <SummaryTile
                dark
                label="Apartado antes de tu sueldo"
                value={overview.deductedThisPeriod}
                valueClass="text-yellow-400"
                hint="Ya está descontado de lo que te queda."
              />
              <SummaryTile
                label="En tus tarjetas"
                value={overview.chargedToCardsThisPeriod}
                valueClass="text-neutral-900"
                hint="Vienen dentro de sus estados de cuenta."
              />
            </View>
            <View className="flex-row gap-3">
              <SummaryTile
                label="Por recibir"
                value={overview.toReceiveThisPeriod}
                valueClass="text-green-600"
                hint="Cheques que te deben antes de tu sueldo."
              />
              <SummaryTile
                label="Suman al mes"
                value={overview.monthlyTotal}
                valueClass="text-neutral-900"
                hint="Lo que se repite: suscripciones, cuentas, arriendo y cuotas."
              />
            </View>
          </View>

          {overview.overdueCount > 0 && (
            <View className="flex-row items-start gap-2 rounded-2xl border border-red-100 bg-red-50 px-4 py-3">
              <AlertTriangle size={16} color={colors.red600} />
              <Text className="flex-1 text-sm text-red-700">
                Tienes {overview.overdueCount} compromiso{overview.overdueCount === 1 ? '' : 's'} atrasado
                {overview.overdueCount === 1 ? '' : 's'} o sin confirmar. Si ya los pagaste, toca "Ya lo pagué"; si se cobran
                en tarjeta, sube su estado de cuenta y se marcan solos.
              </Text>
            </View>
          )}

          {overview.items.length === 0 ? (
            <View className="items-center rounded-3xl border border-neutral-100 bg-white p-8">
              <CalendarClock size={40} color={colors.neutral300} />
              <Text className="mt-3 font-bold text-neutral-900">Aún no tienes compromisos</Text>
              <Text className="mt-1 text-center text-sm text-neutral-500">
                Agrega tu arriendo, las cuentas básicas o tus suscripciones. EcoNeko aparta esa plata de lo que te queda para que
                no te sorprenda. Las suscripciones también se detectan solas al subir tus estados de cuenta.
              </Text>
              <View className="mt-4">
                <ActionButton onPress={() => setFormOpen(true)} icon={<Plus size={16} color={colors.white} />} label="Agregar el primero" />
              </View>
            </View>
          ) : (
            GROUPS.map((group) =>
              grouped[group.key].length === 0 ? null : (
                <View key={group.key} className="rounded-3xl border border-neutral-100 bg-white p-5">
                  <View className="flex-row items-baseline justify-between gap-3">
                    <Text className="font-black text-neutral-900">{group.title}</Text>
                    <Text className="text-sm font-bold text-neutral-500">
                      {formatCLP(grouped[group.key].filter((i) => !i.isIncome).reduce((s, i) => s + i.amount, 0))}
                    </Text>
                  </View>
                  <Text className="text-xs text-neutral-500">{group.description(overview)}</Text>
                  {grouped[group.key].map(renderItem)}
                </View>
              ),
            )
          )}

          <Text className="text-xs text-neutral-400">
            Los créditos de consumo se agregan en{' '}
            <Text className="font-bold underline" onPress={() => router.push('/tarjetas')}>
              Cuentas
            </Text>{' '}
            y los cheques se gestionan en detalle en{' '}
            <Text className="font-bold underline" onPress={() => router.push('/cheques')}>
              Cheques
            </Text>
            .
          </Text>
        </>
      )}
    </Screen>
  );
}
