// src/lib/googleSignIn.ts
import * as GoogleSignInModule from '@react-native-google-signin/google-signin';

/*
 * Ingreso con Google en Android con @react-native-google-signin/google-signin (módulo nativo: requiere build de EAS).
 * Se configura con el client ID WEB (EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID): así el ID token sale con esa audiencia,
 * que es la que ya valida la API (Google:ClientId). Además, en Google Cloud debe existir un client ID de tipo
 * Android con el paquete com.thecatavila.econeko y el SHA-1 de la firma (la de EAS y la de Play App Signing).
 * Solo se pide el ID token: la app nunca recibe la contraseña de Google.
 */

interface GoogleSigninApi {
  configure: (options: Record<string, unknown>) => void;
  hasPlayServices: (options?: Record<string, unknown>) => Promise<boolean>;
  signIn: () => Promise<unknown>;
  signOut: () => Promise<unknown>;
}

const lib = GoogleSignInModule as unknown as {
  GoogleSignin?: GoogleSigninApi;
  statusCodes?: Record<string, string>;
};

const WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

/** false en Expo Go o si falta el client ID en el .env: el botón de Google no se muestra. */
export const isGoogleSignInAvailable = Boolean(lib.GoogleSignin && WEB_CLIENT_ID);

let configured = false;
function ensureConfigured() {
  if (configured || !lib.GoogleSignin) return;
  lib.GoogleSignin.configure({ webClientId: WEB_CLIENT_ID, scopes: ['email', 'profile'] });
  configured = true;
}

type Dict = Record<string, unknown>;
const asDict = (value: unknown): Dict => (value && typeof value === 'object' ? (value as Dict) : {});

/**
 * Abre el selector de cuentas de Google y devuelve el ID token.
 * null si el usuario lo cerró. Lanza Error con un mensaje legible si algo falla.
 */
export async function getGoogleIdToken(): Promise<string | null> {
  if (!lib.GoogleSignin || !WEB_CLIENT_ID) {
    throw new Error('El ingreso con Google no está disponible en esta versión de la app.');
  }
  ensureConfigured();

  try {
    await lib.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Siempre deja elegir cuenta (si no, entra directo con la última usada)
    await lib.GoogleSignin.signOut().catch(() => undefined);

    const response = asDict(await lib.GoogleSignin.signIn());
    // v13+: { type: 'success' | 'cancelled', data: { idToken } }. Versiones anteriores: { idToken }.
    if (response.type === 'cancelled') return null;
    const data = asDict(response.data ?? response);
    const idToken = typeof data.idToken === 'string' ? data.idToken : null;
    if (!idToken) throw new Error('Google no entregó tu identificación. Inténtalo de nuevo.');
    return idToken;
  } catch (err) {
    const code = String(asDict(err).code ?? '');
    const codes = lib.statusCodes ?? {};
    if (code === codes.SIGN_IN_CANCELLED || code === '12501') return null;
    if (code === codes.IN_PROGRESS) return null;
    if (code === codes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error('Necesitas Google Play Services actualizado para entrar con Google.');
    }
    if (err instanceof Error && !code) throw err;
    // Código 10 (DEVELOPER_ERROR): la huella SHA-1 con que se firmó esta versión no está en el client ID Android
    // de Google Cloud (pasa con cada keystore nuevo: EAS, Play App Signing). Se muestra el código para reconocerlo.
    if (__DEV__) console.warn('[EcoNeko] Google Sign-In falló:', code, err);
    throw new Error(`No se pudo iniciar sesión con Google${code ? ` (código ${code})` : ''}. Inténtalo de nuevo.`);
  }
}

/** Al cerrar sesión en EcoNeko también se olvida la cuenta de Google elegida. */
export async function signOutGoogle() {
  if (!lib.GoogleSignin || !configured) return;
  await lib.GoogleSignin.signOut().catch(() => undefined);
}
