// Widget "Te quedan hoy": la guía de gasto del inicio, en el escritorio.
//   S (2×1): cuánto te queda y el máximo al día · M: más el período y los botones · L: como la tarjeta del inicio.
//   Desde 4 columnas suma "Anotar" (nota de voz). El ojo oculta los montos; ↻ actualiza.
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { formatCLP } from '../../lib/currency';
import { VOICE_NOTE_RECORD_URL } from '../links';
import { BrandPill, CARD_RADIUS, Icon, NekoAvatar, W } from '../ui';
import type { GuideWidgetData, GuideWidgetState } from './guideWidgetData';

export const NEKO_GUIDE_WIDGET = 'NekoGuide';
export const GUIDE_TOGGLE_AMOUNTS = 'GUIDE_TOGGLE_AMOUNTS';
export const GUIDE_REFRESH = 'GUIDE_REFRESH';

const HIDDEN = '$ •••••';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** '2026-12-25' → "25 dic". */
const shortDate = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number);
  return m && d ? `${d} ${MONTHS[m - 1]}` : '';
};

const timeOf = (iso: string) => {
  const date = new Date(iso);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const days = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

function periodText(data: GuideWidgetData, compact: boolean) {
  if (compact) return `Faltan ${days(data.daysLeft)} · ${shortDate(data.periodEnd)}`;
  if (data.isCalendarMonth) return `Faltan ${days(data.daysLeft)} para fin de mes`;
  const income = (data.incomeName ?? 'Tu sueldo').trim();
  return `${income} el ${shortDate(data.periodEnd)} · faltan ${days(data.daysLeft)}`;
}

interface Props {
  state: GuideWidgetState;
  hideAmounts: boolean;
  width: number;
  height: number;
}

/** Botón chico redondo del encabezado (ojo, actualizar). */
function HeaderButton({ icon, action, label }: { icon: 'eye' | 'eyeOff' | 'refresh'; action: string; label: string }) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={label}
      style={{ width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' }}
    >
      <Icon name={icon} color={W.subtle} size={15} />
    </FlexWidget>
  );
}

function Card({ children, uri, padding = 16 }: { children: React.ReactNode; uri: string; padding?: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: W.card,
        borderRadius: CARD_RADIUS,
        padding,
        flexDirection: 'column',
      }}
    >
      {children}
    </FlexWidget>
  );
}

/** Sin sesión o sin datos todavía. */
function MessageCard({ title, text, uri, refresh }: { title: string; text: string; uri: string; refresh?: boolean }) {
  return (
    <Card uri={uri}>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <NekoAvatar size={32} />
        <FlexWidget style={{ flex: 1, marginLeft: 10, flexDirection: 'column' }}>
          <TextWidget text={title} style={{ fontSize: 14, fontWeight: '700', color: W.white }} maxLines={1} truncate="END" />
          <TextWidget text={text} style={{ fontSize: 11, color: W.muted, marginTop: 2 }} maxLines={2} truncate="END" />
        </FlexWidget>
        {refresh && <HeaderButton icon="refresh" action={GUIDE_REFRESH} label="Reintentar" />}
      </FlexWidget>
    </Card>
  );
}

export function NekoGuideWidget({ state, hideAmounts, width, height }: Props) {
  if (state.kind === 'signed-out') {
    return <MessageCard title="Te quedan…" text="Inicia sesión en EcoNeko para ver cuánto puedes gastar." uri="econeko://login" />;
  }
  if (state.kind === 'error') {
    return (
      <MessageCard
        title="Te quedan…"
        text={state.refreshing ? 'Actualizando…' : 'No pude cargar tu guía. Toca ↻ para reintentar.'}
        uri="econeko://dashboard"
        refresh={!state.refreshing}
      />
    );
  }

  const { data, offline, refreshing } = state;
  const size = height >= 170 ? 'L' : height >= 110 ? 'M' : 'S';
  const wide = width >= 250;

  const remaining = hideAmounts ? HIDDEN : formatCLP(data.remaining);
  const daily = hideAmounts ? HIDDEN : formatCLP(data.dailyRecommended);
  const amountColor = data.isInDeficit && !hideAmounts ? W.red : W.white;
  const label =
    size === 'M' ? 'Te quedan' : data.isCalendarMonth ? 'Te quedan hasta fin de mes' : 'Te quedan hasta tu sueldo';
  // En rojo no hay "máximo al día" que mostrar ($0): se dice qué hacer, como en el inicio
  const deficit = data.isInDeficit;

  // ── 2×1: dos líneas, como un vistazo ──
  if (size === 'S') {
    return (
      <Card uri="econeko://dashboard" padding={12}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <BrandPill width={16} />
          <TextWidget text="Te quedan" style={{ marginLeft: 6, fontSize: 11, color: W.muted }} />
        </FlexWidget>
        <TextWidget
          text={remaining}
          style={{ marginTop: 2, width: 'match_parent', fontSize: 24, fontWeight: '900', color: amountColor, adjustsFontSizeToFit: true }}
          maxLines={1}
        />
        {deficit ? (
          <TextWidget text="Evita gastos extra" style={{ fontSize: 12, fontWeight: '800', color: W.yellow }} maxLines={1} />
        ) : (
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <TextWidget text="máx. " style={{ fontSize: 11, color: W.muted }} />
            <TextWidget text={daily} style={{ fontSize: 12, fontWeight: '800', color: W.yellow }} />
            <TextWidget text=" al día" style={{ fontSize: 11, color: W.muted }} />
          </FlexWidget>
        )}
      </Card>
    );
  }

  const stale = data.staleAccounts.length > 0;
  const footerText = refreshing
    ? 'Actualizando…'
    : offline
      ? `Sin conexión · datos de las ${timeOf(data.fetchedAt)}`
      : periodText(data, size === 'M' && wide);

  return (
    <Card uri="econeko://dashboard">
      {/* Encabezado: marca + "Te quedan…" + ojo y actualizar */}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <BrandPill />
        <FlexWidget style={{ flex: 1, marginLeft: 8 }}>
          <TextWidget text={label} style={{ fontSize: 12, color: W.muted }} maxLines={1} truncate="END" />
        </FlexWidget>
        <HeaderButton
          icon={hideAmounts ? 'eyeOff' : 'eye'}
          action={GUIDE_TOGGLE_AMOUNTS}
          label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
        />
        <HeaderButton icon="refresh" action={GUIDE_REFRESH} label="Actualizar" />
      </FlexWidget>

      <TextWidget
        text={remaining}
        style={{
          marginTop: size === 'L' ? 2 : 0,
          width: 'match_parent',
          fontSize: size === 'L' ? 32 : 28,
          fontWeight: '900',
          color: amountColor,
          adjustsFontSizeToFit: true,
        }}
        maxLines={1}
      />

      {size === 'L' ? (
        <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
          <FlexWidget style={{ height: 1, width: 'match_parent', backgroundColor: W.surface, marginTop: 10, marginBottom: 10 }} />
          {deficit ? (
            <>
              <TextWidget text="Hasta tu próximo ingreso" style={{ fontSize: 11, color: W.muted }} />
              <TextWidget
                text="Evita gastos no esenciales"
                style={{ marginTop: 2, fontSize: 16, fontWeight: '800', color: W.yellow }}
                maxLines={1}
                truncate="END"
              />
            </>
          ) : (
            <>
              <TextWidget text="No gastes más de" style={{ fontSize: 11, color: W.muted }} />
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: 1 }}>
                <TextWidget text={daily} style={{ fontSize: 22, fontWeight: '900', color: W.yellow }} />
                <TextWidget text=" al día" style={{ fontSize: 13, fontWeight: '700', color: W.muted, marginBottom: 3 }} />
              </FlexWidget>
            </>
          )}
        </FlexWidget>
      ) : deficit ? (
        <TextWidget text="Evita gastos no esenciales" style={{ fontSize: 13, fontWeight: '800', color: W.yellow }} maxLines={1} />
      ) : (
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <TextWidget text="No gastes más de " style={{ fontSize: 12, color: W.muted }} />
          <TextWidget text={daily} style={{ fontSize: 14, fontWeight: '800', color: W.yellow }} />
          <TextWidget text=" al día" style={{ fontSize: 12, color: W.muted }} />
        </FlexWidget>
      )}

      <FlexWidget style={{ flex: 1 }} />

      {/* Pie: período (o aviso de saldo viejo) + "Anotar" si hay espacio */}
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        {stale && !refreshing && !offline ? (
          <FlexWidget
            clickAction="OPEN_URI"
            clickActionData={{ uri: 'econeko://tarjetas' }}
            accessibilityLabel="Actualizar saldos"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: W.redBox,
              borderRadius: 10,
              paddingHorizontal: 8,
              paddingVertical: 4,
            }}
          >
            <Icon name="alert" color={W.redSoft} size={12} />
            <TextWidget
              text={`Actualiza ${data.staleAccounts[0]}${data.staleAccounts.length > 1 ? ` y ${data.staleAccounts.length - 1} más` : ''}`}
              style={{ marginLeft: 5, fontSize: 11, fontWeight: '700', color: W.redSoft }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        ) : (
          <FlexWidget style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="calendar" color={W.subtle} size={12} />
            <TextWidget
              text={footerText}
              style={{ marginLeft: 5, fontSize: 11, color: offline ? W.amber : W.muted }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        )}

        {stale && !refreshing && !offline && <FlexWidget style={{ flex: 1 }} />}

        {wide && (
          <FlexWidget
            clickAction="OPEN_URI"
            clickActionData={{ uri: VOICE_NOTE_RECORD_URL }}
            accessibilityLabel="Anotar un gasto con una nota de voz"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginLeft: 8,
              backgroundColor: W.green,
              borderRadius: 14,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <Icon name="mic" color={W.white} size={13} strokeWidth={2.5} />
            <TextWidget text="Anotar" style={{ marginLeft: 5, fontSize: 12, fontWeight: '700', color: W.white }} />
          </FlexWidget>
        )}
      </FlexWidget>
    </Card>
  );
}
