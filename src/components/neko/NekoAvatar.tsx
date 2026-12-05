import { View } from 'react-native';
import { Cat } from 'lucide-react-native';
import { Gradient } from '../ui/Gradient';
import { brandGradient, colors } from '../ui/theme';

/** Gato de NekoAI con el anillo tricolor de la marca. */
export default function NekoAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const box = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-14 w-14' : 'h-8 w-8';
  const icon = size === 'sm' ? 14 : size === 'lg' ? 28 : 16;
  return (
    <Gradient
      colors={brandGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      className={`${box} ${size === 'lg' ? 'rounded-2xl' : 'rounded-full'} p-0.5`}
    >
      <View className={`flex-1 items-center justify-center bg-neutral-900 ${size === 'lg' ? 'rounded-[14px]' : 'rounded-full'}`}>
        <Cat size={icon} color={colors.amber400} strokeWidth={size === 'lg' ? 1.75 : 2} />
      </View>
    </Gradient>
  );
}
