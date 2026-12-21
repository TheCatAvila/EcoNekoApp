import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { formatCLP, formatCompactCLP } from '../../../lib/currency';
import { niceScale, topRoundedBar, type WeekdayPoint } from '../../../lib/chartCalculations';
import { CHART_COLORS, ChartFrame, ChartDetail, ChartEmpty, DetailRow, TAP_HINT, useLayoutWidth } from './chartKit';

const HEIGHT = 180;
const M = { top: 18, right: 4, bottom: 26, left: 4 };

export default function WeekdaySpendingChart({
  data,
  periodLabel,
  bare,
}: {
  data: WeekdayPoint[];
  periodLabel: string;
  bare?: boolean;
}) {
  const { width, onLayout } = useLayoutWidth();
  const [selected, setSelected] = useState<number | null>(null);

  const grand = data.reduce((acc, d) => acc + d.total, 0);
  const top = data.reduce((best, d) => (d.total > best.total ? d : best), data[0]);
  const { max } = niceScale(Math.max(...data.map((d) => d.total), 0));

  const innerW = Math.max(width - M.left - M.right, 0);
  const innerH = HEIGHT - M.top - M.bottom;
  const slot = data.length > 0 ? innerW / data.length : 0;
  const barW = Math.max(Math.min(32, slot * 0.6), 6);
  const y = (v: number) => M.top + innerH - (v / max) * innerH;
  const point = selected != null ? data[selected] : null;

  return (
    <ChartFrame
      bare={bare}
      title="Días en que más gastas"
      subtitle={
        grand > 0 ? (
          <>
            Los <Text className="font-bold text-neutral-700">{top.plural}</Text> concentran el{' '}
            {Math.round((top.total / grand) * 100)}% de tu gasto · {periodLabel}
          </>
        ) : (
          periodLabel
        )
      }
    >
      {grand === 0 ? (
        <ChartEmpty>No hay gastos registrados en este periodo.</ChartEmpty>
      ) : (
        <View onLayout={onLayout}>
          {width > 0 && (
            <Svg width={width} height={HEIGHT} accessibilityLabel="Gasto por día de la semana">
              <Line x1={M.left} x2={width - M.right} y1={y(0)} y2={y(0)} stroke={CHART_COLORS.axis} strokeWidth={1} />
              {data.map((d, i) => {
                const cx = M.left + i * slot + slot / 2;
                const isTop = d.index === top.index;
                const isActive = selected === i;
                return (
                  <G key={d.index}>
                    {isActive && (
                      <Rect x={cx - slot / 2 + 2} y={M.top - 14} width={slot - 4} height={innerH + 14} rx={8} fill={CHART_COLORS.hover} />
                    )}
                    <Path
                      d={topRoundedBar(cx - barW / 2, y(d.total), barW, y(0) - y(d.total))}
                      fill={isTop ? CHART_COLORS.expense : CHART_COLORS.muted}
                    />
                    {/* Etiqueta directa solo en el día mayor */}
                    {isTop && (
                      <SvgText x={cx} y={y(d.total) - 5} textAnchor="middle" fontSize={9} fontWeight="bold" fill="#404040">
                        {formatCompactCLP(d.total)}
                      </SvgText>
                    )}
                    <SvgText
                      x={cx}
                      y={HEIGHT - 8}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={isTop || isActive ? 'bold' : 'normal'}
                      fill={isTop || isActive ? CHART_COLORS.labelStrong : CHART_COLORS.label}
                    >
                      {d.short}
                    </SvgText>
                    <Rect
                      x={cx - slot / 2}
                      y={0}
                      width={slot}
                      height={HEIGHT}
                      fill="transparent"
                      onPress={() => setSelected(isActive ? null : i)}
                    />
                  </G>
                );
              })}
            </Svg>
          )}

          {point ? (
            <ChartDetail>
              <Text className="mb-0.5 text-xs font-bold text-white">{point.long}</Text>
              <DetailRow label="Total gastado" value={formatCLP(point.total)} strong />
              <DetailRow label="Movimientos" value={String(point.count)} />
              <DetailRow label="Promedio" value={point.count > 0 ? formatCLP(Math.round(point.total / point.count)) : '—'} />
              <DetailRow label="Del total" value={`${Math.round((point.total / grand) * 100)}%`} />
            </ChartDetail>
          ) : (
            <Text className="mt-2 text-center text-[11px] text-neutral-400">{TAP_HINT}</Text>
          )}
        </View>
      )}
    </ChartFrame>
  );
}
