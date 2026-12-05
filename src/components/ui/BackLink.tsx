import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { colors } from './theme';

/** "Volver" de las pantallas que no están en la barra de pestañas (Planes, Reportes, Mi cuenta). */
export function BackLink({ label = 'Volver' }: { label?: string }) {
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/dashboard'))}
      accessibilityRole="button"
      hitSlop={8}
      className="-mb-3 flex-row items-center gap-1 self-start rounded-lg py-1 pr-2 active:bg-neutral-100"
    >
      <ChevronLeft size={18} color={colors.neutral500} />
      <Text className="text-sm font-bold text-neutral-500">{label}</Text>
    </Pressable>
  );
}
