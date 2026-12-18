import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Gradient } from '../../ui/Gradient';

/** Colores de los gráficos (validados para daltonismo: verde claro vs rojo oscuro). */
export const CHART_COLORS = {
  income: '#22c55e', // green-500
  expense: '#b91c1c', // red-700
  muted: '#d4d4d4', // neutral-300
  grid: '#f0f0f0',
  axis: '#a3a3a3', // neutral-400
  hover: '#f5f5f5', // neutral-100
  label: '#737373', // neutral-500
  labelStrong: '#171717', // neutral-900
} as const;

/**
 * Ancho real del contenedor para dibujar el SVG sin deformar textos
 * (en la web era un ResizeObserver; en RN, onLayout).
 */
export function useLayoutWidth() {
  const [width, setWidth] = useState(0);
  const onLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const next = Math.round(e.nativeEvent.layout.width);
    setWidth((prev) => (prev === next ? prev : next));
  };
  return { width, onLayout };
}

export function ChartCard({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    // Fondo crema arriba que se aclara (from-neko-cream/60 via-white en la web)
    <Gradient
      colors={['rgba(255,244,222,0.6)', '#ffffff', '#ffffff']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={{ borderRadius: 24, borderWidth: 1, borderColor: 'rgba(240,221,184,0.7)', padding: 20 }}
    >
      <View className="mb-4 gap-2">
        <View>
          <Text className="text-sm font-bold text-neutral-700">{title}</Text>
          {!!subtitle && <Text className="mt-0.5 text-xs text-neutral-500">{subtitle}</Text>}
        </View>
        {actions}
      </View>
      {children}
    </Gradient>
  );
}

/** Detalle del elemento tocado (en la web era un tooltip flotante al pasar el mouse). */
export function ChartDetail({ children }: { children: ReactNode }) {
  return (
    <View accessibilityLiveRegion="polite" className="mt-3 gap-1 rounded-xl bg-neutral-900 px-3 py-2.5">
      {children}
    </View>
  );
}

export function DetailRow({ color, label, value, strong }: { color?: string; label: string; value: string; strong?: boolean }) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-row items-center gap-1.5">
        {!!color && <View className="h-2 w-2 rounded-sm" style={{ backgroundColor: color }} />}
        <Text className="text-xs text-neutral-300">{label}</Text>
      </View>
      <Text className={`text-xs text-white ${strong ? 'font-black' : 'font-bold'}`}>{value}</Text>
    </View>
  );
}

export function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color }} />
      <Text className="text-xs text-neutral-500">{label}</Text>
    </View>
  );
}

export function ChartEmpty({ children }: { children: ReactNode }) {
  return (
    <View className="h-40 items-center justify-center px-6">
      <Text className="text-center text-sm text-neutral-400">{children}</Text>
    </View>
  );
}

export const TAP_HINT = 'Toca una barra para ver el detalle.';
