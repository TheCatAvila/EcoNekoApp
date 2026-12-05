// Espejan EcoNekoApi.Application.Dtos.Consents

/** Finalidades conocidas. Agrega aquí las nuevas cuando se activen en ConsentCatalog (API). */
export type ConsentPurpose = 'TermsAndPrivacy' | 'Marketing' | 'ModelImprovement';
export type ConsentSource = 'Register' | 'GoogleSignup' | 'PolicyUpdate' | 'Settings';

/** Definición local de un consentimiento a mostrar (src/lib/legal.ts). */
export interface ConsentDefinition {
  purpose: ConsentPurpose;
  required: boolean;
  /** Versión del texto; debe ser la vigente en la API. */
  version: string;
  /** Texto del check. 'terms' = texto especial con links a Términos y Privacidad. */
  label: 'terms' | string;
}

/** Lo que el usuario tiene marcado en pantalla: finalidad → marcado. */
export type ConsentChoices = Partial<Record<ConsentPurpose, boolean>>;

/** ConsentDecisionDto: lo que se envía a la API. */
export interface ConsentDecision {
  purpose: ConsentPurpose;
  granted: boolean;
  version: string;
}

/** ConsentStateDto */
export interface ConsentState {
  purpose: ConsentPurpose;
  required: boolean;
  currentVersion: string;
  granted: boolean;
  version: string | null;
  decidedAt: string | null;
  pending: boolean;
}

export interface ConsentHistoryItem {
  purpose: ConsentPurpose;
  granted: boolean;
  version: string;
  source: ConsentSource;
  createdAt: string;
}

/** GET /consents/me (ConsentStatusDto). */
export interface ConsentStatus {
  requiresAcceptance: boolean;
  consents: ConsentState[];
  history: ConsentHistoryItem[];
}
