import type { LucideIcon } from 'lucide-react-native';
import { Cat, Crown, Gem } from 'lucide-react-native';

/*
 * Catálogo de planes (dic-2026): todos los planes tienen TODAS las funciones de EcoNeko.
 * Se diferencian solo por:
 *   - Créditos diarios de NekoAI (se recargan a medianoche hora de Chile; no se acumulan).
 *   - Correos de reportes al mes.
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

/** GET /Plans/catalog (PlanCatalogDto de la API). */
export interface PlanCatalog {
  currency: string;
  /** Días de prueba gratis de la primera suscripción. */
  trialDays: number;
  creditCosts: CreditCosts;
  plans: PlanCatalogEntry[];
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
    { id: 'free', name: 'Gratis', monthlyPrice: null, yearlyPrice: null, dailyCredits: 1_000, monthlyReportEmails: 5 },
    { id: 'plus', name: 'Plus', monthlyPrice: 2990, yearlyPrice: 29900, dailyCredits: 3_500, monthlyReportEmails: 12 },
    { id: 'premium', name: 'Premium', monthlyPrice: 4990, yearlyPrice: 49900, dailyCredits: 7_000, monthlyReportEmails: null },
  ],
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
  /** Lo que se muestra en la tarjeta del plan */
  features: string[];
}

/** Presentación de cada plan (lo que no es un número de la API). */
const PLAN_PRESENTATION: Record<PlanId, { tagline: string; highlight?: string; Icon: LucideIcon; extraFeatures?: string[] }> = {
  free: { tagline: 'Para ordenar tus finanzas y conocer a NekoAI.', Icon: Cat },
  plus: { tagline: 'Para usar NekoAI todos los días.', highlight: 'Más elegido', Icon: Gem },
  premium: {
    tagline: 'El doble de NekoAI y reportes sin límite.',
    Icon: Crown,
    extraFeatures: ['Reportes diarios por correo'],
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
      features: buildFeatures(entry.dailyCredits, entry.monthlyReportEmails, catalog.creditCosts, presentation.extraFeatures),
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

  return {
    currency: typeof data.currency === 'string' && data.currency ? data.currency : FALLBACK_CATALOG.currency,
    trialDays: isCount(data.trialDays) ? data.trialDays : FALLBACK_CATALOG.trialDays,
    creditCosts,
    plans,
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
  { label: 'Créditos de NekoAI por día', value: (p) => formatCredits(p.dailyCredits) },
  { label: 'Equivale a mensajes a NekoAI', value: (p) => `Hasta unos ${actionsFor(p.dailyCredits, 'ChatMessage', costs)} al día` },
  { label: 'O documentos leídos con IA', value: (p) => `Hasta unos ${actionsFor(p.dailyCredits, 'DocumentRead', costs)} al día` },
  { label: 'O minutos de llamada con NekoAI', value: (p) => `Hasta unos ${actionsFor(p.dailyCredits, 'VoiceMinute', costs)} al día` },
  {
    label: 'Correos de reportes',
    value: (p) => (p.monthlyReportEmails === null ? 'Ilimitados' : `${p.monthlyReportEmails} al mes`),
  },
  { label: 'Cuentas, tarjetas, cheques y créditos ilimitados', value: () => true },
  { label: 'Llamada de voz con NekoAI', value: () => true },
  { label: 'Historial y gráficos completos', value: () => true },
];
