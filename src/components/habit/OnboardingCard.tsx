import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { CheckCircle2, ChevronRight, Circle, Sparkles } from 'lucide-react-native';
import { dismissOnboarding, skipOnboardingStep, type Onboarding } from '../../services/habitService';
import { colors } from '../ui/theme';

interface Props {
  onboarding: Onboarding;
  onChanged: () => void;
}

/**
 * v2 (etapa 5): primeros pasos guiados (solo usuarios nuevos). Cada paso explica para qué sirve y se puede saltar;
 * también se puede saltar la guía completa.
 */
export default function OnboardingCard({ onboarding, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const nextStep = onboarding.steps.find((s) => !s.done && !s.skipped);
  const pct = Math.round((onboarding.doneCount * 100) / Math.max(1, onboarding.totalCount));

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await action();
      onChanged();
    } catch {
      // Si falla, la guía sigue igual: no bloquea nada
    } finally {
      setBusy(null);
    }
  };

  return (
    <View className="rounded-3xl border border-red-100 bg-red-50 p-5" accessibilityLabel="Primeros pasos">
      <View className="mb-4 flex-row items-start justify-between gap-3">
        <View className="flex-1 flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white shadow-sm">
            <Sparkles size={20} color={colors.red500} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-bold text-neutral-900">Primeros pasos con EcoNeko</Text>
            <Text className="mt-0.5 text-xs text-neutral-600">
              Te guío para que EcoNeko quede igual que tu banco. Son pocos minutos y puedes saltar lo que quieras.
            </Text>
          </View>
        </View>
        <Pressable onPress={() => run('dismiss', dismissOnboarding)} disabled={busy !== null} hitSlop={6}>
          <Text className={`text-xs font-bold text-neutral-500 ${busy !== null ? 'opacity-50' : ''}`}>Saltar guía</Text>
        </Pressable>
      </View>

      <View className="mb-1 h-2 overflow-hidden rounded-full bg-white">
        <View className="h-full rounded-full bg-red-500" style={{ width: `${pct}%` }} />
      </View>
      <Text className="mb-4 text-[11px] text-neutral-500">
        {onboarding.doneCount} de {onboarding.totalCount} pasos
      </Text>

      <View className="gap-2">
        {onboarding.steps.map((step) => {
          const isNext = step === nextStep;
          const finished = step.done || step.skipped;
          return (
            <View key={step.key} className={`rounded-2xl p-4 ${isNext ? 'bg-white shadow-sm' : 'bg-white/50'}`}>
              <View className="flex-row items-start gap-3">
                {step.done ? (
                  <CheckCircle2 size={20} color={colors.green600} />
                ) : (
                  <Circle size={20} color={step.skipped ? colors.neutral300 : colors.red400} />
                )}
                <View className="min-w-0 flex-1">
                  <Text className={`text-sm font-bold ${finished ? 'text-neutral-400' : 'text-neutral-900'}`}>
                    {step.title}
                    {step.optional && !finished && <Text className="text-[10px] font-semibold text-neutral-400">  Opcional</Text>}
                    {step.skipped && <Text className="text-[10px] font-semibold text-neutral-400">  Saltado</Text>}
                  </Text>
                  {isNext && (
                    <>
                      <Text className="mt-1 text-xs leading-relaxed text-neutral-600">{step.description}</Text>
                      <View className="mt-3 flex-row flex-wrap items-center gap-3">
                        <Pressable
                          onPress={() => router.push(step.actionRoute as Href)}
                          accessibilityRole="button"
                          className="flex-row items-center gap-1 rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800"
                        >
                          <Text className="text-xs font-bold text-white">{step.actionLabel}</Text>
                          <ChevronRight size={14} color={colors.white} />
                        </Pressable>
                        <Pressable
                          onPress={() => run(step.key, () => skipOnboardingStep(step.key))}
                          disabled={busy !== null}
                          className="flex-row items-center gap-1"
                          hitSlop={6}
                        >
                          {busy === step.key && <ActivityIndicator size="small" color={colors.neutral500} />}
                          <Text className="text-xs font-bold text-neutral-500">Ahora no</Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}
