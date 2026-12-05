import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { AlertTriangle, Trash2, X } from 'lucide-react-native';
import { colors } from './theme';

interface Props {
  open: boolean;
  /** Ej: "¿Eliminar la cuenta Cuenta RUT?" */
  title: string;
  description?: string;
  /** Qué va a pasar al confirmar (una línea por consecuencia). */
  consequences?: string[];
  /** Texto del botón rojo (por defecto "Eliminar"). */
  confirmLabel?: string;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmación de eliminación: "¿Seguro?" con el detalle de lo que se borra.
 * No se puede cerrar mientras elimina.
 */
export default function ConfirmDeleteModal({
  open,
  title,
  description,
  consequences = [],
  confirmLabel = 'Eliminar',
  loading = false,
  error,
  onConfirm,
  onClose,
}: Props) {
  const close = () => {
    if (!loading) onClose();
  };

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View className="flex-1 items-center justify-center bg-neutral-900/50 p-4">
        <Pressable className="absolute inset-0" onPress={close} accessibilityLabel="Cerrar" />
        <View accessibilityRole="alert" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
          <Pressable
            onPress={close}
            disabled={loading}
            accessibilityLabel="Cerrar"
            hitSlop={8}
            className={`absolute right-4 top-4 rounded-full p-2 ${loading ? 'opacity-40' : ''}`}
          >
            <X size={20} color={colors.neutral400} />
          </Pressable>

          <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-red-50">
            <Trash2 size={24} color={colors.red500} />
          </View>

          <Text className="pr-8 text-lg font-bold text-neutral-900">{title}</Text>
          {!!description && <Text className="mt-1.5 text-sm text-neutral-600">{description}</Text>}

          {consequences.length > 0 && (
            <View className="mt-4 gap-2 rounded-2xl border border-neutral-100 bg-neutral-50 p-4">
              {consequences.map((text) => (
                <View key={text} className="flex-row gap-2">
                  <View className="mt-2 h-1.5 w-1.5 rounded-full bg-neutral-400" />
                  <Text className="flex-1 text-sm text-neutral-600">{text}</Text>
                </View>
              ))}
            </View>
          )}

          {!!error && (
            <View className="mt-4 flex-row items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-4 py-3">
              <AlertTriangle size={16} color={colors.red500} style={{ marginTop: 1 }} />
              <Text className="flex-1 text-sm text-red-700">{error}</Text>
            </View>
          )}

          <View className="mt-6 flex-row justify-end gap-2">
            <Pressable onPress={close} disabled={loading} className={`rounded-xl px-4 py-2.5 active:bg-neutral-100 ${loading ? 'opacity-50' : ''}`}>
              <Text className="text-sm font-bold text-neutral-600">Cancelar</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              disabled={loading}
              className={`flex-row items-center gap-2 rounded-xl bg-red-500 px-5 py-2.5 active:bg-red-600 ${loading ? 'opacity-60' : ''}`}
            >
              {loading ? <ActivityIndicator size="small" color={colors.white} /> : <Trash2 size={16} color={colors.white} />}
              <Text className="text-sm font-bold text-white">{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
