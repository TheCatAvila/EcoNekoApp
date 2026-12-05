import { request } from '../lib/apiClient';
import { CONSENT_DEFINITIONS } from '../lib/legal';
import type { ConsentChoices, ConsentDecision, ConsentStatus } from '../types/consent';

/** Checks en pantalla → decisiones para la API (una por cada consentimiento definido, con su versión). */
export const toConsentDecisions = (choices: ConsentChoices): ConsentDecision[] =>
  CONSENT_DEFINITIONS.map((d) => ({ purpose: d.purpose, granted: !!choices[d.purpose], version: d.version }));

/** ¿Están marcados todos los obligatorios? */
export const hasAllRequired = (choices: ConsentChoices): boolean =>
  CONSENT_DEFINITIONS.every((d) => !d.required || !!choices[d.purpose]);

/** Todos desmarcados (el consentimiento nunca viene marcado por defecto). */
export const emptyConsentChoices = (): ConsentChoices => ({});

export const consentService = {
  /** Estado de cada consentimiento (¿falta aceptar algo?) e historial. */
  getMine: () => request<ConsentStatus>('/consents/me', { auth: true }),

  /** Guarda decisiones de una cuenta existente (aceptar versión nueva, otorgar o retirar opcionales). */
  save: (consents: ConsentDecision[]) =>
    request<ConsentStatus>('/consents', { method: 'PUT', body: { consents }, auth: true }),
};
