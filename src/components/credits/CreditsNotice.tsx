import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { ArrowUpRight, Moon, Sparkles, X } from 'lucide-react-native';
import { useCredits } from '../../context/CreditsContext';
import { freeLowText, lowCreditsText } from '../../lib/credits/creditState';
import { colors } from '../ui/theme';

const DISMISS_KEY = 'econeko_credits_notice_dismissed';

/**
 * Aviso de créditos sobre el cuadro de texto del chat (igual que la web):
 * - warning: "Te quedan pocos créditos hoy…". Se puede cerrar; vuelve con el próximo cambio de nivel o al día siguiente.
 * - blocked: no alcanza para un mensaje. Explica qué pasó, cuándo se recargan y, si hay plan siguiente, cómo tener más.
 * Nunca muestra cuántos mensajes quedan.
 */
export default function CreditsNotice() {
  const { balance, level, resetTime, upgradeText, free, blockedTextFor } = useCredits();
  // Clave por nivel y por día: cerrar el aviso no lo esconde para siempre
  const dismissId = balance ? `${level}|${balance.resetsAt}` : '';
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(DISMISS_KEY)
      .then(setDismissed)
      .catch(() => undefined);
  }, []);

  if (!balance || (level !== 'warning' && level !== 'blocked')) return null;
  if (level === 'warning' && dismissed === dismissId) return null;

  const upgrade = !!balance.nextPlan && !!upgradeText && (
    <Pressable
      onPress={() => router.push('/planes')}
      accessibilityRole="button"
      className="flex-row items-center gap-1 self-start rounded-full bg-yellow-400 px-3 py-1.5 active:bg-yellow-300"
    >
      <Text className="text-xs font-bold text-neutral-900">Ver planes</Text>
      <ArrowUpRight size={14} color={colors.neutral900} />
    </Pressable>
  );

  if (level === 'blocked') {
    return (
      <View accessibilityRole="alert" className="rounded-2xl border border-neutral-200 bg-neutral-50 px-3.5 py-3">
        <View className="flex-row items-start gap-2.5">
          <View className="h-8 w-8 items-center justify-center rounded-xl bg-white shadow-sm">
            <Moon size={16} color={colors.neutral600} />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-bold text-neutral-800">{blockedTextFor('ChatMessage')}</Text>
            <Text className="mt-0.5 text-xs text-neutral-500">
              {upgradeText ? `${upgradeText}.` : 'Mientras tanto, todo lo demás de EcoNeko sigue funcionando.'}
            </Text>
          </View>
        </View>
        {upgrade && <View className="mt-2.5 items-end">{upgrade}</View>}
      </View>
    );
  }

  return (
    <View accessibilityRole="alert" className="flex-row items-start gap-2.5 rounded-2xl border border-yellow-200 bg-yellow-50 px-3.5 py-2.5">
      <View className="mt-0.5">
        <Sparkles size={16} color={colors.yellow600} />
      </View>
      <View className="flex-1 gap-1.5">
        <Text className="text-xs font-semibold text-neutral-800">{free ? freeLowText(free) : lowCreditsText(resetTime)}</Text>
        {!!upgradeText && <Text className="text-xs text-neutral-600">{upgradeText}.</Text>}
        {upgrade}
      </View>
      <Pressable
        onPress={() => {
          AsyncStorage.setItem(DISMISS_KEY, dismissId).catch(() => undefined);
          setDismissed(dismissId);
        }}
        hitSlop={8}
        accessibilityLabel="Cerrar aviso"
        className="rounded-md p-1 active:bg-yellow-100"
      >
        <X size={14} color={colors.neutral400} />
      </Pressable>
    </View>
  );
}
