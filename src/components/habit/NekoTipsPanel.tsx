import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { AlertTriangle, CalendarCheck, Flag, Info, PartyPopper, X, type LucideIcon } from 'lucide-react-native';
import { formatGuideDate } from '../../services/guideService';
import { dismissTip, type HabitHome, type NekoTip, type TipSeverity } from '../../services/habitService';
import { colors } from '../ui/theme';

interface Props {
  habit: HabitHome;
  onChanged: () => void;
}

const SEVERITY: Record<TipSeverity, { Icon: LucideIcon; box: string; icon: string; iconColor: string }> = {
  danger: { Icon: AlertTriangle, box: 'bg-red-50 border-red-100', icon: 'bg-red-100', iconColor: colors.red600 },
  warning: { Icon: AlertTriangle, box: 'bg-amber-50 border-amber-100', icon: 'bg-amber-100', iconColor: colors.amber700 },
  celebrate: { Icon: PartyPopper, box: 'bg-green-50 border-green-100', icon: 'bg-green-100', iconColor: colors.green700 },
  info: { Icon: Info, box: 'bg-white border-neutral-100', icon: 'bg-sky-100', iconColor: colors.sky700 },
};

const VISIBLE = 3;

/**
 * v2 (etapa 5): consejos de Neko en el inicio (cierre pendiente, revisión semanal, cupo, mínimo, cuotas, cuentas
 * desactualizadas…). Al pie: cuándo toca la próxima revisión y el próximo cierre.
 */
export default function NekoTipsPanel({ habit, onChanged }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [hidden, setHidden] = useState<string[]>([]);

  const tips = habit.tips.filter((t) => !hidden.includes(t.key));
  const visible = showAll ? tips : tips.slice(0, VISIBLE);

  const hide = async (tip: NekoTip) => {
    setHidden((h) => [...h, tip.key]);
    try {
      await dismissTip(tip.key);
      onChanged();
    } catch {
      setHidden((h) => h.filter((k) => k !== tip.key));
    }
  };

  const review = habit.weeklyReview;
  const close = habit.periodClose;

  return (
    <View className="gap-3" accessibilityLabel="Consejos de Neko">
      {visible.map((tip) => {
        const style = SEVERITY[tip.severity] ?? SEVERITY.info;
        return (
          <View key={tip.key} className={`flex-row items-start gap-3 rounded-2xl border p-4 ${style.box}`}>
            <View className={`h-9 w-9 items-center justify-center rounded-xl ${style.icon}`}>
              <style.Icon size={16} color={style.iconColor} />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-sm font-bold text-neutral-900">{tip.title}</Text>
              <Text className="mt-0.5 text-xs leading-relaxed text-neutral-600">{tip.message}</Text>
              {!!tip.actionRoute && !!tip.actionLabel && (
                <Pressable onPress={() => router.push(tip.actionRoute as Href)} className="mt-2 self-start" hitSlop={6}>
                  <Text className="text-xs font-bold text-red-600">{tip.actionLabel}</Text>
                </Pressable>
              )}
            </View>
            <Pressable
              onPress={() => hide(tip)}
              accessibilityRole="button"
              accessibilityLabel={`Ocultar: ${tip.title}`}
              hitSlop={8}
              className="rounded-lg p-1.5 active:bg-white/60"
            >
              <X size={16} color={colors.neutral400} />
            </Pressable>
          </View>
        );
      })}

      {tips.length > VISIBLE && (
        <Pressable onPress={() => setShowAll((v) => !v)} className="self-start" hitSlop={6}>
          <Text className="text-xs font-bold text-neutral-500">
            {showAll ? 'Ver menos' : `Ver ${tips.length - VISIBLE} consejos más`}
          </Text>
        </Pressable>
      )}

      <View className="flex-row flex-wrap gap-2">
        <Pressable
          onPress={() => router.push('/revision')}
          accessibilityRole="button"
          className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
            review.isDue ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-200 bg-white'
          }`}
        >
          <CalendarCheck size={14} color={review.isDue ? colors.white : colors.neutral600} />
          <Text className={`text-xs font-semibold ${review.isDue ? 'text-white' : 'text-neutral-600'}`}>
            {review.isDue ? 'Toca tu revisión semanal' : `Próxima revisión: ${formatGuideDate(review.nextReviewOn)}`}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/cierre')}
          accessibilityRole="button"
          className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
            close.isPending ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-200 bg-white'
          }`}
        >
          <Flag size={14} color={close.isPending ? colors.white : colors.neutral600} />
          <Text className={`text-xs font-semibold ${close.isPending ? 'text-white' : 'text-neutral-600'}`}>
            {close.isPending
              ? `Cierra tu periodo (${close.doneCount}/${close.totalCount})`
              : `Próximo cierre: ${formatGuideDate(close.nextCloseOn)}`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
