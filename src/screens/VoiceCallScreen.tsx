import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { AlertCircle, CheckCircle2, Crown, Hourglass, Landmark, Mic, MicOff, Moon, Phone, PhoneOff, Sparkles } from 'lucide-react-native';
import { router } from 'expo-router';
import { useVoiceCall, type VoiceCallStatus, type VoiceCallSummary } from '../hooks/useVoiceCall';
import { VOICE_CALL_ENDED_EVENT, toolStatusLabel } from '../services/voiceService';
import { emitAppEvent } from '../lib/events';
import { notifyDraftsChanged, type AiDraft } from '../services/aiDraftsService';
import DraftCard from '../components/ai/DraftCard';
import { markDraftsInboxShown } from '../components/ai/DraftsInbox';
import { Gradient } from '../components/ui/Gradient';
import { ModalSheet } from '../components/ui/ModalSheet';
import AiUiCards from '../components/ai/AiUiCards';
import { NekoFace, NekoIllustration } from '../components/brand/Brand';
import { brandGradient, colors } from '../components/ui/theme';
import { usePlanCatalog } from '../context/PlanCatalogContext';
import { CREDIT_ACTIONS, type CreditCosts } from '../config/plans';
import { getMyCredits, type CreditBalance } from '../services/creditsService';
import {
  actionBlockedText,
  freeBlockedText,
  freeCallLabel,
  freeUpgradeText,
  resetTimeLabel,
  upgradeMessage,
  voiceMinutesFor,
  voiceMinutesLabel,
} from '../lib/credits/creditState';

interface Props {
  /** Cierra la pantalla (volver a la app). */
  onClose: () => void;
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const STATUS_TEXT: Record<VoiceCallStatus, string> = {
  idle: 'Llamando a NekoAI…',
  connecting: 'Llamando a NekoAI…',
  listening: 'Te escucho…',
  thinking: 'Revisando tus números…',
  speaking: 'NekoAI está hablando',
  ending: 'Cortando…',
  ended: 'Llamada terminada',
  error: 'No se pudo completar la llamada',
};

/**
 * Créditos para la llamada. Esta pantalla vive fuera de las pestañas (la abren el widget y el atajo del ícono),
 * sin CreditsProvider: pide el saldo una vez al abrir. La llamada no lo espera: si no alcanzan, la API la rechaza
 * y se muestra CallCreditsBlocked.
 */
function useCallCredits() {
  const { costs: catalogCosts, getPlan } = usePlanCatalog();
  const [balance, setBalance] = useState<CreditBalance | null>(null);

  useEffect(() => {
    let active = true;
    getMyCredits()
      .then((b) => active && setBalance(b))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const costs = Object.fromEntries(
    CREDIT_ACTIONS.map((a) => [a, balance?.costs?.[a] ?? catalogCosts[a]]),
  ) as CreditCosts;
  const resetTime = balance ? resetTimeLabel(balance.resetsAt) : '00:00';
  // Gratis no usa créditos: tiene una llamada corta por semana (la API decide igual)
  const free = balance?.free ?? null;
  const voiceMinutes = free
    ? free.calls.remaining > 0
      ? Math.max(1, Math.floor(free.callSeconds / 60))
      : 0
    : balance
      ? voiceMinutesFor(balance, costs)
      : null;
  const nextPlanName = balance?.nextPlan ? getPlan(balance.nextPlan.planId).name : null;
  return {
    balance,
    free,
    /** Minutos de llamada que alcanzan (null mientras carga). */
    voiceMinutes,
    /** "Te alcanza para unos 5 minutos" / "Tu llamada de esta semana dura hasta 2 min". */
    voiceLabel: free
      ? free.calls.remaining > 0
        ? freeCallLabel(free)
        : null
      : voiceMinutes
        ? voiceMinutesLabel(voiceMinutes)
        : null,
    upgradeText: free
      ? nextPlanName
        ? freeUpgradeText(nextPlanName)
        : null
      : balance?.nextPlan && nextPlanName
        ? upgradeMessage(balance, nextPlanName)
        : null,
    callBlockedText: free ? freeBlockedText(free, 'VoiceMinute', resetTime) : actionBlockedText('VoiceMinute', resetTime),
    canStillChat: !balance || (free ? free.messages.remaining > 0 : balance.remaining >= costs.ChatMessage),
  };
}

/**
 * Pantalla de llamada con NekoAI (port de NekoVoiceCall de la web). Se abre desde el botón de
 * llamada, el widget del escritorio o el atajo del ícono (econeko://llamar) y llama al tiro.
 */
export default function VoiceCallScreen({ onClose }: Props) {
  const call = useVoiceCall();
  const { status, summary, start, hangUp } = call;
  const credits = useCallCredits();
  const creditsBlocked = status === 'error' && call.creditsExhausted;
  const scrollRef = useRef<ScrollView>(null);

  // Datos de transferencia que NekoAI dejó "en pantalla": se abren solos al llegar y se pueden volver a abrir
  const [cardsOpen, setCardsOpen] = useState(false);
  const seenCards = useRef(0);
  useEffect(() => {
    if (call.cards.length > seenCards.current) {
      seenCards.current = call.cards.length;
      setCardsOpen(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  }, [call.cards.length]);

  useEffect(() => {
    // Los borradores de esta llamada se revisan aquí: la bandeja no se abre sola encima
    markDraftsInboxShown();
    start();
  }, [start]);

  // Al terminar: la bandeja y el aviso de borradores se actualizan
  const savedRef = useRef(false);
  useEffect(() => {
    if (!summary || savedRef.current) return;
    savedRef.current = true;
    notifyDraftsChanged();
    emitAppEvent(VOICE_CALL_ENDED_EVENT);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }, [summary]);

  // Botón "atrás" de Android: durante la llamada corta; después, cierra
  const inCall = ['connecting', 'listening', 'thinking', 'speaking', 'ending'].includes(status);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (inCall) hangUp();
      else onClose();
      return true;
    });
    return () => sub.remove();
  }, [inCall, hangUp, onClose]);

  return (
    <View className="flex-1 bg-neutral-950">
      <StatusBar style="light" />
      <SafeAreaView className="flex-1" edges={['top', 'bottom']}>
        {/* Encabezado */}
        <View className="flex-row items-center justify-between px-5 pt-3">
          <View>
            <Text className="text-sm font-bold text-white">NekoAI</Text>
            {!creditsBlocked && (
              <Text className="text-xs text-neutral-400">
                {status === 'connecting' ? 'Conectando…' : formatTime(summary?.seconds ?? call.elapsed)}
              </Text>
            )}
          </View>
        </View>

        {/* Queda alrededor de un minuto de créditos: aviso visible para que la llamada no se corte de golpe */}
        {inCall && call.nearCreditsLimit && (
          <View
            accessibilityRole="alert"
            className="mt-4 flex-row items-center gap-2 self-center rounded-full border border-amber-300/30 bg-amber-400/15 px-4 py-2"
          >
            <Hourglass size={16} color={colors.amber400} />
            <Text className="text-sm font-semibold text-amber-200">
              {credits.free ? 'Ya casi termina tu llamada' : 'Te queda alrededor de 1 minuto'}
            </Text>
          </View>
        )}

        {creditsBlocked ? (
          <CallCreditsBlocked
            title={credits.free ? 'Ya usaste tu llamada' : 'Por hoy no alcanza para una llamada'}
            message={credits.callBlockedText}
            canStillChat={credits.canStillChat}
            upgradeText={credits.upgradeText}
            hasNextPlan={!!credits.balance?.nextPlan}
            onClose={onClose}
            onPlans={() => {
              onClose();
              router.push('/planes');
            }}
          />
        ) : status === 'ended' && summary ? (
          <CallSummary
            summary={summary}
            error={call.error}
            onDraftChange={call.updateSummaryDraft}
            onDraftReplace={call.replaceSummaryDraft}
            onClose={onClose}
          />
        ) : status === 'error' ? (
          <View className="flex-1 items-center justify-center px-6">
            <View className="mb-5 h-16 w-16 items-center justify-center rounded-full bg-red-500/15">
              <AlertCircle size={32} color={colors.red400} />
            </View>
            <Text className="mb-2 text-lg font-bold text-white">{STATUS_TEXT.error}</Text>
            <Text className="mb-8 text-center text-sm text-neutral-400">{call.error}</Text>
            <View className="flex-row gap-3">
              <Pressable onPress={onClose} className="rounded-full bg-white/10 px-5 py-3 active:bg-white/20">
                <Text className="text-sm font-bold text-white">Cerrar</Text>
              </Pressable>
              <Pressable onPress={start} className="flex-row items-center gap-2 rounded-full bg-green-500 px-5 py-3 active:bg-green-600">
                <Phone size={16} color={colors.neutral900} />
                <Text className="text-sm font-bold text-neutral-900">Volver a llamar</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <View className="flex-1 items-center justify-center px-6">
              <Pressable
                onPress={call.interrupt}
                accessibilityLabel={status === 'speaking' ? 'Interrumpir a NekoAI' : 'NekoAI'}
                disabled={status !== 'speaking'}
              >
                <CatAvatar status={status} level={call.micLevel} muted={call.muted} />
              </Pressable>
              <Text className="mt-8 text-base font-bold text-white" accessibilityLiveRegion="polite">
                {call.muted && (status === 'listening' || status === 'thinking')
                  ? 'Micrófono silenciado'
                  : status === 'thinking' && call.toolName
                    ? toolStatusLabel(call.toolName)
                    : STATUS_TEXT[status]}
              </Text>
              {status === 'speaking' && <Text className="mt-1 text-xs text-neutral-500">Toca al gato para interrumpirlo</Text>}
              {status === 'connecting' && !!credits.voiceLabel && (
                <Text className="mt-2 text-xs text-neutral-400">{credits.voiceLabel}</Text>
              )}
              {call.warning && <Text className="mt-2 text-xs text-amber-300">{call.warning}</Text>}
              {call.error && <Text className="mt-2 text-center text-xs text-red-300">{call.error}</Text>}

              {/* Transcripción en vivo */}
              <ScrollView
                ref={scrollRef}
                className="mt-6 max-h-[32%] w-full"
                contentContainerClassName="gap-2 px-1"
                onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
              >
                {call.lines.length === 0 && status !== 'connecting' && (
                  <Text className="pt-4 text-center text-sm text-neutral-500">
                    Prueba con “gasté 12 mil en el Líder con débito” o “¿cuánto llevo gastado este mes?”
                  </Text>
                )}
                {call.lines.map((line) => (
                  <View key={line.id} className={`flex-row ${line.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <Text
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-5 ${
                        line.role === 'user' ? 'bg-white/10 text-neutral-100' : 'text-neutral-300'
                      } ${line.done ? '' : 'opacity-80'}`}
                    >
                      {line.text}
                    </Text>
                  </View>
                ))}
              </ScrollView>

              {/* Datos que NekoAI dejó en pantalla (Gemini no los ve): se vuelven a abrir desde aquí */}
              {call.cards.length > 0 && (
                <Pressable
                  onPress={() => setCardsOpen(true)}
                  accessibilityRole="button"
                  className="mt-4 flex-row items-center gap-2 rounded-full bg-green-500/15 px-4 py-2 active:bg-green-500/25"
                >
                  <Landmark size={16} color={colors.green400} />
                  <Text className="text-sm font-bold text-green-300">Ver tus datos de transferencia</Text>
                </Pressable>
              )}

              {/* Borradores que NekoAI dejó durante la llamada */}
              {call.drafts.length > 0 && (
                <View className="mt-4 w-full flex-row flex-wrap justify-center gap-2">
                  {call.drafts.map((draft) => (
                    <View key={draft.id} className="max-w-full flex-row items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1.5">
                      <Sparkles size={14} color={colors.amber400} />
                      <Text className="text-xs font-semibold text-amber-200" numberOfLines={1}>
                        {draft.summary}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* Controles */}
            <View className="items-center gap-3 pb-6 pt-4">
              <View className="flex-row items-center justify-center gap-8">
                <Pressable
                  onPress={call.toggleMute}
                  disabled={status === 'connecting' || status === 'ending'}
                  accessibilityLabel={call.muted ? 'Activar micrófono' : 'Silenciar micrófono'}
                  className={`h-16 w-16 items-center justify-center rounded-full ${call.muted ? 'bg-white' : 'bg-white/10'} ${
                    status === 'connecting' || status === 'ending' ? 'opacity-40' : ''
                  }`}
                >
                  {call.muted ? <MicOff size={26} color={colors.neutral900} /> : <Mic size={26} color={colors.white} />}
                </Pressable>
                <Pressable
                  onPress={hangUp}
                  disabled={status === 'ending'}
                  accessibilityLabel="Cortar llamada"
                  className="h-20 w-20 items-center justify-center rounded-full bg-red-500 active:bg-red-600"
                >
                  {status === 'ending' ? <ActivityIndicator color={colors.white} /> : <PhoneOff size={30} color={colors.white} />}
                </Pressable>
              </View>
              <Text className="px-8 text-center text-[11px] text-neutral-500">
                Nada se registra por voz: al cortar revisas y confirmas los borradores.
              </Text>
            </View>
          </>
        )}
      </SafeAreaView>

      <ModalSheet open={cardsOpen && status !== 'ended'} onClose={() => setCardsOpen(false)}>
        <View className="gap-4">
          <View className="pr-8">
            <Text className="text-lg font-bold text-neutral-900">Tus datos de transferencia</Text>
            <Text className="text-xs text-neutral-500">Cópialos o compártelos sin cortar la llamada.</Text>
          </View>
          <AiUiCards cards={call.cards} />
        </View>
      </ModalSheet>
    </View>
  );
}

/** El gato de NekoAI: el anillo sigue tu voz cuando escucha y late cuando habla. */

/** Avatar de la llamada: anillo de marca de 144 dp y la cara de Neko adentro. */
const AVATAR = 144;
const AVATAR_RING = 4;
const AVATAR_FACE = AVATAR - AVATAR_RING * 2;

function CatAvatar({ status, level, muted }: { status: VoiceCallStatus; level: number; muted: boolean }) {
  const pulse = useRef(new Animated.Value(0)).current;
  const speakingOrConnecting = status === 'speaking' || status === 'connecting';

  useEffect(() => {
    if (!speakingOrConnecting) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [speakingOrConnecting, pulse]);

  const listening = status === 'listening' && !muted;
  const voiceScale = listening ? 1 + Math.min(level * 3.5, 0.45) : 1;

  return (
    <View className="h-44 w-44 items-center justify-center">
      {speakingOrConnecting && (
        <Animated.View
          className={`absolute h-44 w-44 rounded-full ${status === 'speaking' ? 'bg-amber-400/30' : 'bg-white/15'}`}
          style={{
            opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.25] }) }],
          }}
        />
      )}
      <View className="absolute h-40 w-40 rounded-full bg-white/10" style={{ transform: [{ scale: voiceScale }] }} />
      {/* Tamaños explícitos y centrado: con className el anillo quedaba más chico que la foto y Neko se veía corrido */}
      <Gradient
        colors={brandGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, padding: AVATAR_RING, alignItems: 'center', justifyContent: 'center' }}
      >
        <View
          style={{ width: AVATAR_FACE, height: AVATAR_FACE, borderRadius: AVATAR_FACE / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
        >
          <NekoFace size={AVATAR_FACE} />
          {status === 'thinking' && (
            <View className="absolute inset-0 items-center justify-center bg-neutral-900/55">
              <ActivityIndicator size="large" color={colors.amber400} />
            </View>
          )}
        </View>
      </Gradient>
    </View>
  );
}

/** Al cortar: los borradores de la llamada, para aceptarlos o rechazarlos ahí mismo. */
function CallSummary({
  summary,
  error,
  onDraftChange,
  onDraftReplace,
  onClose,
}: {
  summary: VoiceCallSummary;
  error: string | null;
  onDraftChange: (draft: AiDraft) => void;
  onDraftReplace: (oldId: number, replacements: AiDraft[]) => void;
  onClose: () => void;
}) {
  const pending = summary.drafts.filter((d) => d.status === 'pending').length;
  const total = summary.drafts.length;

  return (
    <ScrollView className="flex-1" contentContainerClassName="p-4 pb-10">
      <View className="rounded-3xl bg-white p-5">
        <View className="mb-1 flex-row items-center gap-3">
          {total > 0 && pending === 0 ? (
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-green-100">
              <CheckCircle2 size={20} color={colors.green600} />
            </View>
          ) : (
            <NekoFace size={40} />
          )}
          <View className="flex-1">
            <Text className="text-lg font-bold text-neutral-900">
              {summary.reason === 'time_limit'
                ? 'Se cumplió el tiempo de la llamada'
                : summary.reason === 'plan_limit'
                  ? 'Terminó tu llamada del plan Gratis'
                  : 'Llamada terminada'}
            </Text>
            <Text className="text-xs text-neutral-500">
              {total === 0
                ? 'NekoAI no dejó borradores en esta llamada.'
                : pending === 0
                  ? '¡Listo! Revisaste todos los borradores.'
                  : `NekoAI te dejó ${pending === 1 ? '1 borrador' : `${pending} borradores`}. Nada se registra hasta que los confirmes.`}
            </Text>
          </View>
        </View>

        {error && <Text className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700">{error}</Text>}

        {summary.cards.length > 0 && (
          <View className="mt-5">
            <AiUiCards cards={summary.cards} />
          </View>
        )}

        {total > 0 && (
          <View className="mt-5 gap-3">
            {summary.drafts.map((draft) => (
              <DraftCard key={draft.id} draft={draft} onChange={onDraftChange} onReplace={onDraftReplace} />
            ))}
          </View>
        )}

        {total > 0 && pending === 0 && (
          <View className="mt-5 items-center">
            <NekoIllustration name="ok" height={120} />
          </View>
        )}

        <Pressable onPress={onClose} className="mt-6 items-center rounded-xl bg-neutral-900 py-3.5 active:bg-neutral-800">
          <Text className="text-sm font-bold text-white">{pending > 0 ? 'Revisar después' : 'Listo'}</Text>
        </Pressable>
        {pending > 0 && (
          <Text className="mt-3 text-center text-[11px] text-neutral-400">
            Los pendientes te esperan en el inicio, en "Borradores por confirmar".
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

/**
 * No alcanzan los créditos para llamar (la API la rechazó): qué pasó, cuándo se recargan y, si hay plan siguiente,
 * cómo tener más. Nunca un error genérico (igual que la web).
 */
function CallCreditsBlocked({
  title,
  message,
  canStillChat,
  upgradeText,
  hasNextPlan,
  onClose,
  onPlans,
}: {
  title: string;
  message: string;
  canStillChat: boolean;
  upgradeText: string | null;
  hasNextPlan: boolean;
  onClose: () => void;
  onPlans: () => void;
}) {
  return (
    <View className="flex-1 items-center justify-center px-6">
      <View className="mb-5 h-16 w-16 items-center justify-center rounded-full bg-white/10">
        <Moon size={32} color={colors.neutral200} />
      </View>
      <Text className="mb-2 text-center text-lg font-bold text-white">{title}</Text>
      <Text className="text-center text-sm text-neutral-400">{message}</Text>
      {canStillChat && <Text className="mt-1 text-center text-sm text-neutral-400">Mientras tanto, puedes escribirle a NekoAI.</Text>}
      {!!upgradeText && <Text className="mt-4 text-center text-sm text-neutral-300">{upgradeText}.</Text>}
      <View className="mt-8 flex-row gap-3">
        <Pressable onPress={onClose} className="rounded-full bg-white/10 px-5 py-3 active:bg-white/20">
          <Text className="text-sm font-bold text-white">Cerrar</Text>
        </Pressable>
        {hasNextPlan && (
          <Pressable onPress={onPlans} className="flex-row items-center gap-2 rounded-full bg-yellow-400 px-5 py-3 active:bg-yellow-300">
            <Crown size={16} color={colors.neutral900} />
            <Text className="text-sm font-bold text-neutral-900">Ver planes</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
