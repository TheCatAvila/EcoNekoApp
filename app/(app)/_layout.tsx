// Equivale a <ProtectedRoute />: solo usuarios con sesión.
// La barra de pestañas es el navbar común (igual que AppLayout en la web).
import { View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { CalendarClock, CreditCard, LayoutDashboard, Receipt, Sparkles, TrendingUp } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { Screen } from '../../src/components/ui/Screen';
import { LoadingView } from '../../src/components/ui/feedback';
import { colors } from '../../src/components/ui/theme';
import NekoFloatingAssistant from '../../src/components/neko/NekoFloatingAssistant';
import DraftsInbox from '../../src/components/ai/DraftsInbox';
import { NotificationRouter } from '../../src/lib/notifications';
import ConsentGate from '../../src/components/legal/ConsentGate';
import { PlanProvider } from '../../src/context/PlanContext';
import { CreditsProvider } from '../../src/context/CreditsContext';
import { NekoChatProvider } from '../../src/context/NekoChatContext';
import { NekoMascotProvider } from '../../src/context/NekoMascotContext';

export default function AppLayout() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <LoadingView />
      </Screen>
    );
  }

  if (!user) return <Redirect href="/login" />;

  // Neko flota abajo a la derecha sobre todas las pestañas (como en la web): cuenta lo pendiente, explica cada
  // sección y, al tocarlo, ofrece chat, nota de voz o llamada. Se esconde en NekoAI (taparía el envío).
  // Plan, créditos, el chat de NekoAI y Neko viven aquí: solo existen con sesión.
  return (
    <PlanProvider>
      <CreditsProvider>
        <NekoChatProvider>
          <NekoMascotProvider>
            <View className="flex-1">
              <Tabs
                // "Atrás" vuelve a la pantalla anterior (ej: Reportes → Mi cuenta), no siempre al Inicio
                backBehavior="history"
                screenOptions={{
                  headerShown: false,
                  tabBarActiveTintColor: colors.red500,
                  tabBarInactiveTintColor: colors.neutral400,
                  // 6 secciones: etiqueta más pequeña para que quepan en pantallas angostas
                  tabBarLabelStyle: { fontWeight: '700', fontSize: 10 },
                  // En el chat el teclado no debe empujar la barra de pestañas sobre el cuadro de texto
                  tabBarHideOnKeyboard: true,
                }}
              >
                <Tabs.Screen
                  name="dashboard"
                  options={{
                    title: 'Inicio',
                    tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} />,
                  }}
                />
                <Tabs.Screen
                  name="ingresos"
                  options={{
                    title: 'Ingresos',
                    tabBarIcon: ({ color, size }) => <TrendingUp color={color} size={size} />,
                  }}
                />
                <Tabs.Screen
                  name="egresos"
                  options={{
                    title: 'Egresos',
                    tabBarIcon: ({ color, size }) => <Receipt color={color} size={size} />,
                  }}
                />
                <Tabs.Screen
                  name="tarjetas"
                  options={{
                    title: 'Cuentas',
                    tabBarIcon: ({ color, size }) => <CreditCard color={color} size={size} />,
                  }}
                />
                {/* v2 (etapa 3): Compromisos reúne suscripciones, cuentas, arriendo, cuotas y cheques */}
                <Tabs.Screen
                  name="compromisos"
                  options={{
                    title: 'Compromisos',
                    tabBarIcon: ({ color, size }) => <CalendarClock color={color} size={size} />,
                  }}
                />
                <Tabs.Screen
                  name="asistente"
                  options={{
                    title: 'NekoAI',
                    tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size} />,
                  }}
                />
                {/* Fuera de la barra: se llega desde Inicio (plan y Mi cuenta) */}
                <Tabs.Screen name="planes" options={{ href: null, title: 'Planes' }} />
                <Tabs.Screen name="uso" options={{ href: null, title: 'Uso de NekoAI' }} />
                <Tabs.Screen name="reportes" options={{ href: null, title: 'Reportes' }} />
                <Tabs.Screen name="cuenta" options={{ href: null, title: 'Mi cuenta' }} />
                {/* Fuera de la barra: Cheques (desde Compromisos); revisión y cierre del periodo (Mi cuenta → Rutina y la campanita) */}
                <Tabs.Screen name="cheques" options={{ href: null, title: 'Cheques' }} />
                <Tabs.Screen name="cierre" options={{ href: null, title: 'Cierre del periodo' }} />
                <Tabs.Screen name="revision" options={{ href: null, title: 'Revisión' }} />
              </Tabs>
              <NekoFloatingAssistant />
              <DraftsInbox />
              {/* Tocar la notificación de una nota de voz del widget: bandeja, chat o grabar de nuevo */}
              <NotificationRouter />
              {/* Aceptación de la política vigente (cuentas antiguas o política actualizada) */}
              <ConsentGate />
            </View>
          </NekoMascotProvider>
        </NekoChatProvider>
      </CreditsProvider>
    </PlanProvider>
  );
}
