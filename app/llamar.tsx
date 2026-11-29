// econeko://llamar — la llamada con NekoAI. La abren el botón de llamada de la app,
// el widget del escritorio (Android) y el atajo al mantener presionado el ícono.
import { Redirect, router } from 'expo-router';
import { useCallback } from 'react';
import { useAuth } from '../src/context/AuthContext';
import { Screen } from '../src/components/ui/Screen';
import { LoadingView } from '../src/components/ui/feedback';
import VoiceCallScreen from '../src/screens/VoiceCallScreen';

export default function LlamarRoute() {
  const { user, isLoading } = useAuth();

  // Desde el widget la app puede abrir directo aquí (sin pantallas detrás): se vuelve al inicio
  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/dashboard');
  }, []);

  if (isLoading) {
    return (
      <Screen scroll={false}>
        <LoadingView />
      </Screen>
    );
  }

  if (!user) return <Redirect href="/login" />;

  return <VoiceCallScreen onClose={close} />;
}
