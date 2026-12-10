import { View } from 'react-native';
import type { AiUiCard } from '../../services/chatService';
import TransferInfoChatCard from '../transfer/TransferInfoChatCard';

/** Tarjetas que NekoAI deja en pantalla. Cada tipo trae sus datos directo desde la API, sin pasar por Gemini. */
export default function AiUiCards({ cards }: { cards: AiUiCard[] }) {
  return (
    <View className="gap-2">
      {cards.map((card, i) =>
        card.kind === 'transferInfo' ? (
          <TransferInfoChatCard key={`${card.kind}-${card.accountIds.join(',')}-${i}`} accountIds={card.accountIds} />
        ) : null,
      )}
    </View>
  );
}
