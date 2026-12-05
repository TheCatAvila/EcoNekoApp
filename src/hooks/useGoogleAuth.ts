import { useCallback, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { API_ERROR_CODES, ApiError, getErrorMessage } from '../lib/apiClient';
import { getGoogleIdToken } from '../lib/googleSignIn';
import { hasAllRequired, toConsentDecisions } from '../services/consentService';
import type { ConsentChoices } from '../types/consent';

/** Estado del modal de consentimiento que aparece cuando Google va a crear una cuenta nueva. */
export interface GoogleConsentPrompt {
  open: boolean;
  loading: boolean;
  error: string | null;
  /** Lo que ya traía marcado la pantalla (en Registro), para no pedirlo dos veces. */
  initial: ConsentChoices | null;
  onConfirm: (choices: ConsentChoices) => void;
  onCancel: () => void;
}

interface UseGoogleAuthOptions {
  /**
   * Checks que el usuario ya marcó en la pantalla (Registro). Si incluyen todos los obligatorios,
   * se envían junto al token y la cuenta nueva se crea sin preguntar de nuevo.
   */
  consent?: ConsentChoices | null;
}

/**
 * Lógica del botón de Google en Login y Registro (igual que la web): abre el selector de cuentas y
 * manda el ID token a la API. Al quedar con sesión, el layout de acceso redirige (Planes si la cuenta es nueva). Si la cuenta no existe y falta el consentimiento, la API responde
 * CONSENT_REQUIRED: se guarda el token, se muestran los checks (consentPrompt) y se reintenta con el mismo token.
 */
export function useGoogleAuth({ consent }: UseGoogleAuthOptions = {}) {
  const { loginWithGoogle } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const consentRef = useRef(consent);
  consentRef.current = consent;

  // Token esperando que el usuario acepte los checks (el ID token de Google dura ~1 hora)
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [promptLoading, setPromptLoading] = useState(false);
  const [promptError, setPromptError] = useState<string | null>(null);

  const signIn = useCallback(async () => {
    if (inFlight.current) return; // evita doble envío
    inFlight.current = true;
    setLoading(true);
    setError(null);

    try {
      const idToken = await getGoogleIdToken();
      if (!idToken) return; // cerró el selector

      const choices = consentRef.current;
      const consentToSend = choices && hasAllRequired(choices) ? toConsentDecisions(choices) : undefined;

      try {
        await loginWithGoogle(idToken, consentToSend);
      } catch (err) {
        if (err instanceof ApiError && err.code === API_ERROR_CODES.ConsentRequired) {
          // Cuenta nueva: antes de crearla debe aceptar Términos y Privacidad
          setPromptError(null);
          setPendingToken(idToken);
        } else {
          throw err;
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo iniciar sesión con Google. Inténtalo de nuevo.'));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [loginWithGoogle]);

  const confirmConsent = useCallback(
    async (choices: ConsentChoices) => {
      if (!pendingToken || inFlight.current) return;
      inFlight.current = true;
      setPromptLoading(true);
      setPromptError(null);

      try {
        await loginWithGoogle(pendingToken, toConsentDecisions(choices));
        setPendingToken(null);
      } catch (err) {
        const message = getErrorMessage(err, 'No se pudo crear tu cuenta con Google. Inténtalo de nuevo.');
        // Token vencido o inválido: hay que volver a pulsar el botón de Google
        if (err instanceof ApiError && err.status === 401) {
          setPendingToken(null);
          setError(`${message} Vuelve a tocar el botón de Google.`);
        } else {
          setPromptError(message);
        }
      } finally {
        inFlight.current = false;
        setPromptLoading(false);
      }
    },
    [pendingToken, loginWithGoogle],
  );

  const consentPrompt: GoogleConsentPrompt = {
    open: pendingToken !== null,
    loading: promptLoading,
    error: promptError,
    initial: consentRef.current ?? null,
    onConfirm: confirmConsent,
    onCancel: () => {
      if (promptLoading) return;
      setPendingToken(null);
      setPromptError(null);
    },
  };

  return { signIn, loading, error, setError, consentPrompt };
}
