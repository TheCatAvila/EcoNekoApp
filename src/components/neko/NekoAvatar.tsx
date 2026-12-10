import { Gradient } from '../ui/Gradient';
import { brandGradient } from '../ui/theme';
import { NekoFace } from '../brand/Brand';

const SIZES = { sm: 28, md: 32, lg: 56 } as const;

/** Cara de Neko con el anillo tricolor de la marca. */
export default function NekoAvatar({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const box = SIZES[size];
  const ring = size === 'lg' ? 3 : 2;
  return (
    <Gradient
      colors={brandGradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: box, height: box, borderRadius: box / 2, padding: ring }}
    >
      <NekoFace size={box - ring * 2} />
    </Gradient>
  );
}
