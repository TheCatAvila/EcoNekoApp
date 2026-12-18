import type { LucideIcon } from 'lucide-react-native';
import { Cat, Crown, Gem } from 'lucide-react-native';

/*
 * Catálogo de planes (dic-2026): todos los planes tienen TODAS las funciones de EcoNeko.
 * Se diferencian solo por:
 *   - Créditos diarios de NekoAI (se recargan a medianoche hora de Chile; no se acumulan). Gratis no usa créditos:
 *     tiene cupos por acción (FreePlanLimits: mensajes al día, documentos y llamadas a la semana).
 *   - Correos de reportes al mes (en Gratis, sin el comentario de NekoAI).
 *
 * Los NÚMEROS (precios, créditos diarios, correos al mes, días de prueba y costo de cada acción) vienen de la API:
 * GET /Plans/catalog (público), que los lee de las tablas de configuración (CAMBIOS_PRICING_CONFIG.md en EcoNekoApi).
 * Se cargan en PlanCatalogProvider (usePlanCatalog). Aquí quedan solo:
 *   - lo de presentación (nombre, frase, ícono, destacado, features no numéricas), y
 *   - FALLBACK_CATALOG: respaldo mientras carga o si la API no responde (mismos valores que PricingDefaults en la API).
 * El saldo real del usuario siempre viene de GET /credits/me y el precio que se cobra lo fija siempre la API.
 *
 * Equivalencias ("hasta unos 20 mensajes…"): solo en la landing y /planes, para comparar planes, siempre calculadas con
 * los créditos diarios y costos del catálogo. Dentro de la app NUNCA se muestran mensajes restantes
 * (ver lib/credits/creditState.ts).
 */

export type PlanId = 'free' | 'plus' | 'premium';
export type BillingCycle = 'monthly' | 'yearly';

export const PLAN_IDS: PlanId[] = ['free', 'plus', 'premium'];

/** Acciones de IA que gastan créditos (mismos nombres que CreditAction en la API). */
export type CreditAction = 'ChatMessage' | 'AudioMessage' | 'DocumentRead' | 'VoiceMinute';

export const CREDIT_ACTIONS: CreditAction[] = ['ChatMessage', 'AudioMessage', 'DocumentRead', 'VoiceMinute'];

/** Costo en créditos de cada acción. */
export type CreditCosts = Record<CreditAction, number>;

export const CREDIT_ACTION_LABELS: Record<CreditAction, { name: string; unit: string }> = {
  ChatMessage: { name: 'Mensaje a NekoAI', unit: 'por mensaje' },
  AudioMessage: { name: 'Nota de voz', unit: 'por nota de voz' },
  DocumentRead: { name: 'Lectura de documento', unit: 'por documento' },
  VoiceMinute: { name: 'Llamada con NekoAI', unit: 'por minuto' },
};

/** Números de un plan según la API (GET /Plans/catalog). */
export interface PlanCatalogEntry {
  id: PlanId;
  name: string;
  /** CLP por mes; null = Gratis. */
  monthlyPrice: number | null;
  /** CLP por año; null = Gratis. */
  yearlyPrice: number | null;
  dailyCredits: number;
  /** null = sin límite. */
  monthlyReportEmails: number | null;
}

/**
 * Cupos del plan Gratis (dic-2026): Gratis no usa créditos, cada acción de IA tiene su límite.
 * Mensajes y notas de voz comparten el cupo diario; documentos y llamadas son por semana. La primera semana de la
 * cuenta (bienvenida) tiene más documentos y una llamada más larga.
 */
export interface FreePlanLimits {
  messagesPerDay: number;
  documentsPerWeek: number;
  callsPerWeek: number;
  /** Duración máxima de cada llamada, en segundos. */
  callSeconds: number;
  welcomeDays: number;
  welcomeDocuments: number;
  welcomeCalls: number;
  welcomeCallSeconds: number;
}

/** GET /Plans/catalog (PlanCatalogDto de la API). */
export interface PlanCatalog {
  currency: string;
  /** Días de prueba gratis de la primera suscripción. */
  trialDays: number;
  creditCosts: CreditCosts;
  plans: PlanCatalogEntry[];
  freeLimits: FreePlanLimits;
}

/**
 * RESPALDO: solo se usa mientras carga GET /Plans/catalog (la primera vez) o si la API no responde.
 * Mismos valores que PricingDefaults en EcoNekoApi. Para cambiar un precio o un límite NO se toca esto:
 * se inserta una fila en la tabla de configuración de la API.
 */
export const FALLBACK_CATALOG: PlanCatalog = {
  currency: 'CLP',
  trialDays: 7,
  creditCosts: {
    ChatMessage: 50,
    AudioMessage: 50,
    DocumentRead: 300,
    VoiceMinute: 400,
  },
  plans: [
    { id: 'free', name: 'Gratis', monthlyPrice: null, yearlyPrice: null, dailyCredits: 1_000, monthlyReportEmails: 2 },
    { id: 'plus', name: 'Plus', monthlyPrice: 2990, yearlyPrice: 29900, dailyCredits: 3_500, monthlyReportEmails: 12 },
    { id: 'premium', name: 'Premium', monthlyPrice: 4990, yearlyPrice: 49900, dailyCredits: 7_000, monthlyReportEmails: null },
  ],
  freeLimits: {
    messagesPerDay: 6,
    documentsPerWeek: 2,
    callsPerWeek: 1,
    callSeconds: 120,
    welcomeDays: 7,
    welcomeDocuments: 5,
    welcomeCalls: 1,
    welcomeCallSeconds: 180,
  },
};

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** CLP por mes (0 = Gratis) */
  monthlyPrice: number;
  /** CLP por año (cobro único anual; 0 = Gratis) */
  yearlyPrice: number;
  highlight?: string;
  Icon: LucideIcon;
  /** Créditos de NekoAI por día. */
  dailyCredits: number;
  /** Correos de reportes al mes. null = sin límite. */
  monthlyReportEmails: number | null;
  /** Solo en Gratis: sus cupos por acción (no usa créditos). */
  freeLimits?: FreePlanLimits;
  /** Lo que se muestra en la tarjeta del plan (texto corrido; la tarjeta usa highlights). */
  features: string[];
  /**
   * Las mismas cuatro filas en todos los planes (mensajes, documentos, llamada, reportes), para que la diferencia se
   * vea de un vistazo. En los pagados son alternativas del mismo saldo de créditos ("hasta ~70… o ~11… o ~8 min").
   */
  highlights: PlanHighlight[];
  /** Extras que solo tiene este plan (ej: comentario de NekoAI en los reportes). */
  perks: string[];
  /** Pagados: cuántas veces más mensajes que Gratis (redondeado). null en Gratis. */
  timesFree: number | null;
}

export type PlanHighlightKey = 'messages' | 'documents' | 'call' | 'reports';

export interface PlanHighlight {
  key: PlanHighlightKey;
  label: string;
  value: string;
}

/** Presentación de cada plan (lo que no es un número de la API). */
const PLAN_PRESENTATION: Record<
  PlanId,
  { tagline: string; highlight?: string; Icon: LucideIcon; extraFeatures?: string[]; perks?: string[] }
> = {
  free: { tagline: 'Para ordenar tus finanzas y conocer a NekoAI.', Icon: Cat },
  plus: {
    tagline: 'Para usar NekoAI todos los días.',
    highlight: 'Más elegido',
    Icon: Gem,
    perks: ['Comentario de NekoAI en tus reportes'],
  },
  premium: {
    tagline: 'El doble de NekoAI y reportes sin límite.',
    Icon: Crown,
    extraFeatures: ['Reportes diarios por correo'],
    perks: ['Reportes diarios con el comentario de NekoAI'],
  },
};

/** Miles con punto, como en Chile (1.000). */
export const formatCredits = (value: number) => Math.max(0, Math.round(value)).toLocaleString('es-CL');

/** Cuántas veces se puede hacer una acción con cierta cantidad de créditos. */
export const actionsFor = (credits: number, action: CreditAction, costs: CreditCosts) =>
  costs[action] > 0 ? Math.floor(credits / costs[action]) : 0;

/** Equivalencias aproximadas y alternativas, ej: "hasta unos 20 mensajes, o 3 documentos, o 2 min de llamada". */
export const creditEquivalents = (credits: number, costs: CreditCosts) =>
  `hasta unos ${actionsFor(credits, 'ChatMessage', costs)} mensajes, o ${actionsFor(credits, 'DocumentRead', costs)} documentos, o ${actionsFor(credits, 'VoiceMinute', costs)} min de llamada`;

const emailsLabel = (emails: number | null) =>
  emails === null ? 'Correos de reportes ilimitados' : `${emails} correos de reportes al mes`;

/** "2 min" / "1 min 30 s". */
export const callLength = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m} min${s > 0 ? ` ${s} s` : ''}` : `${s} s`;
};

/** "1 llamada" / "2 llamadas". */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Las cuatro filas de la tarjeta de Gratis: sus cupos fijos. */
const freeHighlights = (l: FreePlanLimits, emails: number | null): PlanHighlight[] => [
  { key: 'messages', label: 'Mensajes', value: `${l.messagesPerDay} al día` },
  { key: 'documents', label: 'Documentos con IA', value: `${l.documentsPerWeek} a la semana` },
  {
    key: 'call',
    label: 'Llamada',
    value:
      l.callsPerWeek === 1
        ? `${callLength(l.callSeconds)} a la semana`
        : `${l.callsPerWeek} de ${callLength(l.callSeconds)} a la semana`,
  },
  { key: 'reports', label: 'Reportes', value: emails === null ? 'Ilimitados' : `${emails} al mes` },
];

/** Las cuatro filas de un plan pagado: lo que alcanza con sus créditos de cada día (son alternativas). */
const paidHighlights = (dailyCredits: number, emails: number | null, costs: CreditCosts): PlanHighlight[] => [
  { key: 'messages', label: 'Mensajes', value: `hasta ~${actionsFor(dailyCredits, 'ChatMessage', costs)} al día` },
  { key: 'documents', label: 'Documentos con IA', value: `o ~${actionsFor(dailyCredits, 'DocumentRead', costs)} al día` },
  { key: 'call', label: 'Llamada', value: `o ~${actionsFor(dailyCredits, 'VoiceMinute', costs)} min al día` },
  { key: 'reports', label: 'Reportes', value: emails === null ? 'Ilimitados' : `${emails} al mes` },
];

/** Lo que incluye Gratis, dicho en acciones (no en créditos). */
const buildFreeFeatures = (l: FreePlanLimits, emails: number | null) => [
  `${plural(l.messagesPerDay, 'mensaje', 'mensajes')} o notas de voz a NekoAI al día`,
  `${plural(l.documentsPerWeek, 'documento leído', 'documentos leídos')} con IA a la semana`,
  `${plural(l.callsPerWeek, 'llamada', 'llamadas')} con NekoAI a la semana, de hasta ${callLength(l.callSeconds)}`,
  `Tu primera semana: ${plural(l.welcomeDocuments, 'documento', 'documentos')} y una llamada de ${callLength(l.welcomeCallSeconds)}, para dejar todo listo`,
  `${emailsLabel(emails)} (sin el comentario de NekoAI)`,
  'Todas las funciones de EcoNeko',
];

// Los créditos diarios se muestran destacados en la tarjeta (PlanCard); aquí va lo que alcanza a hacer
const buildFeatures = (dailyCredits: number, emails: number | null, costs: CreditCosts, extra: string[] = []) => [
  `Cada día, ${creditEquivalents(dailyCredits, costs)}`,
  emailsLabel(emails),
  'Todas las funciones de EcoNeko',
  ...extra,
];

/** Planes listos para mostrar: presentación local + números del catálogo (en orden Gratis, Plus, Premium). */
export const buildPlans = (catalog: PlanCatalog): Plan[] =>
  PLAN_IDS.map((id) => {
    const entry =
      catalog.plans.find((p) => p.id === id) ?? FALLBACK_CATALOG.plans.find((p) => p.id === id)!;
    const presentation = PLAN_PRESENTATION[id];
    return {
      id,
      name: entry.name,
      tagline: presentation.tagline,
      monthlyPrice: entry.monthlyPrice ?? 0,
      yearlyPrice: entry.yearlyPrice ?? 0,
      highlight: presentation.highlight,
      Icon: presentation.Icon,
      dailyCredits: entry.dailyCredits,
      monthlyReportEmails: entry.monthlyReportEmails,
      freeLimits: id === 'free' ? catalog.freeLimits : undefined,
      highlights:
        id === 'free'
          ? freeHighlights(catalog.freeLimits, entry.monthlyReportEmails)
          : paidHighlights(entry.dailyCredits, entry.monthlyReportEmails, catalog.creditCosts),
      perks: presentation.perks ?? [],
      timesFree:
        id === 'free' || catalog.freeLimits.messagesPerDay <= 0
          ? null
          : Math.round(actionsFor(entry.dailyCredits, 'ChatMessage', catalog.creditCosts) / catalog.freeLimits.messagesPerDay),
      features:
        id === 'free'
          ? buildFreeFeatures(catalog.freeLimits, entry.monthlyReportEmails)
          : buildFeatures(entry.dailyCredits, entry.monthlyReportEmails, catalog.creditCosts, presentation.extraFeatures),
    };
  });

/**
 * Valida y completa lo que llegó de la API: lo que falte o venga mal sale de FALLBACK_CATALOG.
 * Devuelve null si la respuesta no sirve en absoluto.
 */
export const normalizeCatalog = (raw: unknown): PlanCatalog | null => {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<Record<keyof PlanCatalog, unknown>>;
  const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const isPrice = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v) && v > 0);

  const rawCosts = (data.creditCosts && typeof data.creditCosts === 'object' ? data.creditCosts : {}) as Record<string, unknown>;
  const creditCosts = Object.fromEntries(
    CREDIT_ACTIONS.map((a) => {
      const value = rawCosts[a];
      return [a, isCount(value) && value > 0 ? value : FALLBACK_CATALOG.creditCosts[a]];
    }),
  ) as CreditCosts;

  const rawPlans = Array.isArray(data.plans) ? (data.plans as Record<string, unknown>[]) : [];
  if (rawPlans.length === 0) return null;

  const plans = PLAN_IDS.map((id) => {
    const fallback = FALLBACK_CATALOG.plans.find((p) => p.id === id)!;
    const p = rawPlans.find((x) => x && x.id === id);
    if (!p) return fallback;
    return {
      id,
      name: typeof p.name === 'string' && p.name ? p.name : fallback.name,
      monthlyPrice: isPrice(p.monthlyPrice) ? p.monthlyPrice : fallback.monthlyPrice,
      yearlyPrice: isPrice(p.yearlyPrice) ? p.yearlyPrice : fallback.yearlyPrice,
      dailyCredits: isCount(p.dailyCredits) ? p.dailyCredits : fallback.dailyCredits,
      monthlyReportEmails:
        p.monthlyReportEmails === null || isCount(p.monthlyReportEmails) ? (p.monthlyReportEmails as number | null) : fallback.monthlyReportEmails,
    };
  });

  const rawFree = (data.freeLimits && typeof data.freeLimits === 'object' ? data.freeLimits : {}) as Record<string, unknown>;
  const freeLimits = Object.fromEntries(
    (Object.keys(FALLBACK_CATALOG.freeLimits) as (keyof FreePlanLimits)[]).map((k) => [
      k,
      isCount(rawFree[k]) ? rawFree[k] : FALLBACK_CATALOG.freeLimits[k],
    ]),
  ) as unknown as FreePlanLimits;

  return {
    currency: typeof data.currency === 'string' && data.currency ? data.currency : FALLBACK_CATALOG.currency,
    trialDays: isCount(data.trialDays) ? data.trialDays : FALLBACK_CATALOG.trialDays,
    creditCosts,
    plans,
    freeLimits,
  };
};

export const planPrice = (plan: Plan, cycle: BillingCycle) =>
  cycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;

/** Precio mensual equivalente (para mostrar "$2.492/mes" en el plan anual). */
export const monthlyEquivalent = (plan: Plan, cycle: BillingCycle) =>
  cycle === 'monthly' ? plan.monthlyPrice : Math.round(plan.yearlyPrice / 12);

/** % de ahorro del anual vs pagar 12 meses. */
export const yearlySavingsPercent = (plan: Plan) =>
  plan.monthlyPrice > 0 ? Math.round((1 - plan.yearlyPrice / (plan.monthlyPrice * 12)) * 100) : 0;

export type ComparisonRow = { label: string; value: (p: Plan) => string | boolean };

/** Filas de la tabla comparativa (las equivalencias dependen del costo de cada acción). */
export const buildComparisonRows = (costs: CreditCosts): ComparisonRow[] => [
  // Gratis no usa créditos: tiene cupos por acción (se muestran en cada fila)
  { label: 'Créditos de NekoAI por día', value: (p) => (p.freeLimits ? 'Cupos por acción' : formatCredits(p.dailyCredits)) },
  {
    label: 'Mensajes o notas de voz a NekoAI',
    value: (p) =>
      p.freeLimits
        ? `${p.freeLimits.messagesPerDay} al día`
        : `Hasta unos ${actionsFor(p.dailyCredits, 'ChatMessage', costs)} al día`,
  },
  {
    label: 'Documentos leídos con IA',
    value: (p) =>
      p.freeLimits
        ? `${p.freeLimits.documentsPerWeek} a la semana`
        : `Hasta unos ${actionsFor(p.dailyCredits, 'DocumentRead', costs)} al día`,
  },
  {
    label: 'Llamada',
    value: (p) =>
      p.freeLimits
        ? `${p.freeLimits.callsPerWeek} a la semana, de ${callLength(p.freeLimits.callSeconds)}`
        : `Hasta unos ${actionsFor(p.dailyCredits, 'VoiceMinute', costs)} min al día`,
  },
  {
    label: 'Correos de reportes',
    value: (p) => (p.monthlyReportEmails === null ? 'Ilimitados' : `${p.monthlyReportEmails} al mes`),
  },
  { label: 'Comentario de NekoAI en los reportes', value: (p) => !p.freeLimits },
  { label: 'Cuentas, tarjetas, cheques y créditos ilimitados', value: () => true },
  { label: 'Historial y gráficos completos', value: () => true },
];
