import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { Landmark } from 'lucide-react-native';
import { getTransferInfo, type TransferInfo } from '../../services/transferInfoService';
import { colors } from '../ui/theme';
import TransferInfoDetails from './TransferInfoDetails';

/**
 * Tarjeta que NekoAI deja en el chat o en la llamada. Los datos se piden directo a la API al mostrarla:
 * nunca pasan por Gemini ni quedan guardados en la conversación (solo la referencia a las cuentas).
 */
export default function TransferInfoChatCard({ accountIds }: { accountIds: number[] }) {
  const [items, setItems] = useState<TransferInfo[] | null>(null);
  const [error, setError] = useState(false);
  const key = accountIds.join(',');

  useEffect(() => {
    let cancelled = false;
    const ids = key.split(',').map(Number);
    getTransferInfo()
      .then((overview) => {
        if (!cancelled) setItems(overview.items.filter((i) => ids.includes(i.accountId)));
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  if (error) return <Text className="text-xs text-red-600">No pudimos cargar tus datos de transferencia.</Text>;

  if (!items)
    return (
      <View className="flex-row items-center gap-2 py-2">
        <ActivityIndicator size="small" color={colors.neutral400} />
        <Text className="text-xs text-neutral-500">Cargando tus datos…</Text>
      </View>
    );

  if (items.length === 0)
    return (
      <View className="flex-row items-center gap-1.5">
        <Landmark size={14} color={colors.neutral500} />
        <Text className="flex-1 text-xs text-neutral-500">
          Estos datos de transferencia ya no existen. Puedes agregarlos en Cuentas.
        </Text>
      </View>
    );

  return (
    <View className="gap-2">
      {items.map((info) => (
        <TransferInfoDetails key={info.accountId} info={info} />
      ))}
    </View>
  );
}
