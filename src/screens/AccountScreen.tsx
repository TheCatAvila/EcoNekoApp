import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { BarChart3, BellRing, CalendarCheck, ChevronRight, Crown, FileText, Flag, LogOut, Mail, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { getErrorMessage } from '../lib/apiClient';
import { LEGAL_ROUTES } from '../lib/legal';
import { deleteMyAccount } from '../services/usersService';
import { getHabitHome, type HabitHome } from '../services/habitService';
import { formatGuideDate } from '../services/guideService';
import { openLegalDocument } from '../components/legal/ConsentCheckboxes';
import ConfirmDeleteModal from '../components/ui/ConfirmDeleteModal';
import { Gradient } from '../components/ui/Gradient';
import { BackLink } from '../components/ui/BackLink';
import { PageHeader } from '../components/ui/PageHeader';
import { Screen } from '../components/ui/Screen';
import { brandGradient, colors } from '../components/ui/theme';

function MenuRow({
  icon,
  label,
  detail,
  onPress,
  attention = false,
  last = false,
}: {
  icon: ReactNode;
  label: string;
  detail?: string;
  onPress: () => void;
  /** Punto ámbar: hay algo pendiente aquí (revisión o cierre). */
  attention?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`flex-row items-center gap-3 px-5 py-4 active:bg-neutral-50 ${last ? '' : 'border-b border-neutral-100'}`}
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-neutral-100">{icon}</View>
      <View className="flex-1">
        <Text className="text-sm font-bold text-neutral-900">{label}</Text>
        {!!detail && (
          <Text className={`text-xs ${attention ? 'font-semibold text-amber-700' : 'text-neutral-500'}`}>{detail}</Text>
        )}
      </View>
      {attention && <View className="h-2 w-2 rounded-full bg-amber-500" />}
      <ChevronRight size={16} color={colors.neutral300} />
    </Pressable>
  );
}

/** Textos de la revisión y del cierre (igual que el menú "Rutina" de la web; salen del mismo /habit). */
function routineHints(habit: HabitHome | null) {
  const review = habit?.weeklyReview;
  const close = habit?.periodClose;

  let reviewHint = 'Cuentas al día y lo que viene';
  if (review?.frequency === 'off') reviewHint = 'Cuando tú quieras';
  else if (review?.isDue) reviewHint = review.notify === false ? 'Pendiente' : 'Toca ahora';
  else if (review?.nextReviewOn) reviewHint = `Próxima: ${formatGuideDate(review.nextReviewOn)}`;

  let closeHint = 'Repaso al terminar tu periodo';
  if (close?.isPending) closeHint = `Pendiente · ${close.doneCount}/${close.totalCount} listos`;
  else if (close?.nextCloseOn) closeHint = `Próximo: ${formatGuideDate(close.nextCloseOn)}`;

  return { reviewHint, reviewDue: !!review?.isDue, closeHint, closePending: !!close?.isPending };
}

/**
 * "Mi cuenta" (en la web es el menú del usuario): datos del usuario, plan, Rutina (revisión, cierre del periodo,
 * reportes por correo y recordatorios, que en la web es un grupo del navbar), documentos legales, cerrar sesión y
 * eliminar la cuenta con todos sus datos.
 */
export default function AccountScreen() {
  const { user, logout } = useAuth();
  const { plan, userPlan } = usePlan();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [habit, setHabit] = useState<HabitHome | null>(null);

  // Al volver de la revisión o del cierre, el estado cambia: se pide de nuevo cada vez que se entra
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getHabitHome()
        .then((data) => active && setHabit(data))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  if (!user) return null;

  const fullName = `${user.firstName} ${user.lastName}`.trim();
  const initial = (user.firstName?.[0] ?? user.email?.[0] ?? '?').toUpperCase();
  const isFree = plan.id === 'free';
  const routine = routineHints(habit);
  const paidWith =
    userPlan?.provider === 'googleplay' ? 'Google Play' : userPlan?.provider === 'mercadopago' ? 'Mercado Pago' : null;

  const handleLogout = async () => {
    await logout();
    router.replace('/login');
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteMyAccount(user.id);
      // La cuenta ya no existe: se cierra la sesión local
      await logout();
      router.replace('/login');
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'No se pudo eliminar tu cuenta. Inténtalo nuevamente.'));
      setIsDeleting(false);
    }
  };

  return (
    <Screen contentClassName="p-4 gap-6 pb-28">
      <BackLink />
      <PageHeader title="Mi cuenta" />

      {/* Datos */}
      <View className="flex-row items-center gap-4 rounded-3xl border border-neutral-100 bg-white p-5 shadow-sm">
        <Gradient colors={brandGradient} className="h-14 w-14 rounded-2xl p-0.5">
          <View className="flex-1 items-center justify-center rounded-[14px] bg-white">
            <Text className="text-xl font-black text-neutral-800">{initial}</Text>
          </View>
        </Gradient>
        <View className="flex-1">
          <Text numberOfLines={1} className="text-lg font-bold text-neutral-900">
            {fullName || 'Mi cuenta'}
          </Text>
          <Text numberOfLines={1} className="text-sm text-neutral-500">
            {user.email}
          </Text>
        </View>
      </View>

      {/* Plan */}
      <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
        <MenuRow
          icon={<Crown size={18} color={isFree ? colors.amber600 : colors.yellow400} />}
          label={isFree ? 'Mejorar plan' : `Plan ${plan.name}`}
          detail={isFree ? 'Usa NekoAI todos los días, sin cupos' : paidWith ? `Pagado con ${paidWith}` : undefined}
          onPress={() => router.push('/planes')}
        />
        <MenuRow
          icon={<BarChart3 size={18} color={colors.neutral700} />}
          label="Uso de NekoAI"
          detail={isFree ? 'Tus cupos y en qué usas NekoAI' : 'Tus créditos y en qué los usas'}
          onPress={() => router.push('/uso')}
          last
        />
      </View>

      {/* Rutina: lo que se hace cada cierto tiempo */}
      <View>
        <Text className="mb-2 px-1 text-xs font-bold uppercase tracking-wider text-neutral-400">Rutina</Text>
        <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
          <MenuRow
            icon={<CalendarCheck size={18} color={colors.neutral700} />}
            label="Revisión"
            detail={routine.reviewHint}
            attention={routine.reviewDue}
            onPress={() => router.push('/revision')}
          />
          <MenuRow
            icon={<Flag size={18} color={colors.neutral700} />}
            label="Cierre del periodo"
            detail={routine.closeHint}
            attention={routine.closePending}
            onPress={() => router.push('/cierre')}
          />
          <MenuRow
            icon={<Mail size={18} color={colors.neutral700} />}
            label="Reportes por correo"
            detail="Tu resumen en el correo"
            onPress={() => router.push('/reportes')}
          />
          <MenuRow
            icon={<BellRing size={18} color={colors.neutral700} />}
            label="Recordatorios"
            detail="Cada cuánto revisar y correos"
            onPress={() => router.push({ pathname: '/revision', params: { seccion: 'recordatorios' } })}
            last
          />
        </View>
      </View>

      {/* Legal */}
      <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
        <MenuRow
          icon={<ShieldCheck size={18} color={colors.neutral700} />}
          label="Política de Privacidad"
          detail="Cómo usamos tus datos"
          onPress={() => openLegalDocument(LEGAL_ROUTES.privacy)}
        />
        <MenuRow
          icon={<FileText size={18} color={colors.neutral700} />}
          label="Términos y Condiciones"
          onPress={() => openLegalDocument(LEGAL_ROUTES.terms)}
          last
        />
      </View>

      <Pressable
        onPress={handleLogout}
        accessibilityRole="button"
        className="flex-row items-center justify-center gap-2 rounded-2xl border border-neutral-200 bg-white py-3.5 active:bg-neutral-50"
      >
        <LogOut size={16} color={colors.neutral600} />
        <Text className="text-sm font-bold text-neutral-700">Cerrar sesión</Text>
      </Pressable>

      {/* Zona de peligro */}
      <View className="rounded-2xl border border-red-100 bg-white p-4">
        <Text className="text-sm font-bold text-red-600">Eliminar mi cuenta</Text>
        <Text className="mt-1 text-xs text-neutral-500">
          Borra tu cuenta de EcoNeko y todos tus datos. Si tienes un plan pagado, se cancela.
        </Text>
        <Pressable
          onPress={() => {
            setDeleteError(null);
            setConfirmOpen(true);
          }}
          className="mt-3 flex-row items-center gap-2 self-start rounded-xl border border-red-200 px-4 py-2.5 active:bg-red-50"
        >
          <Trash2 size={16} color={colors.red600} />
          <Text className="text-sm font-bold text-red-600">Eliminar mi cuenta</Text>
        </Pressable>
      </View>

      <ConfirmDeleteModal
        open={confirmOpen}
        title="¿Eliminar tu cuenta de EcoNeko?"
        description={user.email}
        consequences={[
          'Se borran para siempre tus cuentas, tarjetas, movimientos, estados de cuenta, conversaciones con NekoAI y reportes.',
          'Si tienes un plan Plus o Premium, se cancela (en Google Play o Mercado Pago) y no se te cobrará más.',
          'Se cierra tu sesión en este dispositivo.',
          'Esta acción no se puede deshacer.',
        ]}
        confirmLabel="Eliminar mi cuenta"
        loading={isDeleting}
        error={deleteError}
        onConfirm={handleDelete}
        onClose={() => setConfirmOpen(false)}
      />
    </Screen>
  );
}
