// src/lib/legal.ts
// Datos legales de EcoNeko: los usan la Política de Privacidad, los Términos y los checks de consentimiento.

import type { ConsentDefinition } from '../types/consent';

/**
 * Versión vigente de los Términos y la Política de Privacidad (AAAA-MM-DD).
 * DEBE coincidir con ConsentCatalog.TermsVersion en EcoNekoApi: la API rechaza otra versión.
 * Si cambias el fondo de /privacidad o /terminos, sube ambas a la vez: los usuarios que aceptaron
 * la anterior verán el aviso para aceptar la nueva al entrar a la app.
 */
export const POLICY_VERSION = '2026-12-03';

/** Fecha legible de la versión vigente (para mostrar en las páginas legales). */
export const POLICY_DATE_LABEL = '3 de diciembre de 2026';

/**
 * Consentimientos que se le piden al usuario, en el orden en que se muestran.
 * Espeja ConsentCatalog.Active de EcoNekoApi (mismo `purpose`, `required` y `version`).
 *
 * Para agregar uno (ej: marketing o lo que pida la Ley 21.719): actívalo en el catálogo de la API y
 * agrégalo aquí con su texto en `label`. Registro, Google y el aviso de re-aceptación lo muestran solos.
 */
export const CONSENT_DEFINITIONS: ConsentDefinition[] = [
  {
    purpose: 'TermsAndPrivacy',
    required: true,
    version: POLICY_VERSION,
    label: 'terms', // texto con links, ver ConsentCheckboxes
  },
  // {
  //   purpose: 'Marketing',
  //   required: false,
  //   version: 'AAAA-MM-DD',
  //   label: 'Quiero recibir novedades y promociones de EcoNeko por correo.',
  // },
];

/**
 * Responsable de los datos (quien decide para qué y cómo se usan).
 * TODO antes de producción: completa con la persona natural o empresa real que opera EcoNeko
 * y crea el buzón de privacidad. Si `rut` o `address` quedan en null, no se muestran.
 */
export const LEGAL_OWNER = {
  name: 'EcoNeko',
  rut: null as string | null,
  address: null as string | null,
  city: 'Santiago, Chile',
  privacyEmail: 'privacidad@econeko.cl',
  supportEmail: 'contacto@econeko.cl',
  website: 'https://econeko.cl',
};

/** Rutas públicas de los documentos legales. */
export const LEGAL_ROUTES = {
  privacy: '/privacidad',
  terms: '/terminos',
} as const;
