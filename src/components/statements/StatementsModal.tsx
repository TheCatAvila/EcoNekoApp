import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, ChevronRight, FileText, FileWarning, PencilLine, Trash2, UploadCloud, X } from 'lucide-react-native';
import { ApiError, getErrorMessage } from '../../lib/apiClient';
import { formatCLP } from '../../lib/currency';
import { formatShortDate, todayISO } from '../../lib/dates';
import {
  analyzeStatement,
  confirmStatement,
  deleteStatement,
  getAccountStatements,
  getStatementDetail,
  pickStatementFile,
  statementPeriodLabel,
  updateStatement,
  type StatementDraft,
  type StatementSummary,
} from '../../services/statementsService';
import { ModalSheet } from '../ui/ModalSheet';
import { NekoIllustration } from '../brand/Brand';
import ConfirmDeleteModal from '../ui/ConfirmDeleteModal';
import { colors } from '../ui/theme';
import StatementEditorModal from './StatementEditorModal';

export interface StatementsAccount {
  id: number;
  name: string;
  bankName?: string | null;
  cards?: { id: number; name: string; lastFourDigits?: string | null }[];
}

interface Props {
  account: StatementsAccount;
  onClose: () => void;
  /** Se llama tras guardar, editar o eliminar (para refrescar cupos/saldos de la pantalla). */
  onChanged?: () => void;
}

type EditorState = { mode: 'new'; draft: StatementDraft } | { mode: 'edit'; draft: StatementDraft; id: number };

const dateLabel = (iso?: string | null) => (iso ? formatShortDate(String(iso).slice(0, 10)) : null);

/** Estados de cuenta de una tarjeta: subir uno nuevo (PDF) y el historial para editar o eliminar. */
export default function StatementsModal({ account, onClose, onChanged }: Props) {
  const [statements, setStatements] = useState<StatementSummary[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Eliminar un estado de cuenta (borra sus movimientos y revierte el cupo)
  const [deleting, setDeleting] = useState<StatementSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadError(null);
      setStatements(await getAccountStatements(account.id));
      setStatus('ready');
    } catch (err) {
      setLoadError(
        err instanceof ApiError && (err.status === 404 || err.status === 405)
          ? 'El historial de estados de cuenta aún no está disponible en el servidor.'
          : getErrorMessage(err, 'No pudimos cargar tus estados de cuenta.'),
      );
      setStatus('error');
    }
  }, [account.id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleClose = () => {
    if (isAnalyzing || isDeleting) return; // no se puede cancelar a mitad de camino
    onClose();
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteStatement(deleting.id);
      setNotice({
        type: 'success',
        text: result?.message?.trim() || `Estado de ${statementPeriodLabel(deleting.detectedMonth, deleting.detectedYear)} eliminado.`,
      });
      setDeleting(null);
      onChanged?.();
      load();
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'No se pudo eliminar el estado de cuenta. Inténtalo nuevamente.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUpload = async () => {
    const file = await pickStatementFile();
    if (!file) return;

    setNotice(null);
    setIsAnalyzing(true);
    try {
      const draft = await analyzeStatement(account.id, file);
      setEditor({ mode: 'new', draft });
    } catch (err) {
      setNotice({ type: 'error', text: getErrorMessage(err, 'Hubo un error al analizar tu estado de cuenta. Inténtalo nuevamente.') });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const openEditor = async (statement: StatementSummary) => {
    setNotice(null);
    setOpeningId(statement.id);
    try {
      const detail = await getStatementDetail(statement.id);
      setEditor({ mode: 'edit', draft: detail, id: statement.id });
    } catch (err) {
      setNotice({ type: 'error', text: getErrorMessage(err, 'No pudimos abrir este estado de cuenta.') });
    } finally {
      setOpeningId(null);
    }
  };

  const handleSave = async (draft: StatementDraft) => {
    if (!editor) return;
    const saved = editor.mode === 'new' ? await confirmStatement(draft) : await updateStatement(editor.id, draft);

    const period = statementPeriodLabel(saved?.detectedMonth ?? draft.detectedMonth, saved?.detectedYear ?? draft.detectedYear);
    const count = saved?.transactionCount ?? draft.transactions.length;
    setNotice({
      type: 'success',
      text:
        editor.mode === 'new'
          ? // El backend avisa si fue historial o si registró cuotas por venir
            saved?.message?.trim()
            ? `${saved.message.trim()} (${count} movimientos)`
            : `Estado de ${period} guardado · ${count} movimientos.`
          : `Estado de ${period} actualizado.`,
    });
    setEditor(null);
    onChanged?.();
    load();
  };

  // Ingresar a mano: el mismo editor que al subir el PDF, pero en blanco
  const openManual = () => {
    setNotice(null);
    const now = new Date();
    setEditor({
      mode: 'new',
      draft: {
        accountId: account.id,
        cardId: null,
        detectedMonth: now.getMonth() + 1,
        detectedYear: now.getFullYear(),
        emissionDate: todayISO(),
        dueDate: '',
        officialTotalBilled: 0,
        transactionsSum: 0,
        discrepancyAmount: 0,
        requiresManualReview: false,
        message: '',
        transactions: [],
      },
    });
  };

  const cardName = (cardId?: number | null) => {
    if (cardId == null) return null;
    const card = account.cards?.find((c) => c.id === cardId);
    if (!card) return null;
    return card.lastFourDigits ? `${card.name} •••• ${card.lastFourDigits}` : card.name;
  };

  // Mientras se edita, el historial se oculta para no apilar dos modales.
  if (editor) {
    return (
      <StatementEditorModal
        mode={editor.mode}
        initialDraft={editor.draft}
        editingId={editor.mode === 'edit' ? editor.id : undefined}
        accountName={account.name}
        existingStatements={statements}
        onCancel={() => setEditor(null)}
        onSubmit={handleSave}
      />
    );
  }

  const years = Array.from(new Set(statements.map((s) => s.detectedYear)));

  return (
    <ModalSheet open onClose={handleClose}>
      <View className="mb-5 flex-row items-center gap-3 pr-10">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-neutral-900">
          <FileText size={20} color={colors.yellow400} />
        </View>
        <View className="flex-1">
          <Text className="text-lg font-bold text-neutral-900">Estados de cuenta</Text>
          <Text numberOfLines={1} className="text-xs text-neutral-500">
            {[account.name, account.bankName].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>

      <View className="gap-5">
        {/* Subir uno nuevo */}
        {isAnalyzing ? (
          <View accessibilityLiveRegion="polite" className="items-center rounded-2xl border border-amber-100 bg-amber-50 p-5">
            <ActivityIndicator color={colors.amber600} />
            <Text className="mt-3 text-sm font-bold text-neutral-900">Analizando tu estado de cuenta…</Text>
            <Text className="mt-1 text-center text-xs text-neutral-500">
              Puede tomar unos minutos. No cierres la app: aún no se guarda nada.
            </Text>
          </View>
        ) : (
          <View className="gap-3">
            <Pressable
              onPress={handleUpload}
              accessibilityRole="button"
              className="flex-row items-center gap-3 rounded-2xl bg-neutral-900 p-4 active:bg-neutral-800"
            >
              <View className="h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                <UploadCloud size={20} color={colors.yellow400} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-white">Subir PDF</Text>
                <Text className="text-xs text-neutral-400">NekoAI lo lee y tú revisas antes de guardar</Text>
              </View>
            </Pressable>
            <Pressable
              onPress={openManual}
              accessibilityRole="button"
              className="flex-row items-center gap-3 rounded-2xl border border-neutral-200 p-4 active:bg-neutral-50"
            >
              <View className="h-10 w-10 items-center justify-center rounded-xl bg-neutral-100">
                <PencilLine size={20} color={colors.neutral600} />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-bold text-neutral-900">Ingresar a mano</Text>
                <Text className="text-xs text-neutral-500">Total, fechas y movimientos</Text>
              </View>
            </Pressable>
          </View>
        )}

        {notice && (
          <View
            className={`flex-row items-start gap-2.5 rounded-xl border px-4 py-3 ${
              notice.type === 'success' ? 'border-green-100 bg-green-50' : 'border-red-100 bg-red-50'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 size={16} color={colors.green600} style={{ marginTop: 1 }} />
            ) : (
              <AlertTriangle size={16} color={colors.red500} style={{ marginTop: 1 }} />
            )}
            <Text className={`flex-1 text-sm ${notice.type === 'success' ? 'text-green-800' : 'text-red-700'}`}>{notice.text}</Text>
            <Pressable onPress={() => setNotice(null)} accessibilityLabel="Cerrar aviso" hitSlop={8}>
              <X size={14} color={colors.neutral500} />
            </Pressable>
          </View>
        )}

        {/* Historial */}
        <View>
          <Text className="mb-2 text-xs font-bold uppercase tracking-wide text-neutral-400">Cargados anteriormente</Text>

          {status === 'loading' ? (
            <View className="items-center py-8">
              <ActivityIndicator color={colors.neutral400} />
            </View>
          ) : status === 'error' ? (
            <View className="items-center rounded-2xl border border-neutral-100 bg-neutral-50 p-5">
              <Text className="mb-2 text-center text-sm text-neutral-500">{loadError}</Text>
              <Pressable onPress={load} hitSlop={8}>
                <Text className="text-sm font-bold text-red-500">Reintentar</Text>
              </Pressable>
            </View>
          ) : statements.length === 0 ? (
            <View className="items-center rounded-2xl border border-neutral-100 bg-neutral-50 p-5">
              <NekoIllustration name="documentos" height={100} />
              <Text className="mt-2 text-center text-sm text-neutral-500">Aún no has subido estados de cuenta para esta cuenta.</Text>
            </View>
          ) : (
            <View className="gap-4">
              {years.map((year) => (
                <View key={year}>
                  {years.length > 1 && <Text className="mb-1.5 px-1 text-[11px] font-bold text-neutral-400">{year}</Text>}
                  <View className="overflow-hidden rounded-2xl border border-neutral-100">
                    {statements
                      .filter((s) => s.detectedYear === year)
                      .map((s, index) => (
                        <StatementRow
                          key={s.id}
                          statement={s}
                          divider={index > 0}
                          cardLabel={cardName(s.cardId)}
                          isOpening={openingId === s.id}
                          disabled={openingId !== null || isAnalyzing || isDeleting}
                          onEdit={() => openEditor(s)}
                          onDelete={() => {
                            setNotice(null);
                            setDeleteError(null);
                            setDeleting(s);
                          }}
                        />
                      ))}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      <ConfirmDeleteModal
        open={deleting !== null}
        title={deleting ? `¿Eliminar el estado de cuenta de ${statementPeriodLabel(deleting.detectedMonth, deleting.detectedYear)}?` : ''}
        description={deleting ? `${account.name} · ${formatCLP(deleting.totalBilled)} facturado` : undefined}
        consequences={[
          'Se borran los movimientos que se crearon con este estado de cuenta, incluidas las cuotas por venir de sus compras en cuotas.',
          'El cupo utilizado de la tarjeta vuelve a como estaba antes de subirlo.',
          'Los pagos de la tarjeta y las compras que ingresaste a mano se conservan.',
          'Después puedes volver a subir el documento si lo necesitas.',
        ]}
        confirmLabel="Eliminar estado de cuenta"
        loading={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onClose={() => setDeleting(null)}
      />
    </ModalSheet>
  );
}

function Badge({ text, box, color, icon }: { text: string; box: string; color: string; icon?: ReactNode }) {
  return (
    <View className={`flex-row items-center gap-1 rounded px-1.5 py-0.5 ${box}`}>
      {icon}
      <Text className={`text-[10px] font-bold uppercase tracking-wider ${color}`}>{text}</Text>
    </View>
  );
}

function StatementRow({
  statement: s,
  divider,
  cardLabel,
  isOpening,
  disabled,
  onEdit,
  onDelete,
}: {
  statement: StatementSummary;
  divider: boolean;
  cardLabel: string | null;
  isOpening: boolean;
  disabled: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const discrepancy = s.transactionsSum != null ? Math.abs(Number(s.totalBilled) - Number(s.transactionsSum)) : 0;
  const emitted = dateLabel(s.emissionDate);
  const due = dateLabel(s.dueDate);
  const details = [
    `${s.transactionCount} ${s.transactionCount === 1 ? 'movimiento' : 'movimientos'}`,
    due ? `Pago ${due}` : emitted ? `Emitido ${emitted}` : null,
    cardLabel,
  ].filter(Boolean);
  const hasBadges = s.requiresManualReview || Math.round(discrepancy) > 0 || s.isPaid != null;
  const period = statementPeriodLabel(s.detectedMonth, s.detectedYear);

  return (
    <View className={`flex-row items-stretch ${divider ? 'border-t border-neutral-100' : ''}`}>
      <Pressable
        onPress={onEdit}
        disabled={disabled}
        accessibilityLabel={`Editar estado de cuenta de ${period}`}
        className="flex-1 flex-row items-center gap-3 py-3 pl-4 pr-2 active:bg-neutral-50"
      >
        <View className="flex-1">
          <View className="flex-row items-start justify-between gap-3">
            <Text className="text-sm font-bold text-neutral-900">{period}</Text>
            <Text className="text-sm font-black text-neutral-900">{formatCLP(s.totalBilled)}</Text>
          </View>
          <Text className="mt-0.5 text-xs text-neutral-500">{details.join(' · ')}</Text>
          {hasBadges && (
            <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
              {s.requiresManualReview && (
                <Badge text="Revisar" box="bg-amber-100" color="text-amber-700" icon={<FileWarning size={12} color={colors.amber700} />} />
              )}
              {Math.round(discrepancy) > 0 && <Badge text={`Dif. ${formatCLP(discrepancy)}`} box="bg-amber-100" color="text-amber-700" />}
              {s.isPaid != null && (
                <Badge
                  text={s.isPaid ? 'Pagado' : 'Por pagar'}
                  box={s.isPaid ? 'bg-green-100' : 'bg-neutral-100'}
                  color={s.isPaid ? 'text-green-700' : 'text-neutral-500'}
                />
              )}
            </View>
          )}
        </View>
        <View className="w-6 items-center">
          {isOpening ? <ActivityIndicator size="small" color={colors.neutral400} /> : <ChevronRight size={16} color={colors.neutral400} />}
        </View>
      </Pressable>
      <Pressable
        onPress={onDelete}
        disabled={disabled}
        accessibilityLabel={`Eliminar estado de cuenta de ${period}`}
        className={`items-center justify-center px-3 active:bg-red-50 ${disabled ? 'opacity-40' : ''}`}
      >
        <Trash2 size={16} color={colors.neutral300} />
      </Pressable>
    </View>
  );
}
