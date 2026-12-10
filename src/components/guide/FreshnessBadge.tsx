import { Pressable, Text, View } from 'react-native';
import type { AccountFreshness, FreshnessStatus } from '../../services/guideService';

const DOT: Record<FreshnessStatus, string> = {
  fresh: 'bg-green-500',
  aging: 'bg-yellow-400',
  stale: 'bg-red-500',
};

const TITLE: Record<FreshnessStatus, string> = {
  fresh: 'Al día',
  aging: 'Podría haber cambiado',
  stale: 'Desactualizada',
};

interface Props {
  freshness?: AccountFreshness | null;
  /** Tarjetas oscuras (crédito) o claras. */
  dark?: boolean;
}

/** 🟢🟡🔴 + "Actualizada hace 3 días". */
export function FreshnessBadge({ freshness, dark = false }: Props) {
  if (!freshness) return null;

  return (
    <View
      className="flex-row items-center gap-1.5"
      accessible
      accessibilityLabel={`${TITLE[freshness.status]}: ${freshness.label}`}
    >
      <View className={`h-2 w-2 rounded-full ${DOT[freshness.status]}`} />
      <Text className={`text-[11px] font-medium ${dark ? 'text-neutral-400' : 'text-neutral-500'}`}>
        {freshness.label}
      </Text>
    </View>
  );
}

/** Aviso dentro de la tarjeta de la cuenta cuando le falta información. */
export function FreshnessNotice({
  freshness,
  dark = false,
  onAction,
  actionLabel,
}: Props & { onAction?: () => void; actionLabel?: string }) {
  if (!freshness?.message || freshness.status === 'fresh') return null;

  const isStale = freshness.status === 'stale';
  const tone = dark
    ? isStale
      ? { box: 'bg-red-500/10 border-red-500/30', text: 'text-red-200' }
      : { box: 'bg-yellow-400/10 border-yellow-400/30', text: 'text-yellow-100' }
    : isStale
      ? { box: 'bg-red-50 border-red-100', text: 'text-red-700' }
      : { box: 'bg-yellow-50 border-yellow-100', text: 'text-yellow-800' };

  return (
    <View className={`flex-row items-start justify-between gap-3 rounded-xl border px-3 py-2 ${tone.box}`}>
      <Text className={`flex-1 text-xs ${tone.text}`}>{freshness.message}</Text>
      {onAction && (
        <Pressable onPress={onAction} hitSlop={6} accessibilityRole="button">
          <Text className={`text-xs font-bold underline ${tone.text}`}>{actionLabel ?? 'Actualizar'}</Text>
        </Pressable>
      )}
    </View>
  );
}
