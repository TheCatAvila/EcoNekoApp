import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Mail } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { API_ERROR_CODES, ApiError } from '../../lib/apiClient';
import { pendingEmailStorage } from '../../lib/storage';
import AuthLayout, { FooterLink } from '../../components/auth/AuthLayout';
import { EmailField, PasswordField, SubmitButton } from '../../components/auth/ui';
import GoogleSignInButton, { AuthDivider } from '../../components/auth/GoogleSignInButton';
import GoogleConsentModal from '../../components/legal/GoogleConsentModal';
import { Banner } from '../../components/ui/feedback';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';

// El backend responde 403 con errors.code = "EMAIL_NOT_VERIFIED" si la cuenta no está verificada.
const isUnverifiedError = (err: ApiError) => err.code === API_ERROR_CODES.EmailNotVerified;

export default function LoginScreen() {
  const { login } = useAuth();
  const params = useLocalSearchParams<{ message?: string; email?: string }>();

  const [email, setEmail] = useState(params.email ?? '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const google = useGoogleAuth();

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    const cleanEmail = email.trim();

    try {
      // Con sesión, el layout de acceso redirige: a Inicio, o a elegir plan si es el primer ingreso
      await login({ email: cleanEmail, password });
    } catch (err) {
      if (err instanceof ApiError) {
        if (isUnverifiedError(err)) {
          pendingEmailStorage.set(cleanEmail);
          // Al venir desde el login pedimos un código nuevo (el del registro puede haber expirado).
          router.push({ pathname: '/verify-email', params: { email: cleanEmail, resend: '1' } });
          return;
        }
        setError(err.message);
      } else {
        setError('Ocurrió un error inesperado. Inténtalo de nuevo.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="EcoNeko"
      subtitle="Tu gestor financiero inteligente"
      showHero
      footer={
        <FooterLink
          text="¿Aún no tienes cuenta?"
          linkText="Crear cuenta"
          onPress={() => router.push('/register')}
        />
      }
    >
      {!!params.message && <Banner variant="success">{params.message}</Banner>}

      <EmailField
        label="Correo electrónico"
        icon={Mail}
        value={email}
        onChangeText={setEmail}
        placeholder="nombre@ejemplo.com"
        returnKeyType="next"
      />

      <View>
        <PasswordField
          label="Contraseña"
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          returnKeyType="go"
          onSubmitEditing={handleSubmit}
        />
        <Pressable
          onPress={() => router.push({ pathname: '/forgot-password', params: { email } })}
          hitSlop={8}
          className="mt-2 self-end"
        >
          <Text className="text-xs font-medium text-neutral-500">¿Olvidaste tu contraseña?</Text>
        </Pressable>
      </View>

      {!!error && <Banner>{error}</Banner>}

      <SubmitButton onPress={handleSubmit} loading={loading} loadingText="Ingresando..." disabled={google.loading}>
        Iniciar sesión
      </SubmitButton>

      <AuthDivider label="o" />
      {!!google.error && <Banner>{google.error}</Banner>}
      <GoogleSignInButton onPress={google.signIn} loading={google.loading} disabled={loading} />

      {/* Primer ingreso con Google (la cuenta no existe): se piden los checks antes de crearla */}
      <GoogleConsentModal prompt={google.consentPrompt} />
    </AuthLayout>
  );
}
