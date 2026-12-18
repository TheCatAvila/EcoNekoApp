import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as QuickActions from 'expo-quick-actions';
import { useQuickActionRouting, type RouterAction } from 'expo-quick-actions/router';
import { AuthProvider } from '../src/context/AuthContext';
import { PlanCatalogProvider } from '../src/context/PlanCatalogContext';

export default function RootLayout() {
  // Atajo al mantener presionado el ícono de la app: "Llamar a NekoAI" abre /llamar
  useQuickActionRouting();
  useEffect(() => {
    QuickActions.setItems<RouterAction>([
      {
        id: 'llamar-neko',
        title: 'Llamar a NekoAI',
        subtitle: 'Anota un gasto por voz',
        icon: 'neko_call',
        params: { href: '/llamar' },
      },
    ]).catch(() => undefined);
  }, []);

  return (
    <SafeAreaProvider>
      {/* Precios y límites de los planes: públicos, se cargan aunque no haya sesión */}
      <PlanCatalogProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false }}>
            {/* La llamada se abre encima de cualquier pantalla, a pantalla completa */}
            <Stack.Screen name="llamar" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
          </Stack>
        </AuthProvider>
      </PlanCatalogProvider>
    </SafeAreaProvider>
  );
}
