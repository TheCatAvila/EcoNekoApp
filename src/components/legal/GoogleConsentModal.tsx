import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton, GhostButton } from '../ui/buttons';
import { Banner } from '../ui/feedback';
import ConsentCheckboxes, { CONSENT_REQUIRED_MESSAGE } from './ConsentCheckboxes';
import { emptyConsentChoices, hasAllRequired } from '../../services/consentService';
import type { GoogleConsentPrompt } from '../../hooks/useGoogleAuth';
import type { ConsentChoices } from '../../types/consent';

/**
 * Primer ingreso con Google: la cuenta aún no existe y se crea recién cuando el usuario acepta.
 * Si cierra el modal, no se crea nada.
 */
export default function GoogleConsentModal({ prompt }: { prompt: GoogleConsentPrompt }) {
  const [choices, setChoices] = useState<ConsentChoices>(emptyConsentChoices);
  const [error, setError] = useState<string | undefined>();

  // Cada vez que se abre parte con lo que ya traía marcado la pantalla (o todo desmarcado)
  useEffect(() => {
    if (prompt.open) {
      setChoices(prompt.initial ?? emptyConsentChoices());
      setError(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prompt.open]);

  const handleConfirm = () => {
    if (!hasAllRequired(choices)) {
      setError(CONSENT_REQUIRED_MESSAGE);
      return;
    }
    prompt.onConfirm(choices);
  };

  return (
    <ModalSheet open={prompt.open} onClose={prompt.onCancel}>
      <Text className="pr-8 text-xl font-black text-neutral-900">Un último paso</Text>
      <Text className="mt-1 text-sm text-neutral-500">Para crear tu cuenta de EcoNeko con Google, acepta lo siguiente.</Text>

      <View className="mt-5 gap-4">
        <ConsentCheckboxes
          value={choices}
          onChange={(next) => {
            setChoices(next);
            if (hasAllRequired(next)) setError(undefined);
          }}
          error={error}
          disabled={prompt.loading}
        />

        {prompt.error && <Banner>{prompt.error}</Banner>}

        <DarkButton onPress={handleConfirm} loading={prompt.loading}>
          {prompt.loading ? 'Creando cuenta...' : 'Aceptar y crear cuenta'}
        </DarkButton>
        <GhostButton onPress={prompt.onCancel} disabled={prompt.loading}>
          Cancelar
        </GhostButton>
      </View>
    </ModalSheet>
  );
}
