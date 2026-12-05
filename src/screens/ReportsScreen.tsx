import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { AlertTriangle, CheckCircle2, Mail, Plus, X } from 'lucide-react-native';
import ReportCard, { type ReportCardAction } from '../components/reports/ReportCard';
import ReportFormModal from '../components/reports/ReportFormModal';
import ReportDispatchHistory from '../components/reports/ReportDispatchHistory';
import { BackLink } from '../components/ui/BackLink';
import { PageHeader } from '../components/ui/PageHeader';
import { ActionButton } from '../components/ui/buttons';
import { Screen } from '../components/ui/Screen';
import { confirm } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../lib/apiClient';
import {
  deleteReport,
  getMyReports,
  getReportDispatches,
  sendReportNow,
  setReportActive,
  type ReportDispatch,
  type ReportSchedule,
  type ReportUsage,
} from '../services/reportsService';

type Notice = { kind: 'success' | 'error'; text: string };

/**
 * Reportes por correo: el usuario programa uno o varios (diario, semanal, mensual o cada N días), elige qué
 * secciones lleva y puede pedir uno al instante. Los correos los envía la API (job de Cloud Scheduler).
 */
export default function ReportsScreen() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportSchedule[]>([]);
  const [usage, setUsage] = useState<ReportUsage | null>(null);
  const [maxSchedules, setMaxSchedules] = useState(10);
  const [dispatches, setDispatches] = useState<ReportDispatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<{ id: number; action: ReportCardAction } | null>(null);
  const [modal, setModal] = useState<{ open: boolean; report: ReportSchedule | null }>({ open: false, report: null });

  const fetchData = useCallback(async () => {
    const [overviewRes, dispatchesRes] = await Promise.allSettled([getMyReports(), getReportDispatches(10)]);

    if (overviewRes.status === 'fulfilled') {
      setReports(overviewRes.value.schedules ?? []);
      setUsage(overviewRes.value.usage ?? null);
      setMaxSchedules(overviewRes.value.maxSchedules || 10);
      setLoadError(null);
    } else {
      setLoadError(getErrorMessage(overviewRes.reason, 'No pudimos cargar tus reportes.'));
    }

    if (dispatchesRes.status === 'fulfilled') setDispatches(dispatchesRes.value ?? []);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const replaceReport = (updated: ReportSchedule) =>
    setReports((list) => {
      const exists = list.some((r) => r.id === updated.id);
      return exists ? list.map((r) => (r.id === updated.id ? updated : r)) : [...list, updated];
    });

  const handleSend = async (report: ReportSchedule) => {
    setBusy({ id: report.id, action: 'send' });
    setNotice(null);
    try {
      await sendReportNow(report.id);
      setNotice({
        kind: 'success',
        text: `Listo, te enviamos "${report.name}"${user?.email ? ` a ${user.email}` : ''}. Puede tardar un par de minutos; si no lo ves, revisa la carpeta de spam.`,
      });
      await fetchData();
    } catch (err) {
      setNotice({ kind: 'error', text: getErrorMessage(err, 'No pudimos enviar el reporte.') });
      // El envío fallido también queda en el historial
      getReportDispatches(10).then(setDispatches).catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleToggle = async (report: ReportSchedule) => {
    setBusy({ id: report.id, action: 'toggle' });
    setNotice(null);
    try {
      replaceReport(await setReportActive(report.id, !report.isActive));
    } catch (err) {
      setNotice({ kind: 'error', text: getErrorMessage(err, 'No se pudo cambiar el estado del reporte.') });
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async (report: ReportSchedule) => {
    const ok = await confirm(
      'Eliminar reporte',
      `¿Eliminar el reporte "${report.name}"? Dejarás de recibirlo. Esta acción no se puede deshacer.`,
      { confirmText: 'Eliminar' },
    );
    if (!ok) return;
    setBusy({ id: report.id, action: 'delete' });
    setNotice(null);
    try {
      await deleteReport(report.id);
      setReports((list) => list.filter((r) => r.id !== report.id));
    } catch (err) {
      setNotice({ kind: 'error', text: getErrorMessage(err, 'No se pudo eliminar el reporte.') });
    } finally {
      setBusy(null);
    }
  };

  const atLimit = reports.length >= maxSchedules;
  const openNew = () => setModal({ open: true, report: null });

  return (
    <Screen
      contentClassName="p-4 gap-6 pb-28"
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        fetchData();
      }}
    >
      <ReportFormModal
        open={modal.open}
        report={modal.report}
        onClose={() => setModal({ open: false, report: null })}
        onSaved={(saved) => {
          const isNew = !modal.report;
          replaceReport(saved);
          setModal({ open: false, report: null });
          setNotice({ kind: 'success', text: isNew ? `Creamos "${saved.name}".` : `Guardamos los cambios de "${saved.name}".` });
        }}
      />

      <BackLink />
      <PageHeader
        title="Reportes"
        subtitle="Recibe en tu correo cómo te fue, con los consejos de NekoAI, cada cuánto tú quieras"
        actions={
          <ActionButton
            onPress={openNew}
            disabled={atLimit || loading}
            icon={<Plus size={16} color={colors.white} />}
            label="Nuevo reporte"
          />
        }
      />
      {atLimit && !loading && (
        <Text className="-mt-4 text-xs text-neutral-400">Puedes tener hasta {maxSchedules} reportes.</Text>
      )}

      {/* Uso del mes: correos de reportes según el plan (Gratis 5, Plus 12, Premium sin límite) */}
      {usage && (
        <View className="gap-2">
          <View className="flex-row items-center gap-2 self-start rounded-xl border border-neutral-100 bg-white px-3 py-2 shadow-sm">
            <Mail size={16} color={colors.neutral400} />
            <Text className="text-sm text-neutral-600">
              <Text className="font-bold text-neutral-900">{usage.sentThisMonth}</Text>
              {usage.monthlyLimit !== null ? ` de ${usage.monthlyLimit}` : ''}{' '}
              {usage.sentThisMonth === 1 ? 'correo de reportes' : 'correos de reportes'} este mes
            </Text>
          </View>
          {!!user?.email && <Text className="text-xs text-neutral-400">Se envían a {user.email}</Text>}
          {usage.monthlyLimit !== null && usage.sentThisMonth >= usage.monthlyLimit && (
            <Text className="text-xs text-red-600">
              Llegaste al límite de tu plan este mes: los reportes se retoman el día 1.{' '}
              <Text className="font-bold underline" onPress={() => router.push('/planes')}>
                Mejorar plan
              </Text>
            </Text>
          )}
        </View>
      )}

      {notice && (
        <View
          accessibilityRole="alert"
          className={`flex-row items-start gap-3 rounded-2xl border p-4 ${
            notice.kind === 'success' ? 'border-green-100 bg-green-50' : 'border-red-100 bg-red-50'
          }`}
        >
          <View style={{ marginTop: 2 }}>
            {notice.kind === 'success' ? (
              <CheckCircle2 size={16} color={colors.green700} />
            ) : (
              <AlertTriangle size={16} color={colors.red700} />
            )}
          </View>
          <Text className={`flex-1 text-sm ${notice.kind === 'success' ? 'text-green-800' : 'text-red-700'}`}>{notice.text}</Text>
          <Pressable onPress={() => setNotice(null)} accessibilityLabel="Cerrar aviso" hitSlop={8}>
            <X size={16} color={colors.neutral500} />
          </Pressable>
        </View>
      )}

      {loadError && (
        <View className="flex-row items-center gap-3 rounded-2xl border border-red-100 bg-red-50 p-4">
          <AlertTriangle size={16} color={colors.red700} />
          <Text className="flex-1 text-sm text-red-700">{loadError}</Text>
          <Pressable onPress={fetchData} hitSlop={8}>
            <Text className="text-sm font-bold text-red-700">Reintentar</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View className="items-center rounded-3xl border border-neutral-100 bg-white p-10">
          <ActivityIndicator color={colors.neutral400} />
        </View>
      ) : reports.length === 0 && !loadError ? (
        <View className="items-center rounded-3xl border border-dashed border-neutral-200 bg-white p-10">
          <View className="mb-4 h-12 w-12 items-center justify-center rounded-2xl bg-yellow-100">
            <Mail size={24} color={colors.amber700} />
          </View>
          <Text className="mb-1 font-bold text-neutral-900">Aún no tienes reportes</Text>
          <Text className="mb-5 text-center text-sm text-neutral-500">
            Programa un resumen diario, semanal o mensual y NekoAI te contará cómo te fue y qué se viene, directo en tu correo.
          </Text>
          <ActionButton onPress={openNew} icon={<Plus size={16} color={colors.white} />} label="Crear mi primer reporte" />
        </View>
      ) : (
        <View className="gap-4">
          {reports.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              busy={busy?.id === report.id ? busy.action : null}
              onSend={() => handleSend(report)}
              onToggle={() => handleToggle(report)}
              onEdit={() => setModal({ open: true, report })}
              onDelete={() => handleDelete(report)}
            />
          ))}
        </View>
      )}

      {!loading && <ReportDispatchHistory dispatches={dispatches} />}
    </Screen>
  );
}
