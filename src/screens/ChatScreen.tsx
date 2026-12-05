import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { PanelLeftOpen, ShieldCheck, SquarePen, X } from 'lucide-react-native';
import { request } from '../lib/apiClient';
import { formatCLP } from '../lib/currency';
import { onAppEvent } from '../lib/events';
import { useNekoChat } from '../context/NekoChatContext';
import { DRAFTS_CHANGED_EVENT } from '../services/aiDraftsService';
import type { DashboardHomeData } from '../types/finance';
import NekoConversation from '../components/neko/NekoConversation';
import NekoComposer from '../components/neko/NekoComposer';
import NekoWelcome from '../components/neko/NekoWelcome';
import NekoConversationList from '../components/neko/NekoConversationList';
import NekoAvatar from '../components/neko/NekoAvatar';
import CreditsBar from '../components/credits/CreditsBar';
import { Screen } from '../components/ui/Screen';
import { colors } from '../components/ui/theme';

/** Resumen chico del mes (mismas cifras del inicio), al pie del historial. */
function MonthSummary({ onOpenDashboard }: { onOpenDashboard: () => void }) {
  const [data, setData] = useState<DashboardHomeData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    request<DashboardHomeData>(`/Dashboard/home?month=${month}&year=${today.getFullYear()}`, { auth: true })
      .then(setData)
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  // Al confirmar un borrador las cifras cambian
  useEffect(() => {
    load();
    return onAppEvent(DRAFTS_CHANGED_EVENT, load);
  }, [load]);

  const monthName = new Date().toLocaleDateString('es-CL', { month: 'long' });
  const cell = (label: string, value: string, className: string) => (
    <View className="w-1/2 py-1">
      <Text className="text-[10px] text-neutral-400">{label}</Text>
      <Text className={`text-sm font-bold ${className}`}>{value}</Text>
    </View>
  );

  return (
    <View className="gap-2 rounded-2xl border border-neutral-200/80 bg-white p-3.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Tu {monthName}</Text>
        <Pressable onPress={onOpenDashboard} hitSlop={6}>
          <Text className="text-[11px] font-semibold text-neutral-500">Ver detalle</Text>
        </Pressable>
      </View>
      {loading ? (
        <View className="items-center py-2">
          <ActivityIndicator size="small" color={colors.neutral300} />
        </View>
      ) : !data ? (
        <Text className="text-xs text-neutral-400">No pudimos cargar el resumen.</Text>
      ) : (
        <View className="flex-row flex-wrap">
          {cell('Gastado', formatCLP(data.totalMonthlyExpenses), 'text-red-600')}
          {cell('Ingresos', formatCLP(data.totalMonthlyIncome), 'text-green-600')}
          {cell(
            'Liquidez segura',
            formatCLP(data.safeToSpend.safeLiquidBalance),
            data.safeToSpend.safeLiquidBalance < 0 ? 'text-red-600' : 'text-neutral-900',
          )}
          {cell('Facturado por pagar', formatCLP(data.safeToSpend.unpaidBilledStatements), 'text-amber-600')}
        </View>
      )}
    </View>
  );
}

/** Historial de conversaciones (en la web, la barra lateral): se abre desde la izquierda. */
function HistoryDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { resetChat, isLoading, messages } = useNekoChat();

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 flex-row">
        <SafeAreaView edges={['top', 'bottom', 'left']} className="w-[82%] max-w-sm bg-neutral-50 shadow-2xl">
          <View className="h-14 flex-row items-center justify-between px-3">
            <View className="flex-row items-center gap-2 pl-1">
              <NekoAvatar size="sm" />
              <Text className="text-sm font-black text-neutral-900">NekoAI</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Cerrar historial" className="rounded-xl p-2">
              <X size={18} color={colors.neutral500} />
            </Pressable>
          </View>

          <View className="px-3 pb-3">
            <Pressable
              onPress={() => {
                resetChat();
                onClose();
              }}
              disabled={isLoading || messages.length === 0}
              className={`flex-row items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 active:border-neutral-400 ${
                isLoading || messages.length === 0 ? 'opacity-50' : ''
              }`}
            >
              <SquarePen size={16} color={colors.neutral800} />
              <Text className="text-sm font-semibold text-neutral-800">Nuevo chat</Text>
            </Pressable>
          </View>

          <ScrollView className="flex-1" contentContainerClassName="px-2 pb-3">
            <NekoConversationList onSelected={onClose} />
          </ScrollView>

          <View className="gap-2 border-t border-neutral-200/70 p-3">
            <MonthSummary
              onOpenDashboard={() => {
                onClose();
                router.navigate('/dashboard');
              }}
            />
            <View className="flex-row items-start gap-1.5 px-1">
              <ShieldCheck size={12} color={colors.neutral400} style={{ marginTop: 1 }} />
              <Text className="flex-1 text-[10px] leading-snug text-neutral-400">
                Tus números de tarjeta y contraseñas nunca se comparten con la IA.
              </Text>
            </View>
          </View>
        </SafeAreaView>
        <Pressable className="flex-1 bg-neutral-900/30" onPress={onClose} accessibilityLabel="Cerrar historial" />
      </View>
    </Modal>
  );
}

/**
 * NekoAI a pantalla completa (etapa 6a de la web), con el diseño de los chats conocidos:
 * historial en un panel lateral, conversación al centro y el cuadro de texto fijo abajo.
 * Las conversaciones se guardan en el servidor: son las mismas que en la web.
 */
export default function ChatScreen() {
  const { ensureLoaded, conversations, conversationId, resetChat, isLoading, messages } = useNekoChat();
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);

  const title = conversations.find((c) => c.id === conversationId)?.title ?? (messages.length ? 'Nueva conversación' : 'NekoAI');

  return (
    <Screen scroll={false}>
      <View className="h-14 flex-row items-center gap-1 px-3">
        <Pressable
          onPress={() => setHistoryOpen(true)}
          hitSlop={6}
          accessibilityLabel="Ver conversaciones"
          className="rounded-xl p-2 active:bg-neutral-100"
        >
          <PanelLeftOpen size={20} color={colors.neutral500} />
        </Pressable>
        <Text numberOfLines={1} className="ml-1 flex-1 text-sm font-semibold text-neutral-700">
          {title}
        </Text>
        <Pressable
          onPress={resetChat}
          disabled={isLoading || messages.length === 0}
          hitSlop={6}
          accessibilityLabel="Nuevo chat"
          className={`rounded-xl p-2 active:bg-neutral-100 ${isLoading || messages.length === 0 ? 'opacity-40' : ''}`}
        >
          <SquarePen size={18} color={colors.neutral500} />
        </Pressable>
      </View>

      <NekoConversation empty={<NekoWelcome />} />

      <View className="gap-2 px-3 pb-3 pt-1">
        <CreditsBar />
        <NekoComposer />
      </View>

      <HistoryDrawer open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </Screen>
  );
}
