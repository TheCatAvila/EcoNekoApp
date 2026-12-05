import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Cat, FileUp, X } from 'lucide-react-native';
import { useNekoChat } from '../../context/NekoChatContext';
import { colors } from '../ui/theme';
import { PAGE_TIPS } from './nekoTips';

const dismissedKey = (pathname: string) => `econeko_neko_banner_off_${pathname}`;

/** Tip de NekoAI bajo el encabezado de cada pantalla (se cierra por pantalla y no vuelve a salir). */
export default function NekoPageTip({ pathname }: { pathname: string }) {
  const { openUpload } = useNekoChat();
  const tip = PAGE_TIPS[pathname];
  // Oculto hasta leer si lo cerró antes (así no aparece y desaparece al entrar)
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(dismissedKey(pathname))
      .then((value) => !cancelled && setHidden(value === '1'))
      .catch(() => !cancelled && setHidden(false));
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (!tip || hidden) return null;

  const dismiss = () => {
    setHidden(true);
    AsyncStorage.setItem(dismissedKey(pathname), '1').catch(() => undefined);
  };

  return (
    <View className="flex-row items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 py-2.5 pl-3 pr-2">
      <View className="h-8 w-8 items-center justify-center rounded-full bg-neutral-900">
        <Cat size={16} color={colors.amber400} />
      </View>
      <Text className="flex-1 text-xs text-amber-950">{tip.banner}</Text>
      <Pressable
        onPress={openUpload}
        accessibilityLabel="Subir documento a NekoAI"
        className="rounded-xl bg-neutral-900 p-2 active:bg-neutral-800"
      >
        <FileUp size={16} color={colors.white} />
      </Pressable>
      <Pressable
        onPress={dismiss}
        accessibilityLabel="No volver a mostrar este consejo"
        hitSlop={6}
        className="rounded-lg p-1.5 active:bg-amber-100"
      >
        <X size={16} color={colors.amber700} />
      </Pressable>
    </View>
  );
}
