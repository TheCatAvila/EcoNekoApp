import { formatShortDate } from './dates';
import type { ReportFrequency, ReportPeriod, ReportSections, SaveReportPayload } from '../services/reportsService';

/** Hora oficial de EcoNeko: los reportes se programan en hora de Chile (igual que la API). */
export const REPORT_TIME_ZONE = 'America/Santiago';

/** Lunes primero (como en Chile). value = Date.getDay(): 0 = domingo. */
export const WEEK_DAYS = [
  { value: 1, short: 'L', label: 'lunes' },
  { value: 2, short: 'M', label: 'martes' },
  { value: 3, short: 'M', label: 'miércoles' },
  { value: 4, short: 'J', label: 'jueves' },
  { value: 5, short: 'V', label: 'viernes' },
  { value: 6, short: 'S', label: 'sábado' },
  { value: 0, short: 'D', label: 'domingo' },
] as const;

export const FREQUENCY_OPTIONS: { value: ReportFrequency; label: string }[] = [
  { value: 'daily', label: 'Diario' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensual' },
  { value: 'every_n_days', label: 'Cada N días' },
];

export const SECTION_OPTIONS: { key: keyof ReportSections; label: string; description: string }[] = [
  { key: 'nekoAi', label: 'Comentario de NekoAI', description: 'Lo más importante del periodo y un consejo para el siguiente.' },
  { key: 'summary', label: 'Resumen del periodo', description: 'Ganaste, gastaste y cuánto te sobró, comparado con el periodo anterior, más cuánto te queda hasta tu sueldo.' },
  { key: 'categories', label: 'Gastos por categoría', description: 'En qué se fue tu dinero (con lo sin clasificar) y tus mayores gastos.' },
  { key: 'upcoming', label: 'Próximos vencimientos', description: 'Estados de cuenta, cuotas, cheques, compromisos e ingresos por recibir.' },
];

export const ALL_SECTIONS: ReportSections = { summary: true, categories: true, upcoming: true, nekoAi: true };

export const MIN_INTERVAL_DAYS = 2;
export const MAX_INTERVAL_DAYS = 90;

export const formatHour = (hour: number) => `${String(hour).padStart(2, '0')}:00`;

const weekDayLabel = (value: number | null) => WEEK_DAYS.find((d) => d.value === value)?.label ?? 'día';

/** Nombre sugerido según la periodicidad (se usa mientras el usuario no escriba uno propio). */
export const defaultReportName = (frequency: ReportFrequency, intervalDays: number | null) => {
  switch (frequency) {
    case 'daily':
      return 'Resumen diario';
    case 'weekly':
      return 'Resumen semanal';
    case 'monthly':
      return 'Resumen mensual';
    default:
      return intervalDays ? `Resumen cada ${intervalDays} días` : 'Resumen periódico';
  }
};

type ScheduleShape = Pick<
  SaveReportPayload,
  'frequency' | 'sendHour' | 'weekDay' | 'dayOfMonth' | 'intervalDays' | 'startDate' | 'periodStartDay' | 'includeSendDay'
>;

/** "Cada lunes a las 20:00", "El día 1 de cada mes a las 09:00"… */
export const describeSchedule = (s: ScheduleShape) => {
  const at = `a las ${formatHour(s.sendHour)}`;
  switch (s.frequency) {
    case 'daily':
      return `Todos los días ${at}`;
    case 'weekly':
      return `Cada ${weekDayLabel(s.weekDay)} ${at}`;
    case 'monthly': {
      const day = s.dayOfMonth ?? 1;
      return `El día ${day} de cada mes ${at}${day >= 29 ? ' (o el último día, en meses más cortos)' : ''}`;
    }
    default:
      return `Cada ${s.intervalDays ?? '?'} días ${at}${s.startDate ? `, desde el ${formatShortDate(s.startDate)}` : ''}`;
  }
};

/** Qué días cubre cada correo. */
export const describePeriod = (s: ScheduleShape) => {
  const including = s.includeSendDay;
  switch (s.frequency) {
    case 'daily':
      return including ? 'Cubre el mismo día del envío' : 'Cubre el día anterior';
    case 'weekly':
      return including ? 'Cubre 7 días, incluido el día del envío' : 'Cubre los 7 días anteriores';
    case 'monthly': {
      const start = s.periodStartDay ?? 1;
      if (start === 1) return 'Cubre el último mes calendario cerrado (del 1 al último día)';
      return `Cubre el último ciclo cerrado del ${start} al ${start - 1} del mes siguiente`;
    }
    default:
      return including
        ? `Cubre ${s.intervalDays ?? '?'} días, incluido el día del envío`
        : `Cubre los ${s.intervalDays ?? '?'} días anteriores`;
  }
};

/** "1 – 7 dic" o "3 dic". */
export const formatPeriod = (period: ReportPeriod) =>
  period.from === period.to
    ? formatShortDate(period.from)
    : `${formatShortDate(period.from)} – ${formatShortDate(period.to)}`;

const dateTimeFormatter = new Intl.DateTimeFormat('es-CL', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: REPORT_TIME_ZONE,
});

/** Fecha y hora UTC de la API mostrada en hora de Chile: "lun, 8 dic, 20:00". */
export const formatDateTimeChile = (iso: string) => {
  // La API devuelve UTC con "Z"; si llegara sin zona, se interpreta como UTC
  const value = /[zZ]|[+-]\d{2}:\d{2}$/.test(iso) ? iso : `${iso}Z`;
  return dateTimeFormatter.format(new Date(value));
};

/**
 * Hoy en Chile como 'YYYY-MM-DD'. En Android (Hermes) el formato de "en-CA" depende de la versión de ICU,
 * así que se arma con las partes de la fecha en vez de confiar en el texto formateado.
 */
export const todayInChile = () => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: REPORT_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const iso = `${get('year')}-${get('month')}-${get('day')}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  } catch {
    // Sin soporte de zonas horarias: se usa la fecha del teléfono (casi siempre la misma en Chile)
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const sectionCount = (sections: ReportSections) => Object.values(sections).filter(Boolean).length;
