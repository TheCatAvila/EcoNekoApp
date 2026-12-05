import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { isGoogleSignInAvailable } from '../../lib/googleSignIn';
import { colors } from '../ui/theme';

/** Logo "G" de Google (colores oficiales del botón de inicio de sesión). */
function GoogleLogo() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <Path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <Path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <Path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </Svg>
  );
}

/** Botón "Continuar con Google". No se muestra si el build no trae el módulo o falta el client ID. */
export default function GoogleSignInButton({
  onPress,
  loading = false,
  disabled = false,
  label = 'Continuar con Google',
}: {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  if (!isGoogleSignInAvailable) return null;
  return (
    <Pressable
      onPress={onPress}
      disabled={loading || disabled}
      accessibilityRole="button"
      className={`w-full flex-row items-center justify-center gap-3 rounded-xl border border-neutral-300 bg-white px-4 py-3.5 active:bg-neutral-50 ${
        loading || disabled ? 'opacity-60' : ''
      }`}
    >
      {loading ? <ActivityIndicator size="small" color={colors.neutral500} /> : <GoogleLogo />}
      <Text className="text-sm font-bold text-neutral-700">{loading ? 'Conectando con Google...' : label}</Text>
    </Pressable>
  );
}

/** Separador "o" entre Google y el formulario. */
export function AuthDivider({ label = 'o con tu correo' }: { label?: string }) {
  if (!isGoogleSignInAvailable) return null;
  return (
    <View className="flex-row items-center gap-3">
      <View className="h-px flex-1 bg-neutral-200" />
      <Text className="text-xs font-medium text-neutral-400">{label}</Text>
      <View className="h-px flex-1 bg-neutral-200" />
    </View>
  );
}
