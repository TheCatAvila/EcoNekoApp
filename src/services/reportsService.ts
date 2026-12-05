import { request } from '../lib/apiClient';

/*
 * Reportes por correo (ReportsController).
 *
 *   GET    /Reports/me                         → reportes + correos enviados este mes
 *   POST   /Reports                            → crear
 *   PUT    /Reports/{id}                       → editar
 *   PATCH  /Reports/{id}/active  { isActive }  → activar / pausar
 *   DELETE /Reports/{id}
 *   POST   /Reports/{id}/send                  → enviar ahora (409 si se envió hace < 1 min, 403 sin cupo del plan)
 *   GET    /Reports/me/dispatches?take=        → últimos envíos
 *   POST   /Reports/unsubscribe  { token }     → sin login: pausar desde el link del correo
 *
 * Horas y fechas: sendHour es hora de Chile; nextRunAt / lastSentAt / createdAt vienen en UTC;
 * nextPeriod y los periodos de los envíos son días calendario ('YYYY-MM-DD').
 */

export type ReportFrequency = 'daily' | 'weekly' | 'monthly' | 'every_n_days';

export interface ReportSections {
  summary: boolean;
  categories: boolean;
  upcoming: boolean;
  nekoAi: boolean;
}

export interface ReportPeriod {
  from: string;
  to: string;
}

export interface ReportSchedule {
  id: number;
  name: string;
  frequency: ReportFrequency;
  /** 0-23, hora de Chile */
  sendHour: number;
  /** Semanal: 0 = domingo … 6 = sábado */
  weekDay: number | null;
  /** Mensual: día del envío (1-31) */
  dayOfMonth: number | null;
  /** Cada N días */
  intervalDays: number | null;
  /** Cada N días: primer envío 'YYYY-MM-DD' */
  startDate: string | null;
  /** Mensual: día en que parte el periodo (1 = mes calendario) */
  periodStartDay: number | null;
  includeSendDay: boolean;
  sections: ReportSections;
  isActive: boolean;
  /** UTC; null si está pausado */
  nextRunAt: string | null;
  /** Lo que cubrirá el próximo correo */
  nextPeriod: ReportPeriod;
  lastSentAt: string | null;
  createdAt: string;
}

export interface ReportUsage {
  sentThisMonth: number;
  /** Correos al mes según el plan (Gratis 5, Plus 12). null = sin límite (Premium). */
  monthlyLimit: number | null;
  remaining: number | null;
}

export interface ReportsOverview {
  schedules: ReportSchedule[];
  usage: ReportUsage;
  maxSchedules: number;
}

export interface SaveReportPayload {
  name: string;
  frequency: ReportFrequency;
  sendHour: number;
  weekDay: number | null;
  dayOfMonth: number | null;
  intervalDays: number | null;
  startDate: string | null;
  periodStartDay: number | null;
  includeSendDay: boolean;
  sections: ReportSections;
}

export type ReportDispatchStatus = 'sent' | 'failed' | 'skipped';

export interface ReportDispatch {
  id: number;
  reportScheduleId: number | null;
  reportName: string;
  trigger: 'scheduled' | 'manual';
  status: ReportDispatchStatus;
  periodFrom: string;
  periodTo: string;
  includedAiComment: boolean;
  error: string | null;
  createdAt: string;
}

export const getMyReports = () => request<ReportsOverview>('/Reports/me', { auth: true });

export const createReport = (payload: SaveReportPayload) =>
  request<ReportSchedule>('/Reports', { method: 'POST', body: payload, auth: true });

export const updateReport = (id: number, payload: SaveReportPayload) =>
  request<ReportSchedule>(`/Reports/${id}`, { method: 'PUT', body: payload, auth: true });

export const setReportActive = (id: number, isActive: boolean) =>
  request<ReportSchedule>(`/Reports/${id}/active`, { method: 'PATCH', body: { isActive }, auth: true });

export const deleteReport = (id: number) =>
  request<boolean>(`/Reports/${id}`, { method: 'DELETE', auth: true });

export const sendReportNow = (id: number) =>
  request<ReportDispatch>(`/Reports/${id}/send`, { method: 'POST', auth: true });

export const getReportDispatches = (take = 10) =>
  request<ReportDispatch[]>(`/Reports/me/dispatches?take=${take}`, { auth: true });

/** Sin login: el token del link del correo es la llave (solo sirve para pausar ese reporte). */
export const unsubscribeReport = (token: string) =>
  request<{ reportName: string }>('/Reports/unsubscribe', { method: 'POST', body: { token } });
