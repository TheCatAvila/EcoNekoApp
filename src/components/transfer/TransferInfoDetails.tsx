import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Check, Copy, Pencil, Share2, Star, Trash2 } from 'lucide-react-native';
import { buildShareText, copyText, type TransferInfo } from '../../services/transferInfoService';
import SendTransferSheet from './SendTransferSheet';
import { colors } from '../ui/theme';

interface Props {
  info: TransferInfo;
  onEdit?: () => void;
  onDelete?: () => void;
  deleting?: boolean;
}

/**
 * Una cuenta con sus datos de transferencia, en el mismo orden y forma que el texto que se copia
 * (etiqueta arriba, dato abajo). Tocar un dato lo copia; además "Copiar todo" y "Compartir".
 */
export default function TransferInfoDetails({ info, onEdit, onDelete, deleting = false }: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (key: string, text: string) => {
    if (!(await copyText(text))) return;
    Haptics.selectionAsync().catch(() => undefined);
    setCopied(key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
  };

  const fullText = buildShareText(info);

  const rows = [
    { key: 'name', label: 'Titular', value: info.holderName },
    { key: 'rut', label: 'RUT', value: info.holderRut },
    { key: 'bank', label: 'Banco', value: info.bankName },
    { key: 'kind', label: 'Tipo', value: info.accountKindLabel },
    { key: 'number', label: 'N° de cuenta', value: info.accountNumber },
    ...(info.email ? [{ key: 'email', label: 'Correo', value: info.email }] : []),
  ];

  return (
    <View className="rounded-2xl border border-neutral-200 bg-white p-4">
      <View className="mb-3 flex-row items-start justify-between gap-2">
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Text className="text-sm font-bold text-neutral-900">{info.accountName}</Text>
            {info.isDefault && (
              <View className="flex-row items-center gap-0.5 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5">
                <Star size={10} color={colors.amber700} />
                <Text className="text-[10px] font-bold text-amber-700">POR DEFECTO</Text>
              </View>
            )}
          </View>
          <Text className="text-xs text-neutral-500">{info.bankName}</Text>
        </View>
        {(onEdit || onDelete) && (
          <View className="flex-row items-center gap-1">
            {onEdit && (
              <Pressable
                onPress={onEdit}
                hitSlop={6}
                accessibilityLabel={`Editar los datos de ${info.accountName}`}
                className="h-9 w-9 items-center justify-center rounded-lg active:bg-neutral-100"
              >
                <Pencil size={16} color={colors.neutral400} />
              </Pressable>
            )}
            {onDelete && (
              <Pressable
                onPress={onDelete}
                disabled={deleting}
                hitSlop={6}
                accessibilityLabel={`Borrar los datos de ${info.accountName}`}
                className="h-9 w-9 items-center justify-center rounded-lg active:bg-red-50"
              >
                {deleting ? <ActivityIndicator size="small" color={colors.neutral400} /> : <Trash2 size={16} color={colors.neutral400} />}
              </Pressable>
            )}
          </View>
        )}
      </View>

      <View className="overflow-hidden rounded-xl bg-neutral-50">
        {rows.map((row, i) => (
          <Pressable
            key={row.key}
            onPress={() => copy(row.key, row.value)}
            accessibilityRole="button"
            accessibilityLabel={`Copiar ${row.label}: ${row.value}`}
            className={`flex-row items-center justify-between gap-3 px-3 py-2 active:bg-neutral-100 ${
              i > 0 ? 'border-t border-neutral-100' : ''
            }`}
          >
            <View className="flex-1">
              <Text className="text-[11px] font-bold uppercase tracking-wide text-neutral-400">{row.label}</Text>
              <Text
                selectable
                className={`text-sm font-bold text-neutral-900 ${row.key === 'number' || row.key === 'rut' ? 'tracking-wide' : ''}`}
              >
                {row.value}
              </Text>
            </View>
            {copied === row.key ? <Check size={16} color={colors.green600} /> : <Copy size={16} color={colors.neutral400} />}
          </Pressable>
        ))}
      </View>

      <View className="mt-4 flex-row gap-2">
        <Pressable
          onPress={() => copy('all', fullText)}
          accessibilityRole="button"
          className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-3 active:bg-neutral-800"
        >
          {copied === 'all' ? <Check size={16} color={colors.white} /> : <Copy size={16} color={colors.white} />}
          <Text className="text-sm font-bold text-white">{copied === 'all' ? '¡Copiado!' : 'Copiar todo'}</Text>
        </Pressable>
        <Pressable
          onPress={() => setSending(true)}
          accessibilityRole="button"
          accessibilityLabel="Enviar mis datos por WhatsApp, Instagram u otra app"
          className="flex-row items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-3 active:bg-teal-700"
        >
          <Share2 size={16} color={colors.white} />
          <Text className="text-sm font-bold text-white">Enviar</Text>
        </Pressable>
      </View>

      <SendTransferSheet
        open={sending}
        onClose={() => setSending(false)}
        text={fullText}
        subtitle={[info.accountKindLabel, info.bankName].filter(Boolean).join(' · ')}
      />
    </View>
  );
}
