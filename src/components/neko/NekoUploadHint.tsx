import { Pressable, Text } from 'react-native';
import { FileUp } from 'lucide-react-native';
import { useNekoChat } from '../../context/NekoChatContext';
import { colors } from '../ui/theme';

interface Props {
  /** Texto del botón, ej: "Subir estado de cuenta". */
  label: string;
  /** Explicación corta bajo el botón del estado vacío. */
  hint?: string;
}

/** Botón secundario para los estados vacíos: abre NekoAI y el selector de archivos. */
export default function NekoUploadHint({ label, hint }: Props) {
  const { openUpload } = useNekoChat();
  return (
    <>
      <Pressable
        onPress={openUpload}
        className="flex-row items-center gap-2 rounded-xl border border-amber-300 bg-white px-5 py-2.5 active:bg-amber-50"
      >
        <FileUp size={16} color={colors.amber600} />
        <Text className="text-sm font-bold text-neutral-800">{label}</Text>
      </Pressable>
      {!!hint && <Text className="mt-1 w-full text-center text-xs text-neutral-400">{hint}</Text>}
    </>
  );
}
