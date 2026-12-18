import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CalendarClock, Check, Mail } from 'lucide-react-native';
import { ModalSheet } from '../ui/ModalSheet';
import { DarkButton } from '../ui/buttons';
import { DateField, ErrorNote, Field, Input, Label, NumberInput, Select } from '../ui/form';
import { colors } from '../ui/theme';
import { getErrorMessage } from '../../lib/apiClient';
import { usePlan } from '../../context/PlanContext';
import {
  ALL_SECTIONS,
  FREQUENCY_OPTIONS,
  MAX_INTERVAL_DAYS,
  MIN_INTERVAL_DAYS,
  SECTION_OPTIONS,
  WEEK_DAYS,
  defaultReportName,
  describePeriod,
  describeSchedule,
  formatHour,
  todayInChile,
} from '../../lib/reportSchedule';
import {
  createReport,
  updateReport,
  type ReportFrequency,
  type ReportSchedule,
  type SaveReportPayload,
} from '../../services/reportsService';

interface ReportFormModalProps {
  open: boolean;
  /** null = nuevo reporte */
  report: ReportSchedule | null;
  onClose: () => void;
  onSaved: (report: ReportSchedule) => void;
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => ({ value: h, label: formatHour(h) }));
const DAY_OF_MONTH_OPTIONS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: `Día ${i + 1}` }));
/** Inicio de ciclo personalizado: hasta el 28 para que exista en todos los meses. */
const CYCLE_START_OPTIONS = Array.from({ length: 27 }, (_, i) => ({ value: i + 2, label: String(i + 2) }));

const newReportForm = (): SaveReportPayload => ({
  name: defaultReportName('weekly', null),
  frequency: 'weekly',
  sendHour: 9,
  weekDay: 1,
  dayOfMonth: null,
  intervalDays: null,
  startDate: null,
  periodStartDay: null,
  includeSendDay: false,
  sections: { ...ALL_SECTIONS },
});

const formFromReport = (r: ReportSchedule): SaveReportPayload => ({
  name: r.name,
  frequency: r.frequency,
  sendHour: r.sendHour,
  weekDay: r.weekDay,
  dayOfMonth: r.dayOfMonth,
  intervalDays: r.intervalDays,
  startDate: r.startDate,
  periodStartDay: r.periodStartDay,
  includeSendDay: r.includeSendDay,
  sections: { ...r.sections },
});

/** Solo se envían los campos de la periodicidad elegida (el resto va en null). */
const toPayload = (f: SaveReportPayload): SaveReportPayload => ({
  ...f,
  name: f.name.trim(),
  weekDay: f.frequency === 'weekly' ? f.weekDay : null,
  dayOfMonth: f.frequency === 'monthly' ? f.dayOfMonth : null,
  periodStartDay: f.frequency === 'monthly' ? (f.periodStartDay ?? 1) : null,
  intervalDays: f.frequency === 'every_n_days' ? f.intervalDays : null,
  startDate: f.frequency === 'every_n_days' ? f.startDate : null,
});

/** Casilla con título y descripción (las secciones del reporte). */
function OptionRow({
  checked,
  onToggle,
  title,
  description,
  badge,
}: {
  checked: boolean;
  onToggle: () => void;
  title: string;
  description: string;
  badge?: string;
}) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      className="flex-row items-start gap-3 rounded-xl border border-neutral-200 p-3 active:bg-neutral-50"
    >
      <View
        className={`mt-0.5 h-5 w-5 items-center justify-center rounded border ${
          checked ? 'border-neutral-900 bg-neutral-900' : 'border-neutral-300 bg-white'
        }`}
      >
        {checked && <Check size={14} color={colors.white} strokeWidth={3} />}
      </View>
      <View className="flex-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="text-sm font-bold text-neutral-800">{title}</Text>
          {!!badge && (
            <View className="rounded-md bg-yellow-100 px-1.5 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-yellow-800">{badge}</Text>
            </View>
          )}
        </View>
        <Text className="text-xs text-neutral-500">{description}</Text>
      </View>
    </Pressable>
  );
}

/** Botones tipo "pestañas" para elegir una opción. */
function Choice<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-1 rounded-2xl bg-neutral-100 p-1">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            className={`min-w-[45%] flex-1 items-center rounded-xl py-2 ${active ? 'bg-white shadow-sm' : ''}`}
          >
            <Text className={`text-sm font-bold ${active ? 'text-neutral-900' : 'text-neutral-500'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function ReportFormModal({ open, report, onClose, onSaved }: ReportFormModalProps) {
  const [form, setForm] = useState<SaveReportPayload>(newReportForm);
  // Gratis: el reporte va sin el comentario de NekoAI (lo decide la API; aquí solo se explica)
  const { plan } = usePlan();
  const isFreePlan = plan.id === 'free';
  // Mientras el usuario no escriba un nombre propio, el nombre sigue a la periodicidad
  const [nameTouched, setNameTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(report ? formFromReport(report) : newReportForm());
    setNameTouched(Boolean(report));
    setError(null);
  }, [open, report]);

  const set = <K extends keyof SaveReportPayload>(key: K, value: SaveReportPayload[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const changeFrequency = (frequency: ReportFrequency) =>
    setForm((f) => {
      const next: SaveReportPayload = {
        ...f,
        frequency,
        weekDay: f.weekDay ?? 1,
        dayOfMonth: f.dayOfMonth ?? 1,
        periodStartDay: f.periodStartDay ?? 1,
        intervalDays: f.intervalDays ?? 10,
        startDate: f.startDate ?? todayInChile(),
      };
      if (!nameTouched) next.name = defaultReportName(frequency, next.intervalDays);
      return next;
    });

  const changeInterval = (value: number | null) =>
    setForm((f) => ({
      ...f,
      intervalDays: value,
      name: nameTouched ? f.name : defaultReportName('every_n_days', value),
    }));

  /** Al cambiar el inicio del ciclo, si el envío iba el día que cierra el ciclo anterior, lo acompaña. */
  const changeCycleStart = (start: number) =>
    setForm((f) => ({
      ...f,
      periodStartDay: start,
      dayOfMonth: f.dayOfMonth === (f.periodStartDay ?? 1) ? start : f.dayOfMonth,
    }));

  const isCustomCycle = (form.periodStartDay ?? 1) > 1;
  const anySection = Object.values(form.sections).some(Boolean);

  const handleSubmit = async () => {
    setError(null);

    if (!form.name.trim()) return setError('Ponle un nombre al reporte.');
    if (!anySection) return setError('Elige al menos una sección.');
    if (form.frequency === 'every_n_days') {
      const n = form.intervalDays ?? 0;
      if (n < MIN_INTERVAL_DAYS || n > MAX_INTERVAL_DAYS)
        return setError(`El intervalo debe estar entre ${MIN_INTERVAL_DAYS} y ${MAX_INTERVAL_DAYS} días.`);
      if (!form.startDate) return setError('Elige la fecha del primer envío.');
    }

    setSaving(true);
    try {
      const payload = toPayload(form);
      const saved = report ? await updateReport(report.id, payload) : await createReport(payload);
      onSaved(saved);
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el reporte.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet open={open} onClose={onClose}>
      <View className="mb-5 h-12 w-12 items-center justify-center rounded-2xl bg-yellow-100">
        <Mail size={24} color={colors.amber700} />
      </View>
      <Text className="mb-1 text-xl font-bold text-neutral-900">{report ? 'Editar reporte' : 'Nuevo reporte'}</Text>
      <Text className="mb-6 text-sm text-neutral-500">Elige cada cuánto quieres recibirlo y qué quieres ver en tu correo.</Text>

      <View className="gap-5">
        <Field label="Nombre">
          <Input
            maxLength={80}
            value={form.name}
            onChangeText={(text) => {
              setNameTouched(true);
              set('name', text);
            }}
          />
        </Field>

        {/* Periodicidad */}
        <View>
          <Label>Periodicidad</Label>
          <Choice value={form.frequency} options={FREQUENCY_OPTIONS} onChange={changeFrequency} />
        </View>

        {form.frequency === 'weekly' && (
          <View>
            <Label>Día del envío</Label>
            <View className="flex-row gap-1.5">
              {WEEK_DAYS.map((day) => {
                const active = form.weekDay === day.value;
                return (
                  <Pressable
                    key={day.value}
                    accessibilityLabel={day.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => set('weekDay', day.value)}
                    className={`h-10 flex-1 items-center justify-center rounded-xl ${
                      active ? 'bg-neutral-900' : 'border border-neutral-200 bg-neutral-50'
                    }`}
                  >
                    <Text className={`text-sm font-bold ${active ? 'text-white' : 'text-neutral-600'}`}>{day.short}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        {form.frequency === 'monthly' && (
          <>
            <View>
              <Label>Periodo del reporte</Label>
              <Choice
                value={isCustomCycle ? 'custom' : 'calendar'}
                options={[
                  { value: 'calendar', label: 'Mes calendario' },
                  { value: 'custom', label: 'Ciclo personalizado' },
                ]}
                onChange={(v) => {
                  if (v === 'calendar') changeCycleStart(1);
                  else if (!isCustomCycle) changeCycleStart(25);
                }}
              />
              {isCustomCycle && (
                <View className="mt-3 flex-row flex-wrap items-center gap-2">
                  <Text className="text-sm text-neutral-600">Del día</Text>
                  <View className="w-24">
                    <Select
                      value={form.periodStartDay ?? 25}
                      options={CYCLE_START_OPTIONS}
                      onChange={(v) => v !== '' && changeCycleStart(Number(v))}
                    />
                  </View>
                  <Text className="text-sm text-neutral-600">al {(form.periodStartDay ?? 25) - 1} del mes siguiente</Text>
                </View>
              )}
              <Text className="mt-1 text-[11px] text-neutral-400">
                {isCustomCycle
                  ? 'Útil para calzar con tu sueldo o con la facturación de tu tarjeta.'
                  : 'Del 1 al último día de cada mes.'}
              </Text>
            </View>

            <Field label="Día del envío" hint="En meses más cortos se envía el último día.">
              <Select
                value={form.dayOfMonth ?? 1}
                options={DAY_OF_MONTH_OPTIONS}
                onChange={(v) => v !== '' && set('dayOfMonth', Number(v))}
              />
            </Field>
          </>
        )}

        {form.frequency === 'every_n_days' && (
          <View className="flex-row gap-4">
            <Field label="Cada cuántos días" hint={`Entre ${MIN_INTERVAL_DAYS} y ${MAX_INTERVAL_DAYS}`} className="flex-1">
              <NumberInput
                value={form.intervalDays != null ? String(form.intervalDays) : ''}
                onChangeText={(text) => changeInterval(text ? Number(text) : null)}
              />
            </Field>
            <Field label="Primer envío" className="flex-1">
              <DateField
                value={form.startDate ?? ''}
                minDate={report ? undefined : todayInChile()}
                onChange={(iso) => set('startDate', iso || null)}
              />
            </Field>
          </View>
        )}

        <Field label="Hora del envío" hint="Hora de Chile. Llega dentro de los 15 minutos siguientes.">
          <Select value={form.sendHour} options={HOUR_OPTIONS} onChange={(v) => v !== '' && set('sendHour', Number(v))} />
        </Field>

        <OptionRow
          checked={form.includeSendDay}
          onToggle={() => set('includeSendDay', !form.includeSendDay)}
          title="Incluir el día del envío"
          description="Útil si lo recibes de noche: suma los movimientos de ese mismo día."
        />

        {/* Secciones */}
        <View>
          <Label>¿Qué incluye?</Label>
          <View className="gap-2">
            {SECTION_OPTIONS.map((section) => (
              <OptionRow
                key={section.key}
                checked={form.sections[section.key]}
                onToggle={() => set('sections', { ...form.sections, [section.key]: !form.sections[section.key] })}
                title={section.label}
                description={
                  section.key === 'nekoAi' && isFreePlan
                    ? 'En el plan Gratis el reporte llega con tus números, sin el comentario de NekoAI.'
                    : section.description
                }
                badge={section.key === 'nekoAi' ? (isFreePlan ? 'Plus y Premium' : 'Recomendado') : undefined}
              />
            ))}
          </View>
        </View>

        {/* Resumen de lo elegido */}
        <View className="flex-row gap-2 rounded-xl border border-neutral-100 bg-neutral-50 p-3">
          <View style={{ marginTop: 2 }}>
            <CalendarClock size={16} color={colors.neutral400} />
          </View>
          <Text className="flex-1 text-sm text-neutral-600">
            <Text className="font-bold text-neutral-800">{describeSchedule(form)}.</Text> {describePeriod(form)}.
          </Text>
        </View>

        {error && <ErrorNote>{error}</ErrorNote>}

        <DarkButton onPress={handleSubmit} loading={saving} disabled={!anySection}>
          {report ? 'Guardar cambios' : 'Crear reporte'}
        </DarkButton>
      </View>
    </ModalSheet>
  );
}
