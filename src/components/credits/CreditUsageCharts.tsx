import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { FileText, MessageCircle, Mic, Phone, type LucideIcon } from 'lucide-react-native';
import { CREDIT_ACTIONS, formatCredits, type CreditAction } from '../../config/plans';
import type { CreditUsageHistory } from '../../services/creditsService';
import { niceScale, topRoundedBar } from '../../lib/chartCalculations';
import { CHART_COLORS, ChartCard, ChartDetail, ChartEmpty, DetailRow, LegendItem, useLayoutWidth } from '../dashboard/charts/chartKit';

/*
 * Gráficos de "Uso de NekoAI" (igual que la web): en qué se van los créditos (por acción) y cuántos por día.
 * Cada acción tiene SIEMPRE el mismo color (sigue a la acción, no a su posición): los cuatro primeros colores de la
 * paleta categórica validada para daltonismo, en este orden (es también el orden de las barras apiladas).
 * Tres de ellos tienen poco contraste sobre blanco: por eso las barras por acción llevan su nombre y su número
 * escritos al lado, y al tocar un día se ve su detalle en texto.
 */
export const USAGE_ACTIONS: Record<CreditAction, { label: string; color: string; Icon: LucideIcon; unit: (n: number) => string }> = {
  ChatMessage: { label: 'Mensajes', color: '#257de0', Icon: MessageCircle, unit: (n) => (n === 1 ? 'mensaje' : 'mensajes') },
  AudioMessage: { label: 'Notas de voz', color: '#f47230', Icon: Mic, unit: (n) => (n === 1 ? 'nota de voz' : 'notas de voz') },
  DocumentRead: {
    label: 'Documentos',
    color: '#00b894',
    Icon: FileText,
    unit: (n) => (n === 1 ? 'documento leído' : 'documentos leídos'),
  },
  VoiceMinute: {
    label: 'Llamadas',
    color: '#f2a600',
    Icon: Phone,
    unit: (n) => (n === 1 ? 'minuto de llamada' : 'minutos de llamada'),
  },
};

const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

/** "2026-12-18" → fecha local (sin pasar por UTC, que la corre un día). */
const parseDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const shortWeekday = (day: string) => parseDay(day).toLocaleDateString('es-CL', { weekday: 'short' }).replace('.', '');
const shortDate = (day: string) => parseDay(day).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '');
export const longDate = (day: string) => parseDay(day).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });

export const rangeLabel = (days: number) => `últimos ${days} días`;

/* ───────────── En qué gastas tus créditos ───────────── */

function ActionIcon({ action, active }: { action: CreditAction; active: boolean }) {
  const meta = USAGE_ACTIONS[action];
  return (
    <View className="h-8 w-8 items-center justify-center rounded-lg bg-neutral-100">
      <meta.Icon size={16} color={active ? meta.color : CHART_COLORS.axis} />
    </View>
  );
}

/**
 * Barras horizontales por acción, de la que más gasta a la que menos, con nombre, cantidad y créditos escritos.
 * En Gratis (que no usa créditos) solo muestra cuántas veces usó cada cosa, sin créditos ni barras.
 */
export function UsageByActionChart({ usage }: { usage: CreditUsageHistory }) {
  const total = usage.totalCredits;
  const top = usage.byAction[0];
  const max = Math.max(...usage.byAction.map((a) => a.credits), 1);

  if (usage.planId === 'free') {
    return (
      <ChartCard title="En qué usas NekoAI" subtitle={rangeLabel(usage.days)}>
        {total === 0 ? (
          <ChartEmpty>Todavía no usas NekoAI en estos días.</ChartEmpty>
        ) : (
          <View accessibilityLabel="Usos de NekoAI por acción">
            {usage.byAction.map((a, i) => {
              const meta = USAGE_ACTIONS[a.action];
              return (
                <View key={a.action} className={`flex-row items-center gap-3 py-3 ${i > 0 ? 'border-t border-neutral-100' : ''}`}>
                  <ActionIcon action={a.action} active={a.quantity > 0} />
                  <Text className={`flex-1 text-sm font-bold ${a.quantity > 0 ? 'text-neutral-900' : 'text-neutral-400'}`}>
                    {meta.label}
                  </Text>
                  <Text className="text-sm text-neutral-600">
                    {a.quantity > 0 ? `${formatCredits(a.quantity)} ${meta.unit(a.quantity)}` : 'Sin uso'}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </ChartCard>
    );
  }

  return (
    <ChartCard
      title="En qué gastas tus créditos"
      subtitle={
        total > 0 && top ? (
          <>
            <Text className="font-bold text-neutral-700">{USAGE_ACTIONS[top.action].label}</Text> se llevan el{' '}
            {percent(top.credits, total)}% · {rangeLabel(usage.days)}
          </>
        ) : (
          rangeLabel(usage.days)
        )
      }
    >
      {total === 0 ? (
        <ChartEmpty>Todavía no usas NekoAI en estos días.</ChartEmpty>
      ) : (
        <View className="gap-4" accessibilityLabel="Créditos por acción">
          {usage.byAction.map((a) => {
            const meta = USAGE_ACTIONS[a.action];
            const used = a.credits > 0;
            return (
              <View key={a.action}>
                <View className="flex-row items-center justify-between gap-3">
                  <View className="flex-1 flex-row items-center gap-2.5">
                    <ActionIcon action={a.action} active={used} />
                    <View className="flex-1">
                      <Text className={`text-sm font-bold ${used ? 'text-neutral-900' : 'text-neutral-400'}`}>{meta.label}</Text>
                      <Text className="text-xs text-neutral-500">
                        {used ? `${formatCredits(a.quantity)} ${meta.unit(a.quantity)}` : 'Sin uso'}
                      </Text>
                    </View>
                  </View>
                  {used && (
                    <View className="items-end">
                      <Text className="text-sm font-black text-neutral-900">{formatCredits(a.credits)} créditos</Text>
                      <Text className="text-xs text-neutral-500">{percent(a.credits, total)}% del total</Text>
                    </View>
                  )}
                </View>
                <View className="mt-2 h-2.5 overflow-hidden rounded-full bg-neutral-100">
                  {used && (
                    <View
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(2, (a.credits / max) * 100)}%`, backgroundColor: meta.color }}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ChartCard>
  );
}

/* ───────────── Créditos por día ───────────── */

const HEIGHT = 200;
const M = { top: 20, right: 4, bottom: 26, left: 36 };
/** Separación (color del fondo) entre segmentos apilados. */
const GAP = 2;

/** Barras apiladas por día (una pila por acción) con la línea de los créditos diarios del plan. Se toca un día para ver el detalle. */
export function DailyUsageChart({ usage }: { usage: CreditUsageHistory }) {
  const { width, onLayout } = useLayoutWidth();
  const [selected, setSelected] = useState<number | null>(null);

  const data = usage.daily;
  const n = data.length;
  const busiest = data.reduce((best, d) => (d.credits > best.credits ? d : best), data[0]);
  const { max, ticks } = niceScale(Math.max(busiest?.credits ?? 0, usage.dailyCredits, 1));

  const innerW = Math.max(width - M.left - M.right, 0);
  const innerH = HEIGHT - M.top - M.bottom;
  const slot = n > 0 ? innerW / n : 0;
  const barW = Math.max(Math.min(24, slot * 0.7), 2);
  const y = (v: number) => M.top + innerH - (v / max) * innerH;
  // Fechas del eje: todas en 7 días; en 30 o 90, unas 5 repartidas (siempre la de hoy)
  const labelEvery = n <= 7 ? 1 : Math.ceil(n / 5);
  const showLabel = (i: number) => n <= 7 || (n - 1 - i) % labelEvery === 0;
  const point = selected != null ? data[selected] : null;
  const limitY = y(usage.dailyCredits);

  return (
    <ChartCard
      title="Créditos por día"
      subtitle={
        usage.totalCredits > 0 && busiest ? (
          <>
            Tu día con más uso fue el <Text className="font-bold text-neutral-700">{longDate(busiest.day)}</Text> ·{' '}
            {rangeLabel(usage.days)}
          </>
        ) : (
          rangeLabel(usage.days)
        )
      }
    >
      {usage.totalCredits === 0 ? (
        <ChartEmpty>Cuando uses NekoAI, aquí verás cuántos créditos usas cada día.</ChartEmpty>
      ) : (
        <>
          <View className="mb-3 flex-row flex-wrap gap-x-4 gap-y-1.5">
            {CREDIT_ACTIONS.map((a) => (
              <LegendItem key={a} color={USAGE_ACTIONS[a].color} label={USAGE_ACTIONS[a].label} />
            ))}
            <View className="flex-row items-center gap-1.5">
              <View className="w-4 border-t-2 border-dashed border-neutral-400" />
              <Text className="text-xs text-neutral-500">Tu plan: {formatCredits(usage.dailyCredits)} al día</Text>
            </View>
          </View>

          <View onLayout={onLayout}>
            {width > 0 && (
              <Svg width={width} height={HEIGHT} accessibilityLabel="Créditos usados por día">
                {ticks.map((t) => (
                  <G key={t}>
                    <Line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={CHART_COLORS.grid} strokeWidth={1} />
                    <SvgText x={M.left - 6} y={y(t) + 3} textAnchor="end" fontSize={9} fill={CHART_COLORS.axis}>
                      {formatCredits(t)}
                    </SvgText>
                  </G>
                ))}

                {data.map((d, i) => {
                  const cx = M.left + i * slot + slot / 2;
                  const x = cx - barW / 2;
                  const active = selected === i;
                  // Segmentos de abajo hacia arriba, en el orden fijo de las acciones
                  const segments = CREDIT_ACTIONS.map((a) => ({ action: a, value: d.byAction[a] ?? 0 })).filter((s) => s.value > 0);
                  let base = 0;
                  return (
                    <G key={d.day}>
                      {active && (
                        <Rect x={cx - slot / 2 + 1} y={M.top - 14} width={Math.max(slot - 2, 1)} height={innerH + 14} rx={6} fill={CHART_COLORS.hover} />
                      )}
                      {segments.map((s, k) => {
                        const y0 = y(base);
                        base += s.value;
                        const y1 = y(base);
                        // Hueco del color del fondo bajo cada segmento que va encima de otro (si alcanza a verse)
                        const gap = k > 0 && y0 - y1 > GAP + 1 ? GAP : 0;
                        const h = Math.max(y0 - y1 - gap, 1);
                        const color = USAGE_ACTIONS[s.action].color;
                        // Solo el de arriba lleva las esquinas redondeadas
                        return k === segments.length - 1 ? (
                          <Path key={s.action} d={topRoundedBar(x, y1, barW, h)} fill={color} />
                        ) : (
                          <Rect key={s.action} x={x} y={y1} width={barW} height={h} fill={color} />
                        );
                      })}
                      {showLabel(i) && (
                        <SvgText
                          x={cx}
                          y={HEIGHT - 8}
                          // Cerca de los bordes la fecha se alinea hacia adentro para que no se corte
                          textAnchor={cx + 20 > width ? 'end' : cx - 20 < M.left ? 'start' : 'middle'}
                          fontSize={10}
                          fontWeight={active ? 'bold' : 'normal'}
                          fill={active ? CHART_COLORS.labelStrong : CHART_COLORS.label}
                        >
                          {n <= 7 ? shortWeekday(d.day) : shortDate(d.day)}
                        </SvgText>
                      )}
                      <Rect
                        x={cx - slot / 2}
                        y={0}
                        width={slot}
                        height={HEIGHT}
                        fill="transparent"
                        onPress={() => setSelected(active ? null : i)}
                      />
                    </G>
                  );
                })}

                {/* Créditos diarios del plan: hasta dónde llega un día (su valor va en la leyenda, para no tapar barras) */}
                <Line
                  x1={M.left}
                  x2={width - M.right}
                  y1={limitY}
                  y2={limitY}
                  stroke="#737373"
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                  pointerEvents="none"
                />
              </Svg>
            )}

            {point ? (
              <ChartDetail>
                <Text className="mb-0.5 text-xs font-bold text-white">
                  {longDate(point.day).charAt(0).toUpperCase() + longDate(point.day).slice(1)}
                </Text>
                {point.credits === 0 ? (
                  <Text className="text-xs text-neutral-300">Sin uso</Text>
                ) : (
                  <>
                    {CREDIT_ACTIONS.filter((a) => (point.byAction[a] ?? 0) > 0).map((a) => (
                      <DetailRow
                        key={a}
                        color={USAGE_ACTIONS[a].color}
                        label={USAGE_ACTIONS[a].label}
                        value={formatCredits(point.byAction[a] ?? 0)}
                      />
                    ))}
                    <DetailRow label="Total" value={`${formatCredits(point.credits)} créditos`} strong />
                  </>
                )}
              </ChartDetail>
            ) : (
              <Text className="mt-2 text-center text-[11px] text-neutral-400">Toca un día para ver el detalle.</Text>
            )}
          </View>
        </>
      )}
    </ChartCard>
  );
}
