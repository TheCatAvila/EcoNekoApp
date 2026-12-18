import { request } from '../lib/apiClient';

/**
 * v2 (etapa 5): guía y hábito ("Neko profesor").
 *   GET  /habit                        → primeros pasos, cierre pendiente, revisión semanal y consejos
 *   POST /habit/onboarding/skip        → saltar un paso de los primeros pasos
 *   POST /habit/onboarding/dismiss     → "Saltar guía"
 *   POST /habit/onboarding/restart     → "Ver la guía de nuevo"
 *   GET  /habit/period-close           → lista del cierre del periodo
 *   POST /habit/period-close/skip      → "Ahora no" en un paso del cierre
 *   POST /habit/period-close/complete  → cerrar el periodo
 *   POST /habit/weekly-review/complete → "Listo" en la revisión semanal
 *   PUT  /habit/settings               → día de revisión y recordatorios por correo
 *   POST /habit/tips/dismiss           → ocultar un consejo de Neko
 *   GET  /habit/bank-guides            → guías "¿Dónde encuentro esto?"
 */

export interface OnboardingStep {
  key: 'accounts' | 'income' | 'commitments' | 'document';
  title: string;
  description: string;
  actionLabel: string;
  actionRoute: string;
  done: boolean;
  skipped: boolean;
  optional: boolean;
}

export interface Onboarding {
  steps: OnboardingStep[];
  doneCount: number;
  totalCount: number;
}

export interface PeriodCloseStatus {
  isPending: boolean;
  periodStart?: string | null;
  /** Último día del periodo a cerrar. */
  periodEnd?: string | null;
  doneCount: number;
  totalCount: number;
  lastClosedPeriodEnd?: string | null;
  nextCloseOn: string;
}

export interface WeeklyReviewStatus {
  isDue: boolean;
  lastReviewOn?: string | null;
  nextReviewOn: string;
  /** 0 = domingo … 6 = sábado. */
  reviewDay: number;
  /**
   * ¿Se avisa hoy en la campanita? Solo los primeros días de cada ciclo; isDue sigue en true hasta hacerla (se ve
   * como pendiente en Mi cuenta → Rutina). Sin este campo (API antigua), se usa isDue.
   */
  notify?: boolean;
  frequency?: ReviewFrequency;
}

/** Cada cuánto toca la revisión. */
export type ReviewFrequency = 'weekly' | 'biweekly' | 'monthly' | 'off';

export const REVIEW_FREQUENCY_LABELS: Record<ReviewFrequency, string> = {
  weekly: 'Cada semana',
  biweekly: 'Cada 2 semanas',
  monthly: 'Una vez al mes',
  off: 'Sin recordatorio',
};

export type TipSeverity = 'info' | 'warning' | 'danger' | 'celebrate';
export type TipMood = 'happy' | 'neutral' | 'worried' | 'proud';

export interface NekoTip {
  key: string;
  kind: string;
  severity: TipSeverity;
  /** Ánimo del Maneki Neko (para el asistente en pantalla que viene). */
  mood: TipMood;
  title: string;
  message: string;
  actionLabel?: string | null;
  actionRoute?: string | null;
  accountId?: number | null;
}

export interface HabitSettings {
  weeklyReviewDay: number;
  reviewFrequency?: ReviewFrequency;
  emailReminders: boolean;
  emailVerified: boolean;
}

export interface HabitHome {
  onboarding?: Onboarding | null;
  periodClose: PeriodCloseStatus;
  weeklyReview: WeeklyReviewStatus;
  tips: NekoTip[];
  settings: HabitSettings;
}

export type CloseStepKind = 'salary' | 'statement' | 'balance';
export type GuideTopic = 'balance' | 'cartola' | 'statement';

export interface PeriodCloseStep {
  key: string;
  kind: CloseStepKind;
  title: string;
  why: string;
  howTo: string;
  done: boolean;
  skipped: boolean;
  accountId?: number | null;
  accountName?: string | null;
  bankName?: string | null;
  guideId?: string | null;
  guideTopic?: GuideTopic | null;
  pendingTransactionId?: number | null;
}

export interface PeriodClose {
  status: PeriodCloseStatus;
  steps: PeriodCloseStep[];
  /** true = el resumen a mostrar es el del periodo anterior. */
  summaryIsPrevious: boolean;
}

export interface BankGuideTopic {
  topic: GuideTopic;
  title: string;
  steps: string[];
  tip?: string | null;
}

export interface BankGuide {
  id: string;
  name: string;
  keywords: string[];
  topics: BankGuideTopic[];
}

export const getHabitHome = () => request<HabitHome>('/habit', { auth: true });

const post = (path: string, body?: unknown) =>
  request<boolean>(path, { method: 'POST', auth: true, body });

export const skipOnboardingStep = (key: string) => post('/habit/onboarding/skip', { key });
export const dismissOnboarding = () => post('/habit/onboarding/dismiss');
export const restartOnboarding = () => post('/habit/onboarding/restart');

export const getPeriodClose = () => request<PeriodClose>('/habit/period-close', { auth: true });
export const skipCloseStep = (key: string) => post('/habit/period-close/skip', { key });
export const completePeriodClose = () => post('/habit/period-close/complete');

export const completeWeeklyReview = () => post('/habit/weekly-review/complete');

export const updateHabitSettings = (weeklyReviewDay: number, emailReminders: boolean, reviewFrequency?: ReviewFrequency) =>
  request<HabitSettings>('/habit/settings', {
    method: 'PUT',
    auth: true,
    body: { weeklyReviewDay, emailReminders, reviewFrequency },
  });

export const dismissTip = (key: string) => post('/habit/tips/dismiss', { key });

/* ───────────── Guías por banco (se piden una vez por sesión) ───────────── */

let guidesCache: Promise<BankGuide[]> | null = null;

export const getBankGuides = () => {
  if (!guidesCache) {
    guidesCache = request<BankGuide[]>('/habit/bank-guides', { auth: true }).catch((err) => {
      guidesCache = null;
      throw err;
    });
  }
  return guidesCache;
};

const normalize = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Misma regla que la API: gana la palabra clave más larga que aparezca como palabra completa. */
export const matchBankGuide = (guides: BankGuide[], ...names: (string | null | undefined)[]) => {
  const text = normalize(names.filter(Boolean).join(' '));
  let best: { id: string; length: number } | null = null;
  for (const guide of guides) {
    for (const keyword of guide.keywords) {
      const k = normalize(keyword);
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`).test(text) && (!best || k.length > best.length)) {
        best = { id: guide.id, length: k.length };
      }
    }
  }
  return best?.id ?? 'generic';
};

export const WEEK_DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
