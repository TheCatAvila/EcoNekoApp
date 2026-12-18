import type { ComponentRef, ReactNode, RefObject } from 'react';
import { KeyboardAvoidingView, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gradient } from './Gradient';
import { backgroundGradient } from './theme';

interface ScreenProps {
  children: ReactNode;
  /** false para pantallas que manejan su propio scroll (ej: chat). */
  scroll?: boolean;
  contentClassName?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  /** Para mover el scroll desde la pantalla (ej: bajar a una sección al abrirla con un parámetro). */
  scrollRef?: RefObject<ScreenScrollRef | null>;
}

/** Lo que se puede hacer con el scroll de la pantalla (scrollTo, scrollToEnd…). */
export type ScreenScrollRef = ComponentRef<typeof ScrollView>;

/** Contenedor base: fondo con gradiente, safe area, teclado y scroll. */
export function Screen({
  children,
  scroll = true,
  contentClassName = 'p-4 gap-6',
  refreshing,
  onRefresh,
  edges = ['top', 'left', 'right'],
  scrollRef,
}: ScreenProps) {
  return (
    <Gradient colors={backgroundGradient} className="flex-1">
      <SafeAreaView edges={edges} className="flex-1">
        {/*
          'padding' también en Android: con edge-to-edge (obligatorio desde Expo SDK 54) Android ya no achica la
          ventana al abrir el teclado, así que el teclado tapaba el campo (contraseña, chat de NekoAI). Si en algún
          teléfono la ventana sí se achica, el cálculo da 0 y no se suma espacio de más.
        */}
        <KeyboardAvoidingView className="flex-1" behavior="padding">
          {scroll ? (
            <ScrollView
              ref={scrollRef}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName={contentClassName}
              refreshControl={
                onRefresh ? (
                  <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} />
                ) : undefined
              }
            >
              {children}
            </ScrollView>
          ) : (
            <View className="flex-1">{children}</View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Gradient>
  );
}
