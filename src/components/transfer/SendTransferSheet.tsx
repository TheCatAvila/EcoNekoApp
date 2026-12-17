import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Camera, Check, Copy, Ellipsis, Mail, MessageCircle, MessageSquareText, Send, Share2, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { SHARE_TARGETS, sendVia, type ShareTargetId } from '../../lib/shareTargets';
import { copyText } from '../../services/transferInfoService';
import { Gradient } from '../ui/Gradient';
import { colors } from '../ui/theme';

/** Ícono genérico de cada app (no se dibujan los logos de las marcas: va su color y su nombre). */
const TARGET_ICONS: Record<ShareTargetId, LucideIcon> = {
  whatsapp: MessageCircle,
  telegram: Send,
  instagram: Camera,
  sms: MessageSquareText,
  email: Mail,
  more: Ellipsis,
};

interface Props {
  open: boolean;
  onClose: () => void;
  /** Texto que se envía (el mismo de "Copiar todo"). */
  text: string;
  /** Para el encabezado, ej: "Cuenta corriente · Banco Santander". */
  subtitle?: string;
}

/**
 * "Enviar mis datos": vista previa de lo que se va a mandar, copiar, y las apps para enviarlo con el texto ya escrito
 * (WhatsApp, Telegram, Instagram, Mensajes, Correo) o el menú de compartir del teléfono.
 */
export default function SendTransferSheet({ open, onClose, text, subtitle }: Props) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<ShareTargetId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!open) setCopied(false);
    return () => clearTimeout(timer.current);
  }, [open]);

  const copy = async () => {
    if (!(await copyText(text))) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };

  const send = async (id: ShareTargetId) => {
    if (busy) return;
    setBusy(id);
    Haptics.selectionAsync().catch(() => undefined);
    try {
      const result = await sendVia(id, text);
      // Al volver de la otra app, la hoja ya no hace falta
      if (result !== 'failed') onClose();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-neutral-900/30">
        <Pressable className="absolute inset-0" onPress={onClose} accessibilityLabel="Cerrar" />

        <View className="rounded-t-3xl bg-white px-5 pt-2" style={{ paddingBottom: insets.bottom + 20 }}>
          <View className="items-center">
            <View className="h-1.5 w-10 rounded-full bg-neutral-200" />
          </View>

          <View className="mt-4 flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-teal-50">
              <Share2 size={20} color={colors.teal700} />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-neutral-900">Enviar mis datos</Text>
              {!!subtitle && (
                <Text numberOfLines={1} className="text-xs text-neutral-500">
                  {subtitle}
                </Text>
              )}
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" hitSlop={8} className="rounded-full p-2 active:bg-neutral-100">
              <X size={20} color={colors.neutral400} />
            </Pressable>
          </View>

          {/* Lo que va a recibir la otra persona */}
          <View className="mt-4 rounded-2xl border border-neutral-100 bg-neutral-50 px-4 py-3">
            <Text selectable className="text-sm font-semibold leading-6 text-neutral-800">
              {text}
            </Text>
          </View>

          <Pressable
            onPress={copy}
            accessibilityRole="button"
            className={`mt-3 flex-row items-center justify-center gap-2 rounded-xl px-4 py-3.5 ${
              copied ? 'bg-green-600' : 'bg-neutral-900 active:bg-neutral-800'
            }`}
          >
            {copied ? <Check size={18} color={colors.white} /> : <Copy size={18} color={colors.white} />}
            <Text className="text-sm font-bold text-white">{copied ? '¡Copiado!' : 'Copiar datos'}</Text>
          </Pressable>

          <Text className="mb-3 mt-5 text-xs font-bold uppercase tracking-wide text-neutral-400">Enviar por</Text>
          <View className="flex-row flex-wrap justify-between gap-y-4">
            {SHARE_TARGETS.map((target) => {
              const Icon = TARGET_ICONS[target.id];
              const isMore = target.id === 'more';
              const iconColor = isMore ? colors.neutral700 : colors.white;
              const circle = { width: 54, height: 54, borderRadius: 27 };
              return (
                <Pressable
                  key={target.id}
                  onPress={() => send(target.id)}
                  disabled={busy !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Enviar por ${target.label}`}
                  style={{ width: '31%' }}
                  className={`items-center gap-1.5 ${busy && busy !== target.id ? 'opacity-50' : ''}`}
                >
                  {target.gradient ? (
                    <Gradient colors={target.gradient} start={{ x: 0, y: 1 }} end={{ x: 1, y: 0 }} style={circle}>
                      <View className="flex-1 items-center justify-center">
                        <Icon size={24} color={iconColor} />
                      </View>
                    </Gradient>
                  ) : (
                    <View style={[circle, { backgroundColor: target.color }]} className="items-center justify-center">
                      <Icon size={24} color={iconColor} />
                    </View>
                  )}
                  <Text className="text-xs font-bold text-neutral-700">{target.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}
