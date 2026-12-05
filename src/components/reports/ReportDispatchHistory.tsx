import { Text, View } from 'react-native';
import { CheckCircle2, CircleSlash, History, Sparkles, XCircle } from 'lucide-react-native';
import { formatDateTimeChile, formatPeriod } from '../../lib/reportSchedule';
import type { ReportDispatch, ReportDispatchStatus } from '../../services/reportsService';
import { colors } from '../ui/theme';

const STATUS: Record<ReportDispatchStatus, { label: string; box: string; text: string; color: string; Icon: typeof CheckCircle2 }> = {
  sent: { label: 'Enviado', box: 'bg-green-100', text: 'text-green-700', color: colors.green700, Icon: CheckCircle2 },
  failed: { label: 'Falló', box: 'bg-red-100', text: 'text-red-700', color: colors.red700, Icon: XCircle },
  skipped: { label: 'Omitido', box: 'bg-neutral-200', text: 'text-neutral-600', color: colors.neutral600, Icon: CircleSlash },
};

/** Últimos correos de reportes (programados y "Enviar ahora"). */
export default function ReportDispatchHistory({ dispatches }: { dispatches: ReportDispatch[] }) {
  return (
    <View className="rounded-3xl border border-neutral-100 bg-white shadow-sm">
      <View className="flex-row items-center gap-2 px-5 pb-3 pt-5">
        <History size={16} color={colors.neutral400} />
        <Text className="font-black text-neutral-900">Últimos envíos</Text>
      </View>

      {dispatches.length === 0 ? (
        <Text className="px-5 pb-5 text-sm text-neutral-500">
          Aquí verás cada correo que te enviemos. Prueba con "Enviar ahora" en cualquiera de tus reportes.
        </Text>
      ) : (
        dispatches.map((d, index) => {
          const status = STATUS[d.status] ?? STATUS.failed;
          const { Icon } = status;
          return (
            <View key={d.id} className={`gap-1 px-5 py-3 ${index > 0 ? 'border-t border-neutral-100' : ''}`}>
              <View className="flex-row items-start gap-3">
                <Text numberOfLines={1} className="flex-1 text-sm font-bold text-neutral-900">
                  {d.reportName}
                  <Text className="font-normal text-neutral-500"> · {formatPeriod({ from: d.periodFrom, to: d.periodTo })}</Text>
                </Text>
                <View className={`flex-row items-center gap-1 rounded-lg px-2 py-1 ${status.box}`}>
                  <Icon size={14} color={status.color} />
                  <Text className={`text-[11px] font-bold ${status.text}`}>{status.label}</Text>
                </View>
              </View>
              <View className="flex-row flex-wrap items-center">
                <Text className="text-xs text-neutral-500">
                  {formatDateTimeChile(d.createdAt)} · {d.trigger === 'manual' ? 'Enviado a mano' : 'Programado'}
                </Text>
                {d.status === 'sent' && d.includedAiComment && (
                  <View className="ml-1 flex-row items-center gap-0.5">
                    <Text className="text-xs text-yellow-700">·</Text>
                    <Sparkles size={12} color={colors.amber700} />
                    <Text className="text-xs text-yellow-700">con NekoAI</Text>
                  </View>
                )}
              </View>
              {d.status !== 'sent' && !!d.error && <Text className="mt-0.5 text-xs text-neutral-500">{d.error}</Text>}
            </View>
          );
        })
      )}
    </View>
  );
}
