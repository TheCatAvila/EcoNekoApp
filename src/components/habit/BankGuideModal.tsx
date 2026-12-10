import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { BookOpen, Lightbulb } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { SegmentedTabs, Select } from '../ui/form';
import { colors } from '../ui/theme';
import { getBankGuides, matchBankGuide, type BankGuide, type GuideTopic } from '../../services/habitService';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Banco o nombre de la cuenta: se elige la guía que corresponde. */
  bankName?: string | null;
  accountName?: string | null;
  /** Id de guía ya resuelto por la API (tiene prioridad). */
  guideId?: string | null;
  topic: GuideTopic;
}

const TOPIC_LABELS: Record<GuideTopic, string> = {
  balance: 'Saldo o cupo',
  cartola: 'Cartola',
  statement: 'Estado de cuenta',
};

/**
 * v2 (etapa 5): "¿Dónde encuentro esto?". Explica, paso a paso y con palabras simples, dónde está el saldo,
 * la cartola o el estado de cuenta en la app de cada banco.
 */
export default function BankGuideModal({ open, onClose, bankName, accountName, guideId, topic }: Props) {
  const [guides, setGuides] = useState<BankGuide[] | null>(null);
  const [error, setError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<GuideTopic>(topic);

  useEffect(() => {
    if (!open) return;
    setSelectedTopic(topic);
    getBankGuides()
      .then((list) => {
        setGuides(list);
        setSelectedId(guideId ?? matchBankGuide(list, bankName, accountName));
        setError(false);
      })
      .catch(() => setError(true));
  }, [open, topic, guideId, bankName, accountName]);

  const guide = guides?.find((g) => g.id === selectedId) ?? guides?.find((g) => g.id === 'generic');
  const content = guide?.topics.find((t) => t.topic === selectedTopic);

  return (
    <ModalSheet open={open} onClose={onClose}>
      <View className="mb-5 flex-row items-center gap-3 pr-8">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-sky-100">
          <BookOpen size={20} color={colors.sky700} />
        </View>
        <View className="flex-1">
          <Text className="text-lg font-bold text-neutral-900">¿Dónde encuentro esto?</Text>
          <Text className="text-xs text-neutral-500">Los menús cambian según el banco: busca las palabras entre «comillas».</Text>
        </View>
      </View>

      {error && <Text className="text-sm text-red-600">No pudimos cargar las guías. Inténtalo nuevamente.</Text>}

      {!guides && !error && (
        <View className="items-center py-8">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      )}

      {guides && guide && (
        <View className="gap-4">
          <Select
            value={guide.id}
            options={guides.map((g) => ({ value: g.id, label: g.name }))}
            onChange={(v) => v && setSelectedId(v)}
          />

          <SegmentedTabs
            value={selectedTopic}
            onChange={setSelectedTopic}
            tabs={(Object.keys(TOPIC_LABELS) as GuideTopic[]).map((t) => ({ value: t, label: TOPIC_LABELS[t] }))}
          />

          {content && (
            <View>
              <Text className="mb-3 font-bold text-neutral-900">{content.title}</Text>
              <View className="gap-3">
                {content.steps.map((step, i) => (
                  <View key={step} className="flex-row gap-3">
                    <View className="h-6 w-6 items-center justify-center rounded-full bg-neutral-900">
                      <Text className="text-xs font-bold text-white">{i + 1}</Text>
                    </View>
                    <Text className="flex-1 pt-0.5 text-sm text-neutral-700">{step}</Text>
                  </View>
                ))}
              </View>
              {!!content.tip && (
                <View className="mt-4 flex-row gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <Lightbulb size={16} color={colors.amber600} />
                  <Text className="flex-1 text-xs text-amber-900">{content.tip}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      )}
    </ModalSheet>
  );
}
