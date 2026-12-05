import { useEffect, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useAuth } from '../../context/AuthContext';
import { getErrorMessage } from '../../lib/apiClient';
import { consentService, emptyConsentChoices, hasAllRequired, toConsentDecisions } from '../../services/consentService';
import ConsentCheckboxes, { CONSENT_REQUIRED_MESSAGE } from './ConsentCheckboxes';
import { DarkButton, GhostButton } from '../ui/buttons';
import { Banner } from '../ui/feedback';
import { colors } from '../ui/theme';
import type { ConsentChoices, ConsentStatus } from '../../types/consent';

/**
 * Al entrar a la app revisa si falta aceptar algún consentimiento obligatorio en su versión vigente
 * (cuentas creadas antes de los checks, o una versión nueva de los Términos/Política).
 * Si falta, muestra un aviso que no se puede cerrar: acepta o cierra sesión. Si la consulta falla, no bloquea.
 */
export default function ConsentGate() {
  const { logout } = useAuth();
  const [status, setStatus] = useState<ConsentStatus | null>(null);
  const [choices, setChoices] = useState<ConsentChoices>(emptyConsentChoices);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    consentService
      .getMine()
      .then((result) => {
        if (cancelled || !result?.requiresAcceptance) return;
        setStatus(result);
        // Los obligatorios parten desmarcados; los opcionales con lo que ya había decidido
        const initial: ConsentChoices = {};
        for (const state of result.consents) {
          if (!state.required) initial[state.purpose] = state.granted;
        }
        setChoices(initial);
      })
      .catch(() => {
        /* sin aviso: si falla la consulta, la app sigue funcionando */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status?.requiresAcceptance) return null;

  // ¿Ya había aceptado alguna versión antes? (aviso de actualización vs. primera vez)
  const isUpdate = status.consents.some((s) => s.pending && s.version !== null);

  const handleAccept = async () => {
    if (!hasAllRequired(choices)) {
      setFieldError(CONSENT_REQUIRED_MESSAGE);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      setStatus(await consentService.save(toConsentDecisions(choices)));
    } catch (err) {
      setError(getErrorMessage(err, 'No pudimos guardar tu aceptación. Inténtalo de nuevo.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  return (
    // onRequestClose vacío: el botón "atrás" de Android no lo cierra (hay que aceptar o cerrar sesión)
    <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
      <View className="flex-1 items-center justify-center bg-neutral-900/50 p-4">
        <View accessibilityViewIsModal className="max-h-[90%] w-full max-w-md rounded-3xl bg-white shadow-2xl">
          <ScrollView contentContainerClassName="p-6">
            <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-neutral-100">
              <FileText size={24} color={colors.neutral700} />
            </View>
            <Text accessibilityRole="header" className="text-xl font-black text-neutral-900">
              {isUpdate ? 'Actualizamos nuestros Términos' : 'Antes de seguir'}
            </Text>
            <Text className="mt-1 text-sm text-neutral-500">
              {isUpdate
                ? 'Para seguir usando EcoNeko, revisa y acepta la versión vigente.'
                : 'Para seguir usando EcoNeko necesitamos que aceptes nuestros Términos y Política de Privacidad.'}
            </Text>

            <View className="mt-5 gap-4">
              <ConsentCheckboxes
                value={choices}
                onChange={(next) => {
                  setChoices(next);
                  if (hasAllRequired(next)) setFieldError(undefined);
                }}
                error={fieldError}
                disabled={saving}
              />

              {error && <Banner>{error}</Banner>}

              <DarkButton onPress={handleAccept} loading={saving}>
                Aceptar y continuar
              </DarkButton>
              <GhostButton onPress={handleLogout} disabled={saving}>
                Cerrar sesión
              </GhostButton>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
