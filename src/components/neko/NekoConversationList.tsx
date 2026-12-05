import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Trash2 } from 'lucide-react-native';
import { useNekoChat } from '../../context/NekoChatContext';
import type { ConversationSummary } from '../../services/chatService';
import { getErrorMessage } from '../../lib/apiClient';
import { confirm } from '../ui/feedback';
import { colors } from '../ui/theme';

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Agrupa como los chats conocidos: Hoy, Ayer, Últimos 7 días, Últimos 30 días, Anteriores. */
function groupConversations(list: ConversationSummary[]) {
  const today = startOfDay(new Date());
  const day = 24 * 60 * 60 * 1000;
  const groups: { label: string; items: ConversationSummary[] }[] = [
    { label: 'Hoy', items: [] },
    { label: 'Ayer', items: [] },
    { label: 'Últimos 7 días', items: [] },
    { label: 'Últimos 30 días', items: [] },
    { label: 'Anteriores', items: [] },
  ];
  for (const c of list) {
    const diff = (today - startOfDay(new Date(c.lastMessageAt))) / day;
    const index = diff <= 0 ? 0 : diff <= 1 ? 1 : diff <= 7 ? 2 : diff <= 30 ? 3 : 4;
    groups[index].items.push(c);
  }
  return groups.filter((g) => g.items.length > 0);
}

interface Props {
  /** Se llama después de abrir una conversación (ej: cerrar el historial). */
  onSelected?: () => void;
}

/** Historial de conversaciones guardadas (90 días). */
export default function NekoConversationList({ onSelected }: Props) {
  const { conversations, conversationId, loadingConversations, openConversation, deleteConversation, isLoading, loadingHistory } =
    useNekoChat();

  const handleDelete = async (c: ConversationSummary) => {
    const ok = await confirm('Eliminar conversación', `¿Eliminar "${c.title}"? No se puede deshacer.`, { confirmText: 'Eliminar' });
    if (!ok) return;
    try {
      await deleteConversation(c.id);
    } catch (err) {
      Alert.alert('No se pudo eliminar', getErrorMessage(err, 'No se pudo eliminar la conversación.'));
    }
  };

  if (loadingConversations && conversations.length === 0) {
    return (
      <View className="items-center py-6">
        <ActivityIndicator size="small" color={colors.neutral400} />
      </View>
    );
  }

  if (conversations.length === 0) {
    return (
      <Text className="px-3 py-2 text-xs text-neutral-500">
        Aún no tienes conversaciones. Lo que preguntes quedará guardado aquí por 90 días.
      </Text>
    );
  }

  return (
    <View className="gap-4">
      {groupConversations(conversations).map((group) => (
        <View key={group.label}>
          <Text className="px-3 pb-1 text-[11px] font-semibold text-neutral-400">{group.label}</Text>
          {group.items.map((c) => {
            const active = c.id === conversationId;
            const disabled = isLoading || loadingHistory;
            return (
              <View key={c.id} className={`flex-row items-center rounded-xl ${active ? 'bg-neutral-200/70' : ''}`}>
                <Pressable
                  disabled={disabled}
                  onPress={async () => {
                    if (!active) await openConversation(c.id);
                    onSelected?.();
                  }}
                  className="flex-1 px-3 py-2.5 active:bg-neutral-200/50"
                >
                  <Text numberOfLines={1} className={`text-sm ${active ? 'font-semibold text-neutral-900' : 'text-neutral-700'}`}>
                    {c.title}
                  </Text>
                  {!!c.lastMessagePreview && (
                    <Text numberOfLines={1} className="text-[11px] text-neutral-400">
                      {c.lastMessagePreview}
                    </Text>
                  )}
                </Pressable>
                <Pressable
                  disabled={disabled}
                  onPress={() => handleDelete(c)}
                  hitSlop={6}
                  accessibilityLabel={`Eliminar ${c.title}`}
                  className="p-2.5"
                >
                  <Trash2 size={15} color={colors.neutral400} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}
