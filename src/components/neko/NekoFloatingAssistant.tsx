// src/components/neko/NekoFloatingAssistant.tsx
/*
 * Neko flotante (esquina inferior derecha, sobre la barra de pestañas). Igual que NekoFloatingAssistant de la web:
 *   - Pose según lo que pasa en la app (NekoMascotContext) y globo de diálogo a su izquierda.
 *   - Punto coral = "Neko tiene algo que contarte": borradores por confirmar, documentos sin enviar en el chat,
 *     un consejo urgente o el mensaje de la pantalla que aún no viste (ej. el del inicio). Al tocarlo, Neko lo dice
 *     en su globo con el botón para resolverlo; si hay varias cosas, cada toque muestra la siguiente.
 *   - Diferencia con la web: cuando ya no queda nada que contar, tocarlo no abre el chat directo sino un menú con
 *     tres opciones: ir al chat, mandar un audio (nota de voz) o llamar.
 * Reemplaza al botón de llamar (CallNekoFab). Se esconde en NekoAI y con el teclado abierto.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Bell, BellOff, ChevronRight, MessageCircle, Mic, Phone, X, type LucideIcon } from 'lucide-react-native';
import { useNekoChat } from '../../context/NekoChatContext';
import {
  NEKO_MENU_BUBBLE_ID,
  useNekoMascot,
  type NekoBubble,
  type NekoPageMessage,
} from '../../context/NekoMascotContext';
import { useCredits } from '../../context/CreditsContext';
import { openDraftsInbox, usePendingDraftsCount } from '../ai/DraftsInbox';
import { colors } from '../ui/theme';
import { MASCOT_TIMING, NEKO_CORAL, NEKO_POSES, NEKO_SPRITES, poseForMood, type NekoPose } from './mascot/mascotConfig';
import { useNekoTipsEngine } from './mascot/useNekoTipsEngine';
import VoiceNoteSheet from './VoiceNoteSheet';

/** Alto de la barra de pestañas (sin la zona segura): Neko queda justo encima. */
const TAB_BAR_HEIGHT = 56;
/** Tamaño de Neko (igual que la web en el teléfono). */
const SIZE = 84;
const RIGHT = 6;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** El mensaje de la pantalla (ej. el del inicio) como globo de Neko. */
function pageMessageBubble(message: NekoPageMessage): NekoBubble {
  return {
    id: `page-${message.id}`,
    source: 'route',
    title: message.title,
    text: message.text,
    pose:
      message.tone === 'good' ? 'ok' : message.tone === 'danger' || message.tone === 'info' ? 'pointing' : 'talking',
    priority: message.tone === 'danger' ? 'urgent' : message.tone === 'warning' ? 'normal' : 'low',
    ctaLabel: message.ctaLabel,
    onCtaPress: message.onCtaPress,
    points: message.points,
    durationMs: 15_000,
  };
}

export default function NekoFloatingAssistant() {
  const mascot = useNekoMascot();
  const {
    pose,
    bubble,
    showBubble,
    dismissBubble,
    showMenu,
    openVoiceNote,
    tipsMuted,
    toggleMuteTips,
    habit,
    pageMessages,
    unseenPageMessages,
    markPageMessageSeen,
  } = mascot;
  const { openPanel, openCall, attachments } = useNekoChat();
  const { voiceLabel } = useCredits();
  const { count: pendingDrafts } = usePendingDraftsCount();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const hidden = pathname === '/asistente' || keyboardOpen;
  useNekoTipsEngine({ hidden });

  /* ───────────── Lo que Neko tiene que contarte (el punto coral) ───────────── */

  const urgentTip = habit?.tips.find((t) => t.severity === 'danger') ?? null;
  const unsentFiles = attachments.length;

  const attention = useMemo<NekoBubble[]>(() => {
    const items: NekoBubble[] = [];
    if (pendingDrafts > 0) {
      items.push({
        id: 'attention-drafts',
        source: 'event',
        title: `Tienes ${pendingDrafts} ${plural(pendingDrafts, 'pendiente', 'pendientes')} por revisar`,
        text: 'Dejé borradores esperando tu OK. Nada se guarda sin que lo confirmes.',
        pose: 'pointing',
        priority: 'normal',
        ctaLabel: 'Revisar ahora',
        onCtaPress: openDraftsInbox,
        durationMs: Infinity,
      });
    }
    if (unsentFiles > 0) {
      items.push({
        id: 'attention-files',
        source: 'event',
        title: `${unsentFiles} ${plural(unsentFiles, 'documento sin enviar', 'documentos sin enviar')}`,
        text: 'Dejaste archivos adjuntos en el chat. Ábrelo para enviármelos o quitarlos.',
        pose: 'pointing',
        priority: 'normal',
        ctaLabel: 'Abrir chat',
        onCtaPress: openPanel,
        durationMs: Infinity,
      });
    }
    if (urgentTip) {
      items.push({
        id: `habit-${urgentTip.key}`,
        source: 'habit',
        title: urgentTip.title,
        text: urgentTip.message,
        pose: poseForMood(urgentTip.mood, !!urgentTip.actionRoute),
        priority: 'urgent',
        dismissKey: urgentTip.key,
        ctaLabel: urgentTip.actionRoute && urgentTip.actionLabel ? urgentTip.actionLabel : undefined,
        onCtaPress: urgentTip.actionRoute ? () => router.push(urgentTip.actionRoute as Href) : undefined,
        durationMs: Infinity,
      });
    }
    for (const m of unseenPageMessages) items.push({ ...pageMessageBubble(m), durationMs: Infinity });
    return items;
  }, [pendingDrafts, unsentFiles, urgentTip, unseenPageMessages, openPanel]);

  const showBadge = attention.length > 0;

  const present = useCallback(
    (next: NekoBubble) => {
      showBubble(next);
      const page = pageMessages.find((m) => next.id === `page-${m.id}`);
      if (page) markPageMessageSeen(page.id);
    },
    [showBubble, pageMessages, markPageMessageSeen],
  );

  /**
   * Toque en Neko: si tiene algo que contarte, lo dice (uno por toque); cuando ya no queda nada nuevo, muestra
   * el menú (chat · audio · llamar). Con el menú abierto, otro toque lo cierra.
   */
  const handlePress = () => {
    Haptics.selectionAsync().catch(() => undefined);
    if (bubble?.id === NEKO_MENU_BUBBLE_ID) {
      dismissBubble('close');
      return;
    }
    const index = bubble ? attention.findIndex((a) => a.id === bubble.id) : -1;
    const next = attention[index + 1];
    if (next) {
      const footnote =
        attention.length > 1
          ? `${index + 2} de ${attention.length} · ${index + 2 < attention.length ? 'toca a Neko para ver lo siguiente' : 'toca a Neko para hablar con él'}`
          : 'Toca a Neko otra vez para hablar con él';
      present({ ...next, footnote });
      return;
    }
    showMenu();
  };

  // El mensaje más importante de la pantalla (ej. el del inicio) lo dice Neko solo, una vez por sesión, al entrar.
  // Los avisos tranquilos ('info') no salen solos: quedan en el punto y Neko los cuenta al tocarlo.
  // Uno solo por visita a la pantalla: si hay más avisos, quedan en el punto y no se encadenan.
  const autoMessage = unseenPageMessages.find((m) => m.tone !== 'info') ?? null;
  const autoShownOn = useRef<string | null>(null);
  useEffect(() => {
    if (!autoMessage || hidden || tipsMuted || bubble || autoShownOn.current === pathname) return;
    const t = setTimeout(() => {
      autoShownOn.current = pathname;
      present(pageMessageBubble(autoMessage));
    }, 1500);
    return () => clearTimeout(t);
  }, [autoMessage, hidden, tipsMuted, bubble, present, pathname]);

  // Al cambiar de pantalla, vuelve a poder hablar sola
  useEffect(() => {
    if (autoShownOn.current !== pathname) autoShownOn.current = null;
  }, [pathname]);

  /* ───────────── Globo: se cierra solo (se pausa mientras lo tocas) ───────────── */

  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(0);
  const bubbleId = bubble?.id;
  const bubbleDuration = bubble?.durationMs ?? MASCOT_TIMING.bubbleDurationMs;

  useEffect(() => {
    remainingRef.current = bubbleDuration;
    setPaused(false);
  }, [bubbleId, bubbleDuration]);

  useEffect(() => {
    if (!bubbleId || paused || !Number.isFinite(remainingRef.current)) return;
    const startedAt = Date.now();
    const t = setTimeout(() => dismissBubble('timeout'), remainingRef.current);
    return () => {
      clearTimeout(t);
      remainingRef.current -= Date.now() - startedAt;
    };
  }, [bubbleId, paused, dismissBubble]);

  // Si Neko se esconde (NekoAI o el teclado), el globo se va
  useEffect(() => {
    if (hidden && bubbleId) dismissBubble('replaced');
  }, [hidden, bubbleId, dismissBubble]);

  // "Atrás" cierra el globo antes de salir de la pantalla
  useEffect(() => {
    if (!bubbleId) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissBubble('close');
      return true;
    });
    return () => sub.remove();
  }, [bubbleId, dismissBubble]);

  // Lectores de pantalla: leen el globo al aparecer
  useEffect(() => {
    if (!bubble) return;
    AccessibilityInfo.announceForAccessibility([bubble.title, bubble.text].filter(Boolean).join('. '));
  }, [bubble]);

  /* ───────────── Animaciones ───────────── */

  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!bubbleId) return;
    pop.setValue(0);
    Animated.timing(pop, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.back(1.3)),
      useNativeDriver: true,
    }).start();
  }, [bubbleId, pop]);

  const breathe = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (pose !== 'idle') {
      breathe.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pose, breathe]);

  const ping = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!showBadge) return;
    const loop = Animated.loop(
      Animated.timing(ping, {
        toValue: 1,
        duration: 1200,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [showBadge, ping]);

  /* ───────────── Acciones del globo ───────────── */

  const runThenClose = (action: () => void) => {
    dismissBubble('cta');
    action();
  };

  if (hidden) return <VoiceNoteSheet />;

  const isMenu = bubble?.id === NEKO_MENU_BUBBLE_ID;
  // Alertas (consejo urgente o de ánimo preocupado): acento coral sutil en el globo
  const urgent = bubble?.priority === 'urgent' || (bubble?.source === 'habit' && bubble.pose === 'pointing');
  const available = screenWidth - SIZE - RIGHT - 12 - 4;
  const bubbleWidth = Math.min(isMenu || bubble?.points?.length ? 330 : 288, available);

  return (
    <>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          right: RIGHT,
          bottom: insets.bottom + TAB_BAR_HEIGHT + 2,
          flexDirection: 'row',
          alignItems: 'flex-end',
          gap: 4,
        }}
      >
        {/* Globo de diálogo */}
        {bubble && (
          <Animated.View
            onTouchStart={() => setPaused(true)}
            onTouchEnd={() => setPaused(false)}
            onTouchCancel={() => setPaused(false)}
            accessibilityLiveRegion="polite"
            className="rounded-2xl rounded-br-md border bg-white p-3.5"
            style={{
              width: bubbleWidth,
              marginBottom: 40,
              borderColor: urgent ? `${NEKO_CORAL}55` : colors.neutral200,
              elevation: 10,
              shadowColor: '#000',
              shadowOpacity: 0.12,
              shadowRadius: 14,
              shadowOffset: { width: 0, height: 8 },
              opacity: pop,
              transform: [
                {
                  translateX: pop.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
                {
                  scale: pop.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.94, 1],
                  }),
                },
              ],
            }}
          >
            {/* Flecha hacia Neko (abajo a la derecha) */}
            <View
              pointerEvents="none"
              className="absolute border-r border-t bg-white"
              style={{
                width: 14,
                height: 14,
                right: -7,
                bottom: 12,
                borderColor: urgent ? `${NEKO_CORAL}55` : colors.neutral200,
                transform: [{ rotate: '45deg' }],
              }}
            />

            <Pressable
              onPress={() => dismissBubble('close')}
              accessibilityRole="button"
              accessibilityLabel={bubble.dismissKey ? 'Ocultar este consejo' : 'Cerrar'}
              hitSlop={10}
              className="absolute right-2 top-2 rounded-lg p-1 active:bg-neutral-100"
            >
              <X size={15} color={colors.neutral400} />
            </Pressable>

            {/* Espacio a la derecha para la X */}
            <View style={{ paddingRight: 22 }}>
              {!!bubble.title && (
                <View className="flex-row items-center gap-1.5">
                  {urgent && <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: NEKO_CORAL }} />}
                  <Text className="flex-1 text-sm font-bold text-neutral-900">{bubble.title}</Text>
                </View>
              )}
              {!!bubble.text && (
                <Text className={`text-[13px] leading-5 text-neutral-600 ${bubble.title ? 'mt-1' : ''}`}>
                  {bubble.text}
                </Text>
              )}
            </View>
            {!!bubble.points?.length && (
              <ScrollView
                style={{ maxHeight: screenHeight * 0.4 }}
                className={bubble.title || bubble.text ? 'mt-2' : ''}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled
              >
                <View className="gap-1.5">
                  {bubble.points.map((point) => (
                    <View key={point} className="flex-row gap-2">
                      <View className="mt-[7px] h-1.5 w-1.5 rounded-full bg-neko-coin" />
                      <Text className="flex-1 text-[13px] leading-5 text-neutral-700">{point}</Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            )}
            {!!bubble.footnote && (
              <Text className="mt-1.5 text-[10px] font-medium text-neutral-400">{bubble.footnote}</Text>
            )}

            {isMenu ? (
              <View className="mt-3 gap-2">
                <MenuOption
                  icon={MessageCircle}
                  label="Ir al chat"
                  hint="Escríbeme o súbeme un documento"
                  tone="dark"
                  onPress={() => runThenClose(openPanel)}
                />
                <MenuOption
                  icon={Mic}
                  label="Mandar un audio"
                  hint="Dime qué gastaste y queda en tu bandeja"
                  tone="light"
                  onPress={openVoiceNote}
                />
                <MenuOption
                  icon={Phone}
                  label="Llamar"
                  hint={voiceLabel ?? 'Conversemos en voz alta'}
                  tone="green"
                  onPress={() => runThenClose(openCall)}
                />
              </View>
            ) : (
              <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-2">
                {bubble.ctaLabel && bubble.onCtaPress ? (
                  <Pressable
                    onPress={() => runThenClose(bubble.onCtaPress!)}
                    accessibilityRole="button"
                    className="rounded-lg bg-neutral-900 px-3 py-2 active:bg-neutral-800"
                  >
                    <Text className="text-xs font-bold text-white">{bubble.ctaLabel}</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={showMenu}
                    accessibilityRole="button"
                    className="flex-row items-center gap-1 rounded-lg bg-neutral-100 px-2.5 py-2 active:bg-neutral-200"
                  >
                    <MessageCircle size={14} color={colors.neutral700} />
                    <Text className="text-xs font-semibold text-neutral-700">Hablar con Neko</Text>
                  </Pressable>
                )}
              </View>
            )}

            <Pressable
              onPress={toggleMuteTips}
              accessibilityRole="button"
              accessibilityLabel={
                tipsMuted ? 'Volver a mostrar consejos automáticos' : 'Silenciar consejos automáticos'
              }
              hitSlop={6}
              className="mt-2 flex-row items-center gap-1 self-start"
            >
              {tipsMuted ? (
                <Bell size={11} color={colors.neutral400} />
              ) : (
                <BellOff size={11} color={colors.neutral400} />
              )}
              <Text className="text-[10px] text-neutral-400">
                {tipsMuted ? 'Activar consejos' : 'Silenciar consejos'}
              </Text>
            </Pressable>
          </Animated.View>
        )}

        {/* Neko: el botón */}
        <Pressable
          onPress={handlePress}
          accessibilityRole="button"
          accessibilityLabel={showBadge ? 'NekoAI tiene algo que contarte' : 'Hablar con NekoAI'}
          accessibilityHint={showBadge ? undefined : 'Abre el chat, una nota de voz o la llamada'}
          className="active:scale-95"
          style={{ width: SIZE, height: SIZE }}
        >
          {/* Sombra en el piso */}
          <View
            pointerEvents="none"
            className="absolute self-center rounded-full"
            style={{
              bottom: 2,
              width: SIZE * 0.55,
              height: 8,
              backgroundColor: 'rgba(31,36,48,0.14)',
            }}
          />
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              transformOrigin: 'bottom',
              transform: [
                {
                  scale: breathe.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.03],
                  }),
                },
              ],
            }}
          >
            {/* Las 6 poses quedan montadas (ya cargadas): cambiar de pose es instantáneo, sin parpadeo */}
            {NEKO_POSES.map((p: NekoPose) => (
              <Image
                key={p}
                source={NEKO_SPRITES[p]}
                accessibilityIgnoresInvertColors
                resizeMode="contain"
                style={{
                  position: 'absolute',
                  width: SIZE,
                  height: SIZE,
                  opacity: p === pose ? 1 : 0,
                }}
              />
            ))}
          </Animated.View>

          {showBadge && (
            <View pointerEvents="none" className="absolute" style={{ top: 4, right: 4, width: 14, height: 14 }}>
              <Animated.View
                className="absolute rounded-full"
                style={{
                  width: 14,
                  height: 14,
                  backgroundColor: NEKO_CORAL,
                  opacity: ping.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.6, 0],
                  }),
                  transform: [
                    {
                      scale: ping.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 2.2],
                      }),
                    },
                  ],
                }}
              />
              <View
                className="rounded-full border-2 border-white"
                style={{ width: 14, height: 14, backgroundColor: NEKO_CORAL }}
              />
            </View>
          )}
        </Pressable>
      </View>

      <VoiceNoteSheet />
    </>
  );
}

const MENU_TONES = {
  dark: {
    row: 'bg-neutral-900 active:bg-neutral-800',
    icon: 'bg-white/15',
    label: 'text-white',
    hint: 'text-neutral-300',
    color: colors.white,
  },
  light: {
    row: 'border border-neutral-200 bg-neutral-50 active:bg-neutral-100',
    icon: 'bg-white',
    label: 'text-neutral-900',
    hint: 'text-neutral-500',
    color: colors.neutral800,
  },
  green: {
    row: 'bg-green-500 active:bg-green-600',
    icon: 'bg-white/20',
    label: 'text-white',
    hint: 'text-green-50',
    color: colors.white,
  },
} as const;

function MenuOption({
  icon: Icon,
  label,
  hint,
  tone,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  tone: keyof typeof MENU_TONES;
  onPress: () => void;
}) {
  const t = MENU_TONES[tone];
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      className={`flex-row items-center gap-3 rounded-2xl px-3 py-2.5 ${t.row}`}
    >
      <View className={`h-9 w-9 items-center justify-center rounded-full ${t.icon}`}>
        <Icon size={18} color={t.color} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className={`text-sm font-bold ${t.label}`}>{label}</Text>
        <Text className={`text-[11px] ${t.hint}`} numberOfLines={1}>
          {hint}
        </Text>
      </View>
      <ChevronRight size={16} color={t.color} />
    </Pressable>
  );
}
