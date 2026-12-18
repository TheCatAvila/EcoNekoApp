import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, PanResponder, Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Minus,
  Repeat,
  Sparkles,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { usePlan, type PurchaseBlock } from '../context/PlanContext';
import {
  callLength,
  formatCredits,
  monthlyEquivalent,
  yearlySavingsPercent,
  type BillingCycle,
  type CreditCosts,
  type FreePlanLimits,
  type Plan,
  type PlanId,
} from '../config/plans';
import { formatCLP } from '../lib/currency';
import { usePlanCatalog } from '../context/PlanCatalogContext';
import { getErrorMessage } from '../lib/apiClient';
import { planOnboardingStorage } from '../lib/storage';
import PlanCard from '../components/plans/PlanCard';
import { BackLink } from '../components/ui/BackLink';
import { PageHeader } from '../components/ui/PageHeader';
import { Screen } from '../components/ui/Screen';
import { confirm } from '../components/ui/feedback';
import { colors } from '../components/ui/theme';

type PaidPlanId = Exclude<Plan['id'], 'free'>;

/** Preguntas frecuentes: los costos y los días de prueba vienen del catálogo vigente (GET /Plans/catalog). */
const buildFaqs = (costs: CreditCosts, trialDays: number, free: FreePlanLimits) => [
  {
    q: '¿Cómo funcionan los créditos?',
    a: `Plus y Premium te dan créditos de NekoAI todos los días. Un mensaje usa ${formatCredits(costs.ChatMessage)}, leer un documento ${formatCredits(costs.DocumentRead)} y cada segundo de llamada lo proporcional a ${formatCredits(costs.VoiceMinute)} por minuto. Se recargan a medianoche y no se acumulan. El resto de EcoNeko no gasta créditos.`,
  },
  {
    q: '¿Qué incluye el plan Gratis?',
    a: `Todas las funciones de EcoNeko y NekoAI con cupos: ${free.messagesPerDay} mensajes o notas de voz al día, ${free.documentsPerWeek} documentos leídos y ${free.callsPerWeek === 1 ? 'una llamada' : `${free.callsPerWeek} llamadas`} de hasta ${callLength(free.callSeconds)} a la semana. Tu primera semana tienes ${free.welcomeDocuments} documentos y una llamada de ${callLength(free.welcomeCallSeconds)} para dejar todo listo.`,
  },
  {
    q: '¿Qué pasa si se me acaban?',
    a: 'NekoAI se pausa hasta la medianoche, pero todo lo demás sigue funcionando: puedes registrar, revisar y confirmar borradores. Si los necesitas antes, puedes mejorar tu plan.',
  },
  {
    q: '¿Cómo se paga?',
    a: `Con una suscripción de Google Play que se cobra sola cada mes o cada año, con el medio de pago de tu cuenta de Google. ${
      trialDays > 0 ? `Tu primera suscripción parte con ${trialDays} días de prueba gratis. ` : ''
    }EcoNeko no ve los datos de tu tarjeta.`,
  },
  {
    q: '¿Puedo cambiar o cancelar mi plan?',
    a: 'Sí, cuando quieras. Para cancelar, abre Suscripciones en Google Play: tu plan sigue hasta el fin del periodo pagado y luego pasas a Gratis con todos tus datos. Si cambias de plan, Google Play ajusta el cobro según el tiempo que te quedaba.',
  },
  {
    q: '¿Qué pasa con mis datos si bajo de plan?',
    a: 'Nada: todas las funciones siguen disponibles en todos los planes. Solo cambia cuánto puedes usar a NekoAI y los correos de reportes al mes.',
  },
];

/** Lo que tienen todos los planes (va una sola vez, bajo las tarjetas). */
const INCLUDED_IN_ALL: { Icon: LucideIcon; label: string }[] = [
  { Icon: Wallet, label: 'Cuentas, tarjetas y cheques ilimitados' },
  { Icon: Sparkles, label: '"Te quedan" y guía de gasto' },
  { Icon: CalendarCheck, label: 'Revisión y cierre del periodo' },
  { Icon: Repeat, label: 'Detección de suscripciones' },
  { Icon: BarChart3, label: 'Historial y gráficos completos' },
];

/**
 * Colores de cada columna de la tabla (igual que la web): Gratis en gris (lo básico), Plus oscuro como su tarjeta
 * y Premium en dorado, con los valores en negrita para que se lea de un vistazo que son mejores.
 * En el celular cada valor va en su propia "baldosa" y el nombre de la fila va arriba, a todo el ancho y sin
 * fondos detrás (antes las franjas de color y el marco de Plus cruzaban el texto de la fila).
 */
const COLUMN = {
  free: {
    head: '',
    name: 'text-neutral-500',
    price: 'text-neutral-400',
    tile: 'bg-neutral-50',
    value: 'text-neutral-500',
    check: 'bg-neutral-200',
    checkIcon: colors.neutral500,
  },
  plus: {
    head: 'bg-neutral-900',
    name: 'text-white',
    price: 'text-yellow-400',
    tile: 'bg-neutral-900',
    value: 'font-black text-white',
    check: 'bg-yellow-400',
    checkIcon: colors.neutral900,
  },
  // Premium: fondo dorado suave y texto oscuro (el naranja/rojo de antes se leía como un error); el dorado queda en los checks
  premium: {
    head: 'bg-yellow-50 border border-yellow-200',
    name: 'text-neko-ink',
    price: 'text-neko-muted',
    tile: 'bg-yellow-50 border border-yellow-200',
    value: 'font-black text-neko-ink',
    check: 'bg-neko-coin',
    checkIcon: colors.neutral900,
  },
} as const;

/** Cómo se ve cada pestaña del selector de planes cuando está elegida. */
const TAB_SELECTED = {
  free: { box: 'bg-white border border-neutral-300', name: 'text-neutral-900', price: 'text-neutral-500' },
  plus: { box: 'bg-neutral-900', name: 'text-white', price: 'text-yellow-400' },
  premium: { box: 'bg-neko-coin', name: 'text-neutral-900', price: 'text-neutral-800' },
} as const;

const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

export default function PlansScreen() {
  const { user } = useAuth();
  const {
    userPlan,
    plan: currentPlan,
    selectFree,
    sync,
    store,
    loadStore,
    offerFor,
    purchase,
    purchaseState,
    clearPurchaseState,
    manageInPlay,
  } = usePlan();
  const params = useLocalSearchParams<{ onboarding?: string }>();
  const { plans, comparisonRows, costs, trialDays: catalogTrialDays, freeLimits } = usePlanCatalog();
  const faqs = buildFaqs(costs, catalogTrialDays, freeLimits);

  // Se fija al entrar: al elegir plan se limpia la marca, pero queremos terminar el flujo igual
  const [isOnboarding, setIsOnboarding] = useState(params.onboarding === '1');
  useEffect(() => {
    if (!user || isOnboarding) return;
    planOnboardingStorage.isPending(user.email).then((pending) => pending && setIsOnboarding(true)).catch(() => undefined);
  }, [user, isOnboarding]);

  const [cycle, setCycle] = useState<BillingCycle>(userPlan?.cycle ?? 'monthly');
  const [buyingPlan, setBuyingPlan] = useState<PaidPlanId | null>(null);
  const [isSavingFree, setIsSavingFree] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Se ve un plan a la vez (antes eran las tres tarjetas una bajo la otra y había que bajar mucho).
  // Parte en Plus (el más elegido), o en Premium si ya lo tienes.
  const [selectedId, setSelectedId] = useState<PlanId>(currentPlan.id === 'premium' ? 'premium' : 'plus');
  useEffect(() => {
    if (currentPlan.id === 'premium') setSelectedId('premium');
  }, [currentPlan.id]);

  // Deslizar la tarjeta a los lados también cambia de plan
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < 60) return;
          setSelectedId((id) => {
            const ids = plans.map((p) => p.id);
            const next = ids.indexOf(id) + (g.dx < 0 ? 1 : -1);
            return ids[Math.min(Math.max(next, 0), ids.length - 1)];
          });
        },
      }),
    [plans],
  );

  useEffect(() => {
    if (userPlan?.cycle) setCycle(userPlan.cycle);
  }, [userPlan?.cycle]);

  // Al entrar (y al volver de Play Store): precios de Google Play y el estado del plan al día
  useFocusEffect(
    useCallback(() => {
      loadStore();
      sync().catch(() => undefined);
    }, [loadStore, sync]),
  );

  // Resultado de la compra (llega por el listener de Play en PlanContext)
  useEffect(() => {
    if (purchaseState.status === 'success') setNotice({ type: 'success', text: purchaseState.message });
    else if (purchaseState.status === 'pending') setNotice({ type: 'info', text: purchaseState.message });
    else if (purchaseState.status === 'error') setNotice({ type: 'error', text: purchaseState.message });

    if (purchaseState.status !== 'purchasing' && purchaseState.status !== 'verifying') setBuyingPlan(null);
  }, [purchaseState]);

  const status = userPlan?.status ?? 'free';
  const provider = userPlan?.provider ?? null;
  const isPaid = currentPlan.id !== 'free';
  /** Cancelado o pausado: sigue con el plan hasta endsAt, pero ya no se renueva. */
  const isEnding = status === 'cancelled' || status === 'paused';
  const busy = purchaseState.status === 'purchasing' || purchaseState.status === 'verifying';

  const goHome = () => router.replace('/dashboard');

  const handleBlock = async (block: PurchaseBlock) => {
    if (block.kind === 'manage_in_play') {
      await manageInPlay();
      return;
    }
    if (block.kind === 'paid_on_web') {
      Alert.alert(
        'Tu plan se paga en la web',
        `Tu plan ${currentPlan.name} lo pagas con Mercado Pago en econeko.cl y se administra allá. ` +
          'Para contratar desde la app, primero cancela esa suscripción en econeko.cl › Planes; ' +
          'después podrás elegir tu plan aquí con Google Play.',
      );
      return;
    }
    Alert.alert('Google Play', block.message);
  };

  const handleBuy = async (plan: PaidPlanId) => {
    setNotice(null);
    clearPurchaseState();
    setBuyingPlan(plan);
    const block = await purchase(plan, cycle);
    if (block) {
      setBuyingPlan(null);
      await handleBlock(block);
    }
  };

  const handleFree = async () => {
    // Plan de Google Play: se cancela en la tienda (EcoNeko no puede hacerlo por ti)
    if (isPaid && provider === 'googleplay' && !isEnding) {
      const ok = await confirm(
        'Cancelar en Google Play',
        `Tu plan ${currentPlan.name} se paga con Google Play. Te llevamos a tus suscripciones para cancelarlo: ` +
          'lo mantienes hasta el fin del periodo pagado y después pasas a Gratis con todos tus datos.',
        { confirmText: 'Abrir Google Play', destructive: false },
      );
      if (ok) await manageInPlay();
      return;
    }

    const isDowngrade = isPaid;
    const until = formatDate(userPlan?.renewsAt);
    if (isDowngrade) {
      const ok = await confirm(
        `¿Cancelar tu plan ${currentPlan.name}?`,
        `No se harán más cobros y ${
          until ? `lo mantienes hasta el ${until}` : 'lo mantienes hasta el fin del periodo pagado'
        }. Después pasas a Gratis con todos tus datos.`,
        { confirmText: 'Cancelar plan' },
      );
      if (!ok) return;
    }

    setIsSavingFree(true);
    setNotice(null);
    try {
      await selectFree();
      if (isOnboarding) {
        goHome();
        return;
      }
      setNotice({
        type: 'success',
        text: isDowngrade ? 'Tu suscripción quedó cancelada. No se harán más cobros.' : 'Listo, ahora estás en el plan Gratis.',
      });
    } catch (err) {
      setNotice({ type: 'error', text: getErrorMessage(err, 'No pudimos cambiar tu plan. Inténtalo nuevamente.') });
    } finally {
      setIsSavingFree(false);
    }
  };

  /** Texto y estado del botón de cada plan según el plan actual. */
  const ctaFor = (plan: Plan): { label: string; disabled: boolean; isCurrent: boolean } => {
    const hasChosen = Boolean(userPlan?.hasChosenPlan);

    if (plan.id === 'free') {
      if (!isPaid) {
        return hasChosen
          ? { label: 'Tu plan actual', disabled: true, isCurrent: true }
          : { label: 'Empezar gratis', disabled: false, isCurrent: false };
      }
      if (isEnding) {
        const endsAt = formatDate(userPlan?.endsAt);
        return { label: endsAt ? `Desde el ${endsAt}` : 'Al terminar tu plan', disabled: true, isCurrent: false };
      }
      return {
        label: provider === 'googleplay' ? 'Cancelar en Google Play' : 'Cancelar y pasar a Gratis',
        disabled: false,
        isCurrent: false,
      };
    }

    // Plan cancelado que sigue vigente: puede volver a suscribirse
    if (plan.id === currentPlan.id && isEnding) {
      return { label: 'Volver a suscribirme', disabled: false, isCurrent: true };
    }

    if (plan.id === currentPlan.id) {
      return userPlan?.cycle === cycle
        ? { label: 'Tu plan actual', disabled: true, isCurrent: true }
        : { label: cycle === 'yearly' ? 'Cambiar a anual' : 'Cambiar a mensual', disabled: false, isCurrent: true };
    }

    const order = plans.findIndex((p) => p.id === plan.id) - plans.findIndex((p) => p.id === currentPlan.id);
    return {
      label:
        order > 0 && isPaid ? `Mejorar a ${plan.name}` : order > 0 ? `Elegir ${plan.name}` : `Cambiar a ${plan.name}`,
      disabled: false,
      isCurrent: false,
    };
  };

  const maxSavings = Math.max(...plans.map(yearlySavingsPercent));

  /** Estado del plan en una frase, para el subtítulo. */
  const planSummary = (() => {
    const name = `EcoNeko ${currentPlan.name}`;
    const storeName = provider === 'googleplay' ? 'Google Play' : 'Mercado Pago';
    switch (status) {
      case 'trial': {
        const trialEnds = formatDate(userPlan?.trialEndsAt);
        return trialEnds
          ? `Estás probando ${name} gratis hasta el ${trialEnds}. Ese día se hace el primer cobro.`
          : `Estás probando ${name} gratis.`;
      }
      case 'active': {
        const renewsAt = formatDate(userPlan?.renewsAt);
        return `Tienes ${name}${renewsAt ? ` · se renueva el ${renewsAt}` : ''}.`;
      }
      case 'past_due':
        return `Tienes ${name}, pero ${storeName} no pudo cobrar la renovación. Revisa tu medio de pago en ${storeName}: se reintentará en los próximos días.`;
      case 'cancelled':
      case 'paused': {
        const endsAt = formatDate(userPlan?.endsAt);
        return `Tu plan ${currentPlan.name} ya no se renueva${endsAt ? ` y termina el ${endsAt}` : ''}. Después pasas a Gratis; no se harán más cobros.`;
      }
      default:
        return 'Estás en el plan Gratis. Mejora tu plan para usar NekoAI todos los días, sin cupos.';
    }
  })();

  return (
    <Screen contentClassName="p-4 gap-6 pb-28">
      {!isOnboarding && <BackLink />}
      {isOnboarding ? (
        <View className="items-center pt-2">
          <View className="mb-4 flex-row items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1">
            <Sparkles size={14} color={colors.amber700} />
            <Text className="text-xs font-bold text-amber-700">Último paso</Text>
          </View>
          <Text className="text-center text-3xl font-black text-neutral-900">
            {user?.firstName ? `${user.firstName}, elige` : 'Elige'} cómo quieres usar EcoNeko
          </Text>
          <Text className="mt-3 text-center text-neutral-500">
            Puedes empezar gratis y mejorar tu plan cuando lo necesites. Sin letra chica.
          </Text>
        </View>
      ) : (
        <PageHeader title="Planes" subtitle={planSummary} />
      )}

      {/* Dónde se paga y se administra */}
      {!isOnboarding && isPaid && provider && (
        <View className="flex-row items-center gap-3 rounded-2xl border border-neutral-100 bg-white p-4">
          <Text className="flex-1 text-sm text-neutral-600">
            {provider === 'googleplay'
              ? 'Tu plan se paga con Google Play. Ahí puedes cancelarlo o cambiar tu medio de pago.'
              : 'Tu plan se paga con Mercado Pago y se administra en econeko.cl.'}
          </Text>
          {provider === 'googleplay' && (
            <Pressable
              onPress={() => manageInPlay()}
              className="flex-row items-center gap-1.5 rounded-xl bg-neutral-900 px-3 py-2 active:bg-neutral-800"
            >
              <ExternalLink size={14} color={colors.white} />
              <Text className="text-xs font-bold text-white">Administrar</Text>
            </Pressable>
          )}
        </View>
      )}

      {notice && (
        <View
          className={`flex-row items-start gap-2.5 rounded-2xl border px-4 py-3 ${
            notice.type === 'success'
              ? 'border-green-100 bg-green-50'
              : notice.type === 'info'
                ? 'border-yellow-100 bg-yellow-50'
                : 'border-red-100 bg-red-50'
          }`}
        >
          <View style={{ marginTop: 2 }}>
            {notice.type === 'success' ? (
              <CheckCircle2 size={16} color={colors.green600} />
            ) : notice.type === 'info' ? (
              <Clock size={16} color={colors.amber600} />
            ) : (
              <AlertTriangle size={16} color={colors.red500} />
            )}
          </View>
          <View className="flex-1 gap-2">
            <Text
              className={`text-sm ${
                notice.type === 'success' ? 'text-green-800' : notice.type === 'info' ? 'text-neutral-800' : 'text-red-700'
              }`}
            >
              {notice.text}
            </Text>
            {isOnboarding && notice.type === 'success' && (
              <Pressable onPress={goHome} className="flex-row items-center gap-1">
                <Text className="text-sm font-bold text-green-800">Ir al inicio</Text>
                <ArrowRight size={14} color={colors.green700} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={() => {
              setNotice(null);
              clearPurchaseState();
            }}
            accessibilityLabel="Cerrar aviso"
            hitSlop={8}
          >
            <X size={14} color={colors.neutral500} />
          </Pressable>
        </View>
      )}

      {/* Mensual / Anual */}
      <View className="items-center">
        <View accessibilityRole="radiogroup" className="flex-row rounded-2xl border border-neutral-100 bg-white p-1 shadow-sm">
          {(['monthly', 'yearly'] as const).map((c) => (
            <Pressable
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ checked: cycle === c }}
              onPress={() => setCycle(c)}
              className={`flex-row items-center gap-2 rounded-xl px-4 py-2 ${cycle === c ? 'bg-neutral-900' : ''}`}
            >
              <Text className={`text-sm font-bold ${cycle === c ? 'text-white' : 'text-neutral-500'}`}>
                {c === 'monthly' ? 'Mensual' : 'Anual'}
              </Text>
              {c === 'yearly' && maxSavings > 0 && (
                <View className={`rounded px-1.5 py-0.5 ${cycle === c ? 'bg-yellow-400' : 'bg-green-100'}`}>
                  <Text className={`text-[10px] font-black ${cycle === c ? 'text-neutral-900' : 'text-green-700'}`}>
                    -{maxSavings}%
                  </Text>
                </View>
              )}
            </Pressable>
          ))}
        </View>
      </View>

      {!!store.error && !store.loading && (
        <Text className="text-center text-xs text-neutral-500">{store.error}</Text>
      )}

      {/* Selector de plan: una tarjeta a la vez */}
      <View accessibilityRole="tablist" className="flex-row gap-1.5 rounded-2xl border border-neutral-100 bg-white p-1.5 shadow-sm">
        {plans.map((p) => {
          const selected = p.id === selectedId;
          const style = TAB_SELECTED[p.id];
          const isMine = p.id === currentPlan.id && Boolean(userPlan?.hasChosenPlan);
          const price = p.monthlyPrice > 0 ? formatCLP(cycle === 'yearly' ? monthlyEquivalent(p, 'yearly') : p.monthlyPrice) : '$0';
          return (
            <Pressable
              key={p.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`${p.name}, ${price} al mes${isMine ? ', tu plan' : ''}`}
              onPress={() => setSelectedId(p.id)}
              className={`flex-1 items-center rounded-xl px-1 py-2.5 ${selected ? style.box : 'active:bg-neutral-50'}`}
            >
              {isMine && <View className="absolute right-2 top-2 h-2 w-2 rounded-full bg-green-500" />}
              <Text className={`text-sm font-black ${selected ? style.name : 'text-neutral-500'}`}>{p.name}</Text>
              <Text className={`text-[11px] font-bold ${selected ? style.price : 'text-neutral-400'}`}>{price}/mes</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Tarjeta del plan elegido */}
      <View className="-mt-2 pt-3" {...swipe.panHandlers}>
        {(() => {
          const plan = plans.find((p) => p.id === selectedId) ?? plans[0];
          const cta = ctaFor(plan);
          const offer = plan.id === 'free' ? null : offerFor(plan.id, cycle);
          // La prueba gratis solo se muestra al contratar por primera vez (no al cambiar de plan)
          const showsTrial = !isPaid && Boolean(userPlan?.isTrialEligible);
          return (
            <PlanCard
              key={plan.id}
              plan={plan}
              cycle={cycle}
              isCurrent={cta.isCurrent}
              ctaLabel={cta.label}
              ctaDisabled={cta.disabled || (busy && buyingPlan !== plan.id)}
              isLoading={plan.id === 'free' ? isSavingFree : buyingPlan === plan.id && busy}
              storePrice={offer?.price}
              trialDays={showsTrial ? offer?.freeTrialDays ?? 0 : 0}
              onSelect={() => (plan.id === 'free' ? handleFree() : handleBuy(plan.id))}
            />
          );
        })()}
        {/* Puntos: en qué plan vas (y que se puede deslizar) */}
        <View className="mt-3 flex-row justify-center gap-1.5">
          {plans.map((p) => (
            <View
              key={p.id}
              className={`h-1.5 rounded-full ${p.id === selectedId ? 'w-5 bg-neutral-900' : 'w-1.5 bg-neutral-300'}`}
            />
          ))}
        </View>
      </View>

      {/* Lo que tienen todos: una sola vez, no repetido en cada tarjeta */}
      <View className="rounded-2xl border border-lime-100 bg-lime-50 px-5 py-4">
        <Text className="mb-2.5 text-xs font-bold uppercase tracking-wider text-neutral-500">Todos los planes incluyen</Text>
        <View className="gap-2">
          {INCLUDED_IN_ALL.map(({ Icon, label }) => (
            <View key={label} className="flex-row items-center gap-2">
              <Icon size={16} color={colors.green600} />
              <Text className="flex-1 text-sm text-neutral-700">{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {isOnboarding && (
        <Pressable onPress={handleFree} disabled={isSavingFree} className="flex-row items-center justify-center gap-1.5 py-2">
          <Text className="text-sm font-bold text-neutral-500">Decidir después y continuar gratis</Text>
          <ArrowRight size={16} color={colors.neutral500} />
        </Pressable>
      )}

      {/* Comparación: cada plan con su color (Gratis gris, Plus oscuro y enmarcado, Premium dorado) */}
      <View className="overflow-hidden rounded-3xl border border-neutral-100 bg-white shadow-sm">
        <View className="border-b border-neutral-100 px-5 py-4">
          <Text className="font-bold text-neutral-900">Compara los planes</Text>
        </View>
        <View className="px-3 pb-3">
          {/* Encabezado: nombre y precio de cada plan */}
          <View className="flex-row gap-1.5 pt-3">
            {plans.map((p) => {
              const col = COLUMN[p.id];
              const isMine = p.id === currentPlan.id && userPlan?.hasChosenPlan;
              return (
                <View key={p.id} className={`flex-1 items-center justify-end rounded-xl px-1 py-2.5 ${col.head}`}>
                  {!!p.highlight && (
                    <View className="mb-1 rounded-full bg-yellow-400 px-1.5 py-0.5">
                      <Text className="text-[8px] font-black uppercase tracking-wider text-neutral-900">{p.highlight}</Text>
                    </View>
                  )}
                  <Text className={`font-black ${col.name}`}>{p.name}</Text>
                  <Text className={`text-[11px] font-bold ${col.price}`}>
                    {p.monthlyPrice > 0 ? `${formatCLP(p.monthlyPrice)}/mes` : '$0'}
                  </Text>
                  {isMine && <Text className="mt-0.5 text-[9px] font-black uppercase tracking-wider text-green-600">Tu plan</Text>}
                </View>
              );
            })}
          </View>
          {comparisonRows.map((row) => (
            <View key={row.label} className="pt-3.5">
              {/* El nombre de la fila va solo, a todo el ancho: nada lo cruza */}
              <Text className="mb-1.5 px-1 text-xs font-semibold text-neutral-500">{row.label}</Text>
              <View className="flex-row gap-1.5">
                {plans.map((p) => {
                  const value = row.value(p);
                  const col = COLUMN[p.id];
                  return (
                    <View key={p.id} className={`min-h-[40px] flex-1 items-center justify-center rounded-xl px-1.5 py-2 ${col.tile}`}>
                      {typeof value === 'boolean' ? (
                        value ? (
                          <View
                            accessibilityLabel="Incluido"
                            className={`h-5 w-5 items-center justify-center rounded-full ${col.check}`}
                          >
                            <Check size={12} color={col.checkIcon} strokeWidth={3} />
                          </View>
                        ) : (
                          <Minus size={16} color={colors.neutral300} accessibilityLabel="No incluido" />
                        )
                      ) : (
                        <Text className={`text-center text-[12px] leading-4 ${col.value}`}>{value}</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Preguntas */}
      <View className="gap-4">
        {faqs.map((f) => (
          <View key={f.q} className="rounded-3xl border border-neutral-100 bg-white p-5">
            <Text className="mb-1.5 text-sm font-bold text-neutral-900">{f.q}</Text>
            <Text className="text-sm text-neutral-500">{f.a}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}
