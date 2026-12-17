// Widget "Te quedan hoy": la guía de gasto del inicio, en el escritorio, con Neko asomándose.
//   Compacto (1 fila o 2×1): cuánto te queda y el máximo al día; desde 4 columnas, botón de anotar.
//   Normal (2 filas o más): + período, ojo para ocultar montos, ↻ actualizar y "Anotar" (nota de voz).
//   En rojo: el monto en rojo, "Evita gastos extra" y Neko revisando la cuenta.
// Sin Fragments (<>…</>) ni texto que crezca con la letra del sistema: ver src/widget/ui.tsx.
import { FlexWidget } from 'react-native-android-widget';
import { COPY_TRANSFER_ACTION, VOICE_NOTE_RECORD_URL } from '../links';
import {
  BrandPill,
  Card,
  Icon,
  Mascot,
  mascotWidth,
  money,
  PillButton,
  RoundButton,
  Txt,
  W,
  type MascotName,
} from '../ui';
import type { GuideWidgetData, GuideWidgetState } from './guideWidgetData';

export const NEKO_GUIDE_WIDGET = 'NekoGuide';
export const GUIDE_TOGGLE_AMOUNTS = 'GUIDE_TOGGLE_AMOUNTS';
export const GUIDE_REFRESH = 'GUIDE_REFRESH';

const DASHBOARD_URL = 'econeko://dashboard';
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

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** "Te quedan hasta tu sueldo" / "hasta fin de mes". */
const longLabel = (data: GuideWidgetData) =>
  data.isCalendarMonth ? 'Te quedan hasta fin de mes' : 'Te quedan hasta tu sueldo';

/** Ancho aproximado de un texto de 11 dp (Roboto ~0,52 × la letra por carácter). */
const textW = (text: string, fontSize = 11) => text.length * fontSize * 0.5;

/** El texto del período más largo que quepa: "Sueldo el 25 dic · faltan 15 días" → "25 dic · 15 días" → "15 días". */
function periodText(data: GuideWidgetData, available: number) {
  const left = days(data.daysLeft);
  const options = data.isCalendarMonth
    ? [`Faltan ${left} para fin de mes`, `Fin de mes · ${left}`, `Faltan ${left}`, left]
    : [
        `${(data.incomeName ?? 'Sueldo').trim()} el ${shortDate(data.periodEnd)} · faltan ${left}`,
        `${(data.incomeName ?? 'Sueldo').trim()} ${shortDate(data.periodEnd)} · ${left}`,
        `${shortDate(data.periodEnd)} · ${left}`,
        `Faltan ${left}`,
        left,
      ];
  return options.find((o) => textW(o) <= available - 10) ?? '';
}

interface Props {
  state: GuideWidgetState;
  hideAmounts: boolean;
  width: number;
  height: number;
  /** Se acaban de copiar los datos de transferencia (el botón muestra ✓ un momento). */
  copied?: boolean;
}

/** Botón chico redondo (ojo, actualizar, copiar mis datos). `success` lo pinta verde (✓ "¡Copiado!"). */
function SmallButton({
  icon,
  action,
  label,
  size = 28,
  success = false,
}: {
  icon: 'eye' | 'eyeOff' | 'refresh' | 'copy' | 'check';
  action: string;
  label: string;
  size?: number;
  success?: boolean;
}) {
  return (
    <FlexWidget
      clickAction={action}
      accessibilityLabel={label}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: success ? W.greenSoft : W.chip,
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Icon name={icon} color={success ? W.greenDark : W.muted} size={Math.round(size * 0.52)} />
    </FlexWidget>
  );
}

/** "máx. $12.360 al día" sobre la moneda amarilla, o "Evita gastos extra" si estás en rojo. */
function DailyChip({ deficit, daily, fontSize }: { deficit: boolean; daily: string; fontSize: number }) {
  const padV = Math.round(fontSize * 0.28);
  if (deficit) {
    return (
      <FlexWidget
        style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: W.redSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: padV }}
      >
        <Txt text="Evita gastos extra" style={{ fontSize, fontWeight: '800', color: W.redInk }} />
      </FlexWidget>
    );
  }
  return (
    <FlexWidget
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: W.coinSoft, borderRadius: 999, paddingHorizontal: 9, paddingVertical: padV }}
    >
      <Txt text="máx. " style={{ fontSize: fontSize - 1, fontWeight: '600', color: W.muted }} />
      <Txt text={daily} style={{ fontSize: fontSize + 1, fontWeight: '900', color: W.ink }} />
      <Txt text=" al día" style={{ fontSize: fontSize - 1, fontWeight: '600', color: W.muted }} />
    </FlexWidget>
  );
}

/** "Con tu sueldo: -$14.667": con cuánto quedas cuando llega el sueldo, en rojo o verde. */
function AfterChip({ label, amount, fontSize }: { label: string; amount: number | string; fontSize: number }) {
  const negative = typeof amount === 'number' && amount < 0;
  return (
    <FlexWidget
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: negative ? W.redSoft : W.greenSoft,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: Math.round(fontSize * 0.28),
      }}
    >
      <Txt text={label} style={{ fontSize: fontSize - 1, fontWeight: '600', color: negative ? W.redInk : W.greenDark }} />
      <Txt
        text={typeof amount === 'number' ? money(amount) : amount}
        style={{ fontSize: fontSize + 1, fontWeight: '900', color: negative ? W.red : W.greenDark }}
      />
    </FlexWidget>
  );
}

/** La etiqueta más larga que quepa delante del monto: "Con tu sueldo (30 dic): " → "Con tu sueldo: " → "Con sueldo: ". */
function afterLabel(data: GuideWidgetData, amountText: string, available: number, fontSize = 11) {
  const income = (data.incomeName ?? 'sueldo').trim().toLowerCase();
  const date = data.afterNextIncomeDate ? shortDate(data.afterNextIncomeDate) : '';
  const options = [date ? `Con tu ${income} (${date}): ` : '', `Con tu ${income}: `, 'Con sueldo: ', 'Sueldo: ', '→ '].filter(Boolean);
  const amountW = textW(amountText, fontSize + 1) * 1.1;
  return options.find((o) => textW(o, fontSize) + amountW <= available) ?? '→ ';
}

/** Sin sesión o sin datos todavía: Neko saluda y explica. */
function MessageCard({ title, text, uri, refresh, width, height }: { title: string; text: string; uri: string; refresh?: boolean; width: number; height: number }) {
  const mascotH = Math.round(clamp(height * 0.82, 40, 110));
  const showMascot = width - mascotWidth('wave', mascotH) >= 130;
  return (
    <Card uri={uri} style={{ flexDirection: 'row' }}>
      <FlexWidget style={{ flex: 1, height: 'match_parent', paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'column', justifyContent: 'center' }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <BrandPill width={16} />
          <FlexWidget style={{ flex: 1, marginLeft: 7 }}>
            <Txt text={title} style={{ fontSize: 14, fontWeight: '800', color: W.ink }} />
          </FlexWidget>
          {refresh ? <SmallButton icon="refresh" action={GUIDE_REFRESH} label="Reintentar" size={26} /> : null}
        </FlexWidget>
        <Txt text={text} maxLines={height >= 100 ? 3 : 2} style={{ marginTop: 3, fontSize: 12, color: W.muted }} />
      </FlexWidget>
      {showMascot ? (
        <FlexWidget style={{ height: 'match_parent', paddingRight: 10, flexDirection: 'column', justifyContent: 'flex-end' }}>
          <Mascot name="wave" height={mascotH} />
        </FlexWidget>
      ) : null}
    </Card>
  );
}

export function NekoGuideWidget({ state, hideAmounts, width, height, copied = false }: Props) {
  if (state.kind === 'signed-out') {
    return (
      <MessageCard
        title="Te quedan…"
        text="Inicia sesión en EcoNeko para ver cuánto puedes gastar."
        uri="econeko://login"
        width={width}
        height={height}
      />
    );
  }
  if (state.kind === 'error') {
    return (
      <MessageCard
        title="Te quedan…"
        text={state.refreshing ? 'Actualizando…' : 'No pude cargar tu guía. Toca ↻ para reintentar.'}
        uri={DASHBOARD_URL}
        refresh={!state.refreshing}
        width={width}
        height={height}
      />
    );
  }

  const { data, offline, refreshing } = state;
  const deficit = data.isInDeficit;
  const remaining = hideAmounts ? HIDDEN : money(data.remaining);
  const daily = hideAmounts ? HIDDEN : money(data.dailyRecommended);
  const amountColor = deficit && !hideAmounts ? W.red : W.ink;
  const mascot: MascotName = deficit ? 'docs' : 'wave';
  // Con cuánto quedas cuando llegue el sueldo (null si no hay ingreso por llegar)
  const after = typeof data.afterNextIncome === 'number' ? data.afterNextIncome : null;
  const afterText = hideAmounts ? HIDDEN : after !== null ? money(after) : '';

  // ── Compacto: 1 fila (4×1) o 2×1 ──
  if (height < 104) {
    const pad = height < 70 ? 8 : 12;
    const showLabel = height >= 82;
    const chipFont = height < 70 ? 10 : 11;
    const chipH = chipFont * 1.3 + chipFont * 0.56;
    // Lo que queda para el monto, con el alto real de una línea (~1,3 × la letra)
    const amountSize = clamp(Math.floor((height - pad * 2 - chipH - 4 - (showLabel ? 16 : 0)) / 1.3), 16, 30);
    const mascotH = Math.round(height - 6);
    const mascotW = mascotWidth(mascot, mascotH);
    const showMic = width >= 290;
    const showMascot = width - mascotW - (showMic ? 46 : 0) >= 120;
    // Ancho para el texto del chip (lo que queda a la izquierda, menos márgenes del chip)
    const compactTextW = width - (showMascot ? mascotW + 8 : 0) - (showMic ? 46 : 0) - 14 - 6 - 18;

    return (
      <Card uri={DASHBOARD_URL} style={{ flexDirection: 'row', alignItems: 'center' }}>
        <FlexWidget style={{ flex: 1, paddingLeft: 14, paddingRight: 6, flexDirection: 'column' }}>
          {showLabel ? (
            <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
              <BrandPill width={16} />
              <Txt text="Te quedan" style={{ marginLeft: 6, fontSize: 11, fontWeight: '600', color: W.muted }} />
            </FlexWidget>
          ) : null}
          <Txt
            text={remaining}
            style={{ width: 'match_parent', fontSize: amountSize, fontWeight: '900', color: amountColor, adjustsFontSizeToFit: true }}
          />
          <FlexWidget style={{ marginTop: 3, flexDirection: 'row' }}>
            {deficit && after !== null ? (
              <AfterChip label={afterLabel(data, afterText, compactTextW, chipFont)} amount={hideAmounts ? HIDDEN : after} fontSize={chipFont} />
            ) : (
              <DailyChip deficit={deficit} daily={daily} fontSize={chipFont} />
            )}
          </FlexWidget>
        </FlexWidget>
        {showMic ? (
          <FlexWidget style={{ marginRight: showMascot ? 4 : 12 }}>
            <RoundButton uri={VOICE_NOTE_RECORD_URL} icon="mic" label="Anotar un gasto con una nota de voz" size={38} color={W.green} />
          </FlexWidget>
        ) : null}
        {showMascot ? (
          <FlexWidget style={{ height: 'match_parent', paddingRight: 8, flexDirection: 'column', justifyContent: 'flex-end' }}>
            <Mascot name={mascot} height={mascotH} />
          </FlexWidget>
        ) : null}
      </Card>
    );
  }

  // ── Angosto y alto (2×2): todo en columna, Neko chico abajo a la derecha ──
  if (width < 240) {
    const pad = 13;
    const chipFont = 11;
    const chipH = chipFont * 1.86;
    const amountSize = clamp(Math.floor((width - pad * 2) / 6.2), 18, 28);
    const used = pad + 26 + 4 + amountSize * 1.28 + 6 + chipH + 4;
    const mascotH = Math.round(clamp(height - used, 0, height * 0.48));
    const showMascot = mascotH >= 46 && width - mascotWidth(mascot, mascotH) >= 60;
    return (
      <Card uri={DASHBOARD_URL} style={{ flexDirection: 'column' }}>
        <FlexWidget style={{ width: 'match_parent', paddingTop: pad - 2, paddingHorizontal: pad, flexDirection: 'column' }}>
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
            <BrandPill width={16} />
            <FlexWidget style={{ flex: 1, marginLeft: 6 }}>
              <Txt text="Te quedan" style={{ fontSize: 11, fontWeight: '600', color: W.muted }} />
            </FlexWidget>
            <FlexWidget style={{ flexDirection: 'row', flexGap: 4 }}>
              <SmallButton
                icon={hideAmounts ? 'eyeOff' : 'eye'}
                action={GUIDE_TOGGLE_AMOUNTS}
                label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
                size={26}
              />
              <SmallButton icon="refresh" action={GUIDE_REFRESH} label="Actualizar" size={26} />
            </FlexWidget>
          </FlexWidget>
          <Txt
            text={remaining}
            style={{ marginTop: 4, width: 'match_parent', fontSize: amountSize, fontWeight: '900', color: amountColor, adjustsFontSizeToFit: true }}
          />
          <FlexWidget style={{ marginTop: 6, flexDirection: 'row' }}>
            {deficit && after !== null ? (
              <AfterChip label={afterLabel(data, afterText, width - pad * 2 - 18, chipFont)} amount={hideAmounts ? HIDDEN : after} fontSize={chipFont} />
            ) : (
              <DailyChip deficit={deficit} daily={daily} fontSize={chipFont} />
            )}
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ flex: 1, width: 'match_parent', flexDirection: 'row', alignItems: 'flex-end' }}>
          <FlexWidget style={{ marginLeft: pad, marginBottom: pad }}>
            <RoundButton uri={VOICE_NOTE_RECORD_URL} icon="mic" label="Anotar un gasto con una nota de voz" size={34} color={W.green} />
          </FlexWidget>
          <FlexWidget style={{ flex: 1 }} />
          {showMascot ? (
            <FlexWidget style={{ marginRight: 8 }}>
              <Mascot name={mascot} height={mascotH} />
            </FlexWidget>
          ) : null}
        </FlexWidget>
      </Card>
    );
  }

  // ── Normal: 2 filas o más ──
  const tall = height >= 150;
  const pad = tall ? 15 : 12;
  const chipFont = tall ? 12 : 11;
  const buttonSize = tall ? 28 : 26;
  // Neko a la derecha, apoyado abajo; deja al menos 170 dp para los números
  const mascotH = Math.round(clamp(Math.min(height - buttonSize - pad, height * 0.74), 0, Math.min(width - 170, width * 0.36) / 1.1));
  const showMascot = mascotH >= 64;
  const mascotW = showMascot ? mascotWidth(mascot, mascotH) : 0;
  // "Mis datos" (copiar los datos de transferencia) junto al ojo y actualizar, si el widget es ancho
  const showCopy = width >= 250;
  const leftW = width - mascotW - (showMascot ? 10 : buttonSize * (showCopy ? 3 : 2) + (showCopy ? 26 : 20)) - pad - 6;
  const showAnotar = width >= 200;
  const stale = data.staleAccounts.length > 0 && !refreshing && !offline;
  // "Anotar": píldora con texto si hay alto; si no (o si hay que mostrar el aviso de saldo viejo), el micrófono redondo
  // Con "Cuando llegue tu sueldo" al pie, el anotar pasa a ser el micrófono redondo para que quepa el dato
  const hasAfter = after !== null;
  const anotarPill = showAnotar && tall && !stale && !offline && !hasAfter;
  const anotarRound = showAnotar && !anotarPill;
  const footerH = anotarPill ? 32 : anotarRound ? 28 : 16;
  const chipH = chipFont * 1.3 + chipFont * 0.56;
  // El monto usa lo que sobra (una línea mide ~1,28 × la letra), entre 20 y 36
  const fixed = pad * 2 + 16 + (tall ? 4 : 2) + (tall ? 6 : 4) + chipH + 4 + footerH;
  const amountSize = clamp(Math.floor((height - fixed) / 1.28), 20, tall ? 36 : 30);
  const footerAvail = leftW - (anotarPill ? 100 : anotarRound ? 36 : 0) - 20;

  const staleFull = `Actualiza ${data.staleAccounts[0]}${data.staleAccounts.length > 1 ? ` y ${data.staleAccounts.length - 1} más` : ''}`;
  const staleText = textW(staleFull) <= footerAvail - 20 ? staleFull : 'Actualiza saldos';
  const offlineOptions = [`Sin conexión · datos de las ${timeOf(data.fetchedAt)}`, `Sin conexión · ${timeOf(data.fetchedAt)}`, 'Sin conexión'];
  const footer = refreshing
    ? 'Actualizando…'
    : offline
      ? (offlineOptions.find((o) => textW(o) <= footerAvail - 10) ?? 'Sin conexión')
      : periodText(data, footerAvail);

  const header = (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
      <BrandPill />
      <FlexWidget style={{ flex: 1, marginLeft: 8 }}>
        <Txt text={leftW >= 190 ? longLabel(data) : 'Te quedan'} style={{ fontSize: 12, fontWeight: '600', color: W.muted }} />
      </FlexWidget>
    </FlexWidget>
  );

  const eyeButton = (
    <SmallButton
      icon={hideAmounts ? 'eyeOff' : 'eye'}
      action={GUIDE_TOGGLE_AMOUNTS}
      label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
      size={buttonSize}
    />
  );
  const refreshButton = <SmallButton icon="refresh" action={GUIDE_REFRESH} label="Actualizar" size={buttonSize} />;
  const copyButton = showCopy ? (
    <SmallButton
      icon={copied ? 'check' : 'copy'}
      action={COPY_TRANSFER_ACTION}
      label="Copiar mis datos de transferencia"
      size={buttonSize}
      success={copied}
    />
  ) : null;

  const showAfter = after !== null && !stale && !offline && !refreshing;
  const footerRow = showAfter ? (
    <AfterChip label={afterLabel(data, afterText, footerAvail + 2, 11)} amount={hideAmounts ? HIDDEN : (after ?? 0)} fontSize={11} />
  ) : !stale && !footer ? null : stale ? (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'econeko://tarjetas' }}
      accessibilityLabel="Actualizar saldos"
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: W.redSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 }}
    >
      <Icon name="alert" color={W.redInk} size={12} />
      <Txt
        text={staleText}
        style={{ marginLeft: 5, fontSize: 11, fontWeight: '700', color: W.redInk }}
      />
    </FlexWidget>
  ) : (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Icon name={offline ? 'wifiOff' : 'calendar'} color={offline ? W.orange : W.subtle} size={12} />
      <Txt text={footer} style={{ marginLeft: 5, fontSize: 11, fontWeight: '500', color: offline ? W.orange : W.muted }} />
    </FlexWidget>
  );

  return (
    <Card uri={DASHBOARD_URL} style={{ flexDirection: 'row' }}>
      {/* Números */}
      <FlexWidget
        style={{ flex: 1, height: 'match_parent', paddingLeft: pad + 2, paddingTop: pad, paddingBottom: pad, paddingRight: 4, flexDirection: 'column' }}
      >
        {header}
        <Txt
          text={remaining}
          style={{ marginTop: tall ? 4 : 2, width: 'match_parent', fontSize: amountSize, fontWeight: '900', color: amountColor, adjustsFontSizeToFit: true }}
        />
        <FlexWidget style={{ marginTop: tall ? 6 : 4, marginBottom: 4, flexDirection: 'row' }}>
          <DailyChip deficit={deficit} daily={daily} fontSize={chipFont} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1 }} />
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          {anotarPill ? (
            <FlexWidget style={{ marginRight: 8 }}>
              <PillButton uri={VOICE_NOTE_RECORD_URL} icon="mic" text="Anotar" label="Anotar un gasto con una nota de voz" color={W.green} height={32} fontSize={13} />
            </FlexWidget>
          ) : anotarRound ? (
            <FlexWidget style={{ marginRight: 8 }}>
              <RoundButton uri={VOICE_NOTE_RECORD_URL} icon="mic" label="Anotar un gasto con una nota de voz" size={28} color={W.green} />
            </FlexWidget>
          ) : null}
          <FlexWidget style={{ flex: 1 }}>{footerRow}</FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* Ojo, actualizar y Neko asomándose (o solo los botones si no cabe) */}
      <FlexWidget
        style={{ height: 'match_parent', paddingTop: pad - 4, paddingRight: showMascot ? 10 : pad - 2, flexDirection: 'column', alignItems: 'flex-end' }}
      >
        <FlexWidget style={{ flexDirection: 'row', flexGap: 6 }}>
          {copyButton}
          {eyeButton}
          {refreshButton}
        </FlexWidget>
        <FlexWidget style={{ flex: 1 }} />
        {showMascot ? <Mascot name={mascot} height={mascotH} /> : null}
      </FlexWidget>
    </Card>
  );
}
