import type { LucideIcon } from 'lucide-react-native';
import { Cat, Crown, Gem } from 'lucide-react-native';

/*
 * Catálogo de planes (dic-2026): todos los planes tienen TODAS las funciones de EcoNeko.
 * Se diferencian solo por:
 *   - Créditos diarios de NekoAI (se recargan a medianoche hora de Chile; no se acumulan).
 *   - Correos de reportes al mes.
 *
 * Mantener alineado con EcoNekoApi:
 *   - Precios: PlanCatalog.Price
 *   - dailyCredits, monthlyReportEmails y CREDIT_COSTS: CreditCatalog
 * (el saldo real del usuario siempre viene de GET /credits/me).
 */

export type PlanId = 'free' | 'plus' | 'premium';
export type BillingCycle = 'monthly' | 'yearly';

/** Acciones de IA que gastan créditos (mismos nombres que CreditAction en la API). */
export type CreditAction = 'ChatMessage' | 'AudioMessage' | 'DocumentRead' | 'VoiceMinute';

/** Costo de cada acción en créditos (CreditCatalog.Cost). */
export const CREDIT_COSTS: Record<CreditAction, number> = {
  ChatMessage: 100,
  AudioMessage: 100,
  DocumentRead: 300,
  VoiceMinute: 400,
};

export const CREDIT_ACTION_LABELS: Record<CreditAction, { singular: string; plural: string; unit: string }> = {
  ChatMessage: { singular: 'mensaje a NekoAI', plural: 'mensajes a NekoAI', unit: 'por mensaje' },
  AudioMessage: { singular: 'nota de voz', plural: 'notas de voz', unit: 'por nota de voz' },
  DocumentRead: { singular: 'documento leído con IA', plural: 'documentos leídos con IA', unit: 'por documento' },
  VoiceMinute: { singular: 'minuto de llamada', plural: 'minutos de llamada', unit: 'por minuto' },
};

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** CLP por mes */
  monthlyPrice: number;
  /** CLP por año (cobro único anual) */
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

/** Miles con punto, como en Chile (1.000). */
export const formatCredits = (value: number) => Math.max(0, Math.round(value)).toLocaleString('es-CL');

/** Cuántas veces se puede hacer una acción con cierta cantidad de créditos. */
export const actionsFor = (credits: number, action: CreditAction) => Math.floor(credits / CREDIT_COSTS[action]);

/** Texto de equivalencias, ej: "10 mensajes, 3 documentos o 2 min de llamada". */
export const creditEquivalents = (credits: number) =>
  `${actionsFor(credits, 'ChatMessage')} mensajes, ${actionsFor(credits, 'DocumentRead')} documentos o ${actionsFor(credits, 'VoiceMinute')} min de llamada`;

const emailsLabel = (emails: number | null) =>
  emails === null ? 'Correos de reportes ilimitados' : `${emails} correos de reportes al mes`;

// Los créditos diarios se muestran destacados en la tarjeta (PlanCard); aquí va lo que alcanza a hacer
const buildFeatures = (dailyCredits: number, emails: number | null, extra: string[] = []) => [
  `Cada día: ${creditEquivalents(dailyCredits)}`,
  emailsLabel(emails),
  'Todas las funciones de EcoNeko',
  ...extra,
];

const FREE_CREDITS = 1_000;
const PLUS_CREDITS = 3_500;
const PREMIUM_CREDITS = 7_000;

export const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Gratis',
    tagline: 'Para ordenar tus finanzas y conocer a NekoAI.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    Icon: Cat,
    dailyCredits: FREE_CREDITS,
    monthlyReportEmails: 5,
    features: buildFeatures(FREE_CREDITS, 5),
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'Para usar NekoAI todos los días.',
    monthlyPrice: 2990,
    yearlyPrice: 29900,
    highlight: 'Más elegido',
    Icon: Gem,
    dailyCredits: PLUS_CREDITS,
    monthlyReportEmails: 12,
    features: buildFeatures(PLUS_CREDITS, 12),
  },
  {
    id: 'premium',
    name: 'Premium',
    tagline: 'El doble de NekoAI y reportes sin límite.',
    monthlyPrice: 4990,
    yearlyPrice: 49900,
    Icon: Crown,
    dailyCredits: PREMIUM_CREDITS,
    monthlyReportEmails: null,
    features: buildFeatures(PREMIUM_CREDITS, null, ['Reportes diarios por correo']),
  },
];

export const getPlan = (id: PlanId) => PLANS.find((p) => p.id === id) ?? PLANS[0];

export const planPrice = (plan: Plan, cycle: BillingCycle) =>
  cycle === 'monthly' ? plan.monthlyPrice : plan.yearlyPrice;

/** Precio mensual equivalente (para mostrar "$2.492/mes" en el plan anual). */
export const monthlyEquivalent = (plan: Plan, cycle: BillingCycle) =>
  cycle === 'monthly' ? plan.monthlyPrice : Math.round(plan.yearlyPrice / 12);

/** % de ahorro del anual vs pagar 12 meses. */
export const yearlySavingsPercent = (plan: Plan) =>
  plan.monthlyPrice > 0 ? Math.round((1 - plan.yearlyPrice / (plan.monthlyPrice * 12)) * 100) : 0;

/** Filas de la tabla comparativa. */
export const COMPARISON_ROWS: { label: string; value: (p: Plan) => string | boolean }[] = [
  { label: 'Créditos de NekoAI por día', value: (p) => formatCredits(p.dailyCredits) },
  { label: 'Equivale a mensajes a NekoAI', value: (p) => `${actionsFor(p.dailyCredits, 'ChatMessage')} al día` },
  { label: 'O documentos leídos con IA', value: (p) => `${actionsFor(p.dailyCredits, 'DocumentRead')} al día` },
  { label: 'O minutos de llamada con NekoAI', value: (p) => `${actionsFor(p.dailyCredits, 'VoiceMinute')} al día` },
  {
    label: 'Correos de reportes',
    value: (p) => (p.monthlyReportEmails === null ? 'Ilimitados' : `${p.monthlyReportEmails} al mes`),
  },
  { label: 'Cuentas, tarjetas, cheques y créditos ilimitados', value: () => true },
  { label: 'Llamada de voz con NekoAI', value: () => true },
  { label: 'Historial y gráficos completos', value: () => true },
];
