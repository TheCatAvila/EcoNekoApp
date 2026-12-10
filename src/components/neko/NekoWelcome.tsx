import { Pressable, Text, View } from 'react-native';
import { CreditCard, FileUp, Receipt, TrendingUp, Wallet } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { useNekoChat } from '../../context/NekoChatContext';
import { colors } from '../ui/theme';
import { NekoIllustration } from '../brand/Brand';
import { QUICK_QUESTIONS } from './nekoTips';

const QUICK_PROMPTS = [
  {
    category: 'Diagnóstico',
    title: '¿Cómo va mi mes financiero?',
    prompt: 'Hazme un resumen de cómo va mi mes financiero actual, considerando mis ingresos, gastos y liquidez.',
    Icon: TrendingUp,
    box: 'bg-emerald-50',
    color: '#059669',
  },
  {
    category: 'Tarjetas y deuda',
    title: '¿Qué tarjeta debo priorizar pagar?',
    prompt: 'Según mis tarjetas de crédito, cupos utilizados y próximos pagos, ¿cuál me recomiendas priorizar?',
    Icon: CreditCard,
    box: 'bg-amber-50',
    color: colors.amber600,
  },
  {
    category: 'Egresos fijos',
    title: 'Analiza mis suscripciones y cuotas',
    prompt: '¿Qué porcentaje de mis ingresos se está yendo en suscripciones y compras en cuotas? ¿Dónde puedo recortar?',
    Icon: Receipt,
    box: 'bg-purple-50',
    color: colors.purple600,
  },
  {
    category: 'Planificación',
    title: '¿Cuánto puedo gastar o ahorrar hoy?',
    prompt:
      'Considerando mi dinero líquido y lo que debo pagar este mes en tarjetas, ¿cuánto margen real tengo para ahorrar o gastar?',
    Icon: Wallet,
    box: 'bg-blue-50',
    color: colors.blue600,
  },
];

/** Tarjeta para subir documentos: abre el selector de archivos del teléfono. */
function UploadCard() {
  const { pickFiles, isLoading, canAttachMore } = useNekoChat();
  const disabled = isLoading || !canAttachMore;
  return (
    <Pressable
      onPress={pickFiles}
      disabled={disabled}
      className={`flex-row items-center gap-3 rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/60 p-4 active:bg-amber-50 ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      <View className="h-10 w-10 items-center justify-center rounded-xl bg-amber-400">
        <FileUp size={20} color={colors.neutral900} />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-neutral-900">Elige un documento o sácale foto a la boleta</Text>
        <Text className="text-xs text-neutral-600">
          Estados de cuenta, cartolas, boletas, liquidaciones o cheques. NekoAI los lee y deja todo listo para confirmar.
        </Text>
      </View>
    </Pressable>
  );
}

/** Pantalla de bienvenida del chat (sin mensajes). */
export default function NekoWelcome() {
  const { user } = useAuth();
  const { send, isLoading } = useNekoChat();
  const name = user?.firstName?.trim();

  return (
    <View className="my-auto gap-6 py-6">
      <View className="items-center gap-2">
        <View className="mb-1">
          <NekoIllustration name="voz" height={130} />
        </View>
        <Text className="text-center text-2xl font-black text-neutral-900">¿En qué te ayudo hoy{name ? `, ${name}` : ''}?</Text>
        <Text className="max-w-md text-center text-sm text-neutral-500">
          Reviso tus saldos, tarjetas, estados de cuenta, suscripciones y cuotas, y registro lo que me pidas.
        </Text>
      </View>

      <UploadCard />

      <View className="gap-3">
        {QUICK_PROMPTS.map(({ category, title, prompt, Icon, box, color }) => (
          <Pressable
            key={title}
            disabled={isLoading}
            onPress={() => send(prompt)}
            className={`flex-row gap-3 rounded-2xl border border-neutral-200 bg-white p-4 active:border-neutral-400 ${
              isLoading ? 'opacity-50' : ''
            }`}
          >
            <View className={`h-9 w-9 items-center justify-center rounded-xl ${box}`}>
              <Icon size={16} color={color} />
            </View>
            <View className="flex-1">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">{category}</Text>
              <Text className="text-sm font-bold text-neutral-900">{title}</Text>
              <Text numberOfLines={1} className="mt-0.5 text-xs text-neutral-500">
                {prompt}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      <View className="gap-2.5">
        <Text className="text-center text-[11px] font-bold uppercase tracking-wider text-neutral-400">Consultas rápidas</Text>
        <View className="flex-row flex-wrap justify-center gap-2">
          {QUICK_QUESTIONS.map((q) => (
            <Pressable
              key={q}
              disabled={isLoading}
              onPress={() => send(q)}
              className={`rounded-full border border-neutral-200 bg-white px-3 py-1.5 active:border-neutral-400 ${
                isLoading ? 'opacity-50' : ''
              }`}
            >
              <Text className="text-xs font-medium text-neutral-700">{q}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
