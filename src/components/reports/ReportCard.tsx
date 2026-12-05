import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { CalendarClock, Pause, Pencil, Play, Send, Sparkles, Trash2 } from 'lucide-react-native';
import {
  SECTION_OPTIONS,
  describePeriod,
  describeSchedule,
  formatDateTimeChile,
  formatPeriod,
} from '../../lib/reportSchedule';
import type { ReportSchedule } from '../../services/reportsService';
import { colors } from '../ui/theme';

export type ReportCardAction = 'send' | 'toggle' | 'delete';

interface ReportCardProps {
  report: ReportSchedule;
  /** Acción en curso sobre este reporte (muestra el spinner en su botón). */
  busy: ReportCardAction | null;
  onSend: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const FREQUENCY_BADGE: Record<ReportSchedule['frequency'], string> = {
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  every_n_days: 'Personalizado',
};

const SHORT_SECTION_LABEL: Record<string, string> = {
  nekoAi: 'NekoAI',
  summary: 'Resumen',
  categories: 'Categorías',
  upcoming: 'Vencimientos',
};

export default function ReportCard({ report, busy, onSend, onToggle, onEdit, onDelete }: ReportCardProps) {
  const anyBusy = busy !== null;

  return (
    <View
      className={`gap-4 rounded-3xl border bg-white p-5 shadow-sm ${
        report.isActive ? 'border-neutral-100' : 'border-dashed border-neutral-200'
      }`}
    >
      {/* Encabezado */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text numberOfLines={1} className={`font-black ${report.isActive ? 'text-neutral-900' : 'text-neutral-500'}`}>
              {report.name}
            </Text>
            <View className="rounded-md bg-neutral-100 px-2 py-0.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-neutral-600">
                {FREQUENCY_BADGE[report.frequency]}
              </Text>
            </View>
            {!report.isActive && (
              <View className="rounded-md bg-amber-100 px-2 py-0.5">
                <Text className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Pausado</Text>
              </View>
            )}
          </View>
          <Text className="mt-1 text-sm text-neutral-600">{describeSchedule(report)}</Text>
          <Text className="text-xs text-neutral-400">{describePeriod(report)}</Text>
        </View>

        {/* Activar / pausar */}
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: report.isActive }}
          accessibilityLabel={report.isActive ? 'Pausar reporte' : 'Activar reporte'}
          disabled={anyBusy}
          onPress={onToggle}
          hitSlop={8}
          className={`h-6 w-11 justify-center rounded-full px-0.5 ${report.isActive ? 'items-end bg-green-600' : 'items-start bg-neutral-300'} ${
            anyBusy ? 'opacity-50' : ''
          }`}
        >
          <View className="h-5 w-5 items-center justify-center rounded-full bg-white shadow">
            {busy === 'toggle' ? (
              <ActivityIndicator size="small" color={colors.neutral500} />
            ) : report.isActive ? (
              <Play size={10} color={colors.green600} />
            ) : (
              <Pause size={10} color={colors.neutral400} />
            )}
          </View>
        </Pressable>
      </View>

      {/* Próximo envío */}
      <View className="flex-row gap-2 rounded-2xl bg-neutral-50 p-3">
        <View style={{ marginTop: 2 }}>
          <CalendarClock size={16} color={colors.neutral400} />
        </View>
        {report.isActive && report.nextRunAt ? (
          <View className="flex-1">
            <Text className="text-sm text-neutral-600">
              Próximo envío: <Text className="font-bold text-neutral-900">{formatDateTimeChile(report.nextRunAt)}</Text>
            </Text>
            <Text className="text-xs text-neutral-500">Cubrirá {formatPeriod(report.nextPeriod)}</Text>
          </View>
        ) : (
          <View className="flex-1">
            <Text className="text-sm text-neutral-500">Pausado: no se enviará hasta que lo actives.</Text>
            <Text className="text-xs text-neutral-500">"Enviar ahora" cubriría {formatPeriod(report.nextPeriod)}</Text>
          </View>
        )}
      </View>

      {/* Secciones */}
      <View className="flex-row flex-wrap gap-1.5">
        {SECTION_OPTIONS.filter((s) => report.sections[s.key]).map((s) => (
          <View
            key={s.key}
            className={`flex-row items-center gap-1 rounded-lg px-2 py-1 ${s.key === 'nekoAi' ? 'bg-yellow-100' : 'bg-neutral-100'}`}
          >
            {s.key === 'nekoAi' && <Sparkles size={12} color={colors.amber800} />}
            <Text className={`text-[11px] font-bold ${s.key === 'nekoAi' ? 'text-yellow-800' : 'text-neutral-600'}`}>
              {SHORT_SECTION_LABEL[s.key]}
            </Text>
          </View>
        ))}
      </View>

      {/* Acciones */}
      <View className="flex-row items-center justify-between gap-2 border-t border-neutral-100 pt-3">
        <Text className="flex-1 text-[11px] text-neutral-400">
          {report.lastSentAt ? `Último envío: ${formatDateTimeChile(report.lastSentAt)}` : 'Aún no se ha enviado'}
        </Text>
        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={onSend}
            disabled={anyBusy}
            className={`flex-row items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800 ${
              anyBusy ? 'opacity-50' : ''
            }`}
          >
            {busy === 'send' ? <ActivityIndicator size="small" color={colors.white} /> : <Send size={14} color={colors.white} />}
            <Text className="text-xs font-bold text-white">{busy === 'send' ? 'Enviando…' : 'Enviar ahora'}</Text>
          </Pressable>
          <Pressable
            onPress={onEdit}
            disabled={anyBusy}
            accessibilityLabel="Editar reporte"
            hitSlop={4}
            className={`rounded-xl p-2 active:bg-neutral-100 ${anyBusy ? 'opacity-50' : ''}`}
          >
            <Pencil size={16} color={colors.neutral500} />
          </Pressable>
          <Pressable
            onPress={onDelete}
            disabled={anyBusy}
            accessibilityLabel="Eliminar reporte"
            hitSlop={4}
            className={`rounded-xl p-2 active:bg-red-50 ${anyBusy ? 'opacity-50' : ''}`}
          >
            {busy === 'delete' ? <ActivityIndicator size="small" color={colors.neutral400} /> : <Trash2 size={16} color={colors.neutral400} />}
          </Pressable>
        </View>
      </View>
    </View>
  );
}
