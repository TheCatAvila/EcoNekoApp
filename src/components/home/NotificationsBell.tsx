import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import {
  AlertTriangle,
  Bell,
  CalendarCheck,
  ChevronRight,
  FileUp,
  Flag,
  Inbox,
  Info,
  PartyPopper,
  RefreshCw,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { colors } from '../ui/theme';
import { NekoFace, NekoIllustration } from '../brand/Brand';
import { openDraftsInbox, usePendingDraftsCount } from '../ai/DraftsInbox';
import { usePageTip } from '../neko/NekoPageTip';
import { useNekoChat } from '../../context/NekoChatContext';
import { dismissTip, type HabitHome, type NekoTip, type TipSeverity } from '../../services/habitService';
import { formatGuideDate, type GuideAccountStatus } from '../../services/guideService';

/*
 * Campanita de avisos del inicio: junta lo que antes iba en fila sobre los números (borradores por confirmar,
 * consejos de Neko, revisión, cierre del periodo y el tip de subir la cartola). El contador cuenta lo
 * que pide hacer algo; el tip de subir documentos se ve adentro pero no suma.
 * La revisión solo avisa los primeros días de cada ciclo (según la periodicidad elegida); el resto del tiempo, la
 * revisión, el cierre y los reportes se encuentran en Mi cuenta → Rutina.
 */

const SEVERITY: Record<TipSeverity, { Icon: LucideIcon; box: string; icon: string; iconColor: string }> = {
  danger: { Icon: AlertTriangle, box: 'bg-red-50 border-red-100', icon: 'bg-red-100', iconColor: colors.red600 },
  warning: { Icon: AlertTriangle, box: 'bg-amber-50 border-amber-100', icon: 'bg-amber-100', iconColor: colors.amber700 },
  celebrate: { Icon: PartyPopper, box: 'bg-green-50 border-green-100', icon: 'bg-green-100', iconColor: colors.green700 },
  info: { Icon: Info, box: 'bg-white border-neutral-100', icon: 'bg-sky-100', iconColor: colors.sky700 },
};

interface Props {
  habit: HabitHome | null;
  /** Vuelve a pedir los consejos (después de ocultar uno). */
  onHabitChanged: () => void;
  /**
   * Cuentas de la guía de gasto (GET /Dashboard/guide). Las que no están al día salen como aviso "Revisa tus
   * cuentas" (antes era una tarjeta del inicio). Solo las viejas (stale) suman al contador.
   */
  accounts?: GuideAccountStatus[];
  oldestDataDate?: string | null;
}

/** Fila de aviso: ícono, título, texto, acción y (si se puede) cerrar. */
function Notice({
  icon,
  iconBox,
  box,
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
}: {
  icon: ReactNode;
  iconBox: string;
  box: string;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}) {
  return (
    <View className={`flex-row items-start gap-3 rounded-2xl border p-3.5 ${box}`}>
      <View className={`h-9 w-9 items-center justify-center rounded-xl ${iconBox}`}>{icon}</View>
      <View className="min-w-0 flex-1">
        <Text className="text-sm font-bold text-neutral-900">{title}</Text>
        {!!message && <Text className="mt-0.5 text-xs leading-relaxed text-neutral-600">{message}</Text>}
        {!!actionLabel && !!onAction && (
          <Pressable onPress={onAction} className="mt-2 flex-row items-center gap-0.5 self-start" hitSlop={6}>
            <Text className="text-xs font-bold text-red-600">{actionLabel}</Text>
            <ChevronRight size={14} color={colors.red600} />
          </Pressable>
        )}
      </View>
      {onDismiss && (
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={`Ocultar: ${title}`}
          hitSlop={8}
          className="rounded-lg p-1.5 active:bg-white/60"
        >
          <X size={16} color={colors.neutral400} />
        </Pressable>
      )}
    </View>
  );
}

export default function NotificationsBell({ habit, onHabitChanged, accounts = [], oldestDataDate }: Props) {
  const [open, setOpen] = useState(false);
  const [hiddenTips, setHiddenTips] = useState<string[]>([]);
  const { count: drafts } = usePendingDraftsCount();
  const { openUpload } = useNekoChat();
  const uploadTip = usePageTip('/dashboard');

  const tips = (habit?.tips ?? []).filter((t) => !hiddenTips.includes(t.key));
  const review = habit?.weeklyReview;
  const close = habit?.periodClose;
  // Si Neko ya trae un consejo que lleva a la revisión o al cierre, no se repite el aviso
  const reviewDue = !!(review?.notify ?? review?.isDue) && !tips.some((t) => t.actionRoute === '/revision');
  const closePending = !!close?.isPending && !tips.some((t) => t.actionRoute === '/cierre');
  const attentionAccounts = accounts.filter((a) => a.freshness.status !== 'fresh');
  const hasStale = attentionAccounts.some((a) => a.freshness.status === 'stale');
  const badge = (drafts > 0 ? 1 : 0) + tips.length + (reviewDue ? 1 : 0) + (closePending ? 1 : 0) + (hasStale ? 1 : 0);
  const empty = badge === 0 && !uploadTip.banner && attentionAccounts.length === 0;

  // Cierra la campanita antes de navegar o abrir otra ventana (dos Modal a la vez se pisan)
  const go = (action: () => void) => {
    setOpen(false);
    setTimeout(action, 250);
  };

  const hideTip = async (tip: NekoTip) => {
    setHiddenTips((h) => [...h, tip.key]);
    try {
      await dismissTip(tip.key);
      onHabitChanged();
    } catch {
      setHiddenTips((h) => h.filter((k) => k !== tip.key));
    }
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={badge > 0 ? `Avisos: ${badge} pendientes` : 'Avisos'}
        hitSlop={4}
        className={`rounded-xl p-2 ${badge > 0 ? 'bg-amber-100 active:bg-amber-200' : 'active:bg-neutral-100'}`}
      >
        <Bell size={20} color={badge > 0 ? colors.amber800 : colors.neutral500} />
        {badge > 0 && (
          <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full border-2 border-amber-50 bg-red-500 px-1">
            <Text className="text-[10px] font-black text-white">{badge > 9 ? '9+' : badge}</Text>
          </View>
        )}
      </Pressable>

      <ModalSheet open={open} onClose={() => setOpen(false)}>
        <View className="mb-4 flex-row items-center gap-3 pr-8">
          <NekoFace size={40} style={{ borderWidth: 1, borderColor: '#fde68a' }} />
          <View className="flex-1">
            <Text className="text-xl font-bold text-neutral-900">Avisos</Text>
            <Text className="text-xs text-neutral-500">
              {badge === 0 ? 'Nada pendiente por ahora' : badge === 1 ? '1 cosa por revisar' : `${badge} cosas por revisar`}
            </Text>
          </View>
        </View>

        <View className="gap-3">
          {drafts > 0 && (
            <Notice
              icon={<Inbox size={16} color={colors.amber700} />}
              iconBox="bg-amber-100"
              box="bg-amber-50 border-amber-200"
              title={drafts === 1 ? '1 borrador por confirmar' : `${drafts} borradores por confirmar`}
              message="NekoAI los dejó listos: revísalos y confírmalos para que cuenten en tus números."
              actionLabel="Revisar borradores"
              onAction={() => go(openDraftsInbox)}
            />
          )}

          {attentionAccounts.length > 0 && (
            <Notice
              icon={<RefreshCw size={16} color={hasStale ? colors.red600 : colors.amber700} />}
              iconBox={hasStale ? 'bg-red-100' : 'bg-amber-100'}
              box={hasStale ? 'bg-red-50 border-red-100' : 'bg-amber-50/60 border-amber-100'}
              title={
                attentionAccounts.length === 1 ? `Revisa ${attentionAccounts[0].name}` : `Revisa ${attentionAccounts.length} cuentas`
              }
              message={[
                hasStale && oldestDataDate
                  ? `Tus números usan saldos del ${formatGuideDate(oldestDataDate)}. Actualízalos para que "Te quedan" sea real.`
                  : 'Pronto sus saldos van a quedar viejos. Un toque en "Actualizar saldo" y quedan al día.',
                ...attentionAccounts.map((a) => `• ${a.name}: ${a.freshness.message ?? a.freshness.label.toLowerCase()}`),
              ].join('\n')}
              actionLabel="Ir a cuentas"
              onAction={() => go(() => router.push('/tarjetas'))}
            />
          )}

          {closePending && close && (
            <Notice
              icon={<Flag size={16} color={colors.white} />}
              iconBox="bg-neutral-900"
              box="bg-white border-neutral-200"
              title={`Cierra tu periodo (${close.doneCount}/${close.totalCount})`}
              message="Un repaso corto para partir el periodo nuevo con los saldos al día."
              actionLabel="Cerrar periodo"
              onAction={() => go(() => router.push('/cierre'))}
            />
          )}

          {reviewDue && (
            <Notice
              icon={<CalendarCheck size={16} color={colors.white} />}
              iconBox="bg-neutral-900"
              box="bg-white border-neutral-200"
              title="Toca tu revisión"
              message="Un minuto para dejar tus cuentas igual que tu banco y ver lo que viene."
              actionLabel="Revisar ahora"
              onAction={() => go(() => router.push('/revision'))}
            />
          )}

          {tips.map((tip) => {
            const style = SEVERITY[tip.severity] ?? SEVERITY.info;
            return (
              <Notice
                key={tip.key}
                icon={<style.Icon size={16} color={style.iconColor} />}
                iconBox={style.icon}
                box={style.box}
                title={tip.title}
                message={tip.message}
                actionLabel={tip.actionRoute && tip.actionLabel ? tip.actionLabel : undefined}
                onAction={tip.actionRoute ? () => go(() => router.push(tip.actionRoute as Href)) : undefined}
                onDismiss={() => hideTip(tip)}
              />
            );
          })}

          {!!uploadTip.banner && (
            <Notice
              icon={<FileUp size={16} color={colors.white} />}
              iconBox="bg-neutral-900"
              box="bg-amber-50/60 border-amber-100"
              title="Deja que NekoAI anote por ti"
              message={uploadTip.banner}
              actionLabel="Subir documento"
              onAction={() => go(openUpload)}
              onDismiss={uploadTip.dismiss}
            />
          )}

          {empty && (
            <View className="items-center py-4">
              <NekoIllustration name="ok" height={120} />
              <Text className="mt-3 text-sm font-bold text-neutral-700">Estás al día</Text>
              <Text className="mt-0.5 text-center text-xs text-neutral-500">Cuando haya algo por revisar, aparece aquí.</Text>
            </View>
          )}
        </View>

      </ModalSheet>
    </>
  );
}
