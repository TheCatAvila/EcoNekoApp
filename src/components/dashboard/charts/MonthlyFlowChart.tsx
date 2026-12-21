import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { formatCLP, formatCompactCLP } from '../../../lib/currency';
import { niceScale, topRoundedBar, type MonthlyFlowPoint } from '../../../lib/chartCalculations';
import { CHART_COLORS, ChartFrame, ChartDetail, ChartEmpty, DetailRow, LegendItem, TAP_HINT, useLayoutWidth } from './chartKit';

const HEIGHT = 200;
const M = { top: 12, right: 4, bottom: 26, left: 52 };

export default function MonthlyFlowChart({ data, bare }: { data: MonthlyFlowPoint[]; bare?: boolean }) {
  const { width, onLayout } = useLayoutWidth();
  const [selected, setSelected] = useState<number | null>(null);

  const hasData = data.some((d) => d.income > 0 || d.expense > 0);
  const { max, ticks } = niceScale(Math.max(...data.map((d) => Math.max(d.income, d.expense)), 0));

  const innerW = Math.max(width - M.left - M.right, 0);
  const innerH = HEIGHT - M.top - M.bottom;
  const groupW = data.length > 0 ? innerW / data.length : 0;
  const barW = Math.max(Math.min(20, groupW * 0.3), 4);
  const gap = 2;
  const y = (v: number) => M.top + innerH - (v / max) * innerH;

  const totals = data.reduce(
    (acc, d) => ({ income: acc.income + d.income, expense: acc.expense + d.expense }),
    { income: 0, expense: 0 },
  );
  const balance = totals.income - totals.expense;
  const point = selected != null ? data[selected] : null;

  return (
    <ChartFrame
      bare={bare}
      title="Ganaste vs gastaste"
      subtitle={`Últimos ${data.length} meses · te sobró en total ${balance >= 0 ? '+' : ''}${formatCLP(balance)}`}
      actions={
        <View className="flex-row gap-3">
          <LegendItem color={CHART_COLORS.income} label="Ganaste" />
          <LegendItem color={CHART_COLORS.expense} label="Gastaste" />
        </View>
      }
    >
      {!hasData ? (
        <ChartEmpty>Aún no hay ingresos ni gastos en estos meses.</ChartEmpty>
      ) : (
        <View onLayout={onLayout}>
          {width > 0 && (
            <Svg width={width} height={HEIGHT} accessibilityLabel="Gráfico de lo que ganaste y gastaste por mes">
              {/* Grilla + eje Y */}
              {ticks.map((t) => (
                <G key={t}>
                  <Line
                    x1={M.left}
                    x2={width - M.right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke={t === 0 ? CHART_COLORS.axis : CHART_COLORS.grid}
                    strokeWidth={1}
                  />
                  <SvgText x={M.left - 6} y={y(t) + 3} textAnchor="end" fontSize={9} fill={CHART_COLORS.axis}>
                    {formatCompactCLP(t)}
                  </SvgText>
                </G>
              ))}

              {data.map((d, i) => {
                const gx = M.left + i * groupW;
                const cx = gx + groupW / 2;
                const isActive = selected === i;
                const dim = selected != null && !isActive;
                return (
                  <G key={d.key} opacity={dim ? 0.45 : 1}>
                    {isActive && <Rect x={gx + 2} y={M.top} width={groupW - 4} height={innerH} rx={8} fill={CHART_COLORS.hover} />}
                    <Path d={topRoundedBar(cx - barW - gap / 2, y(d.income), barW, y(0) - y(d.income))} fill={CHART_COLORS.income} />
                    <Path d={topRoundedBar(cx + gap / 2, y(d.expense), barW, y(0) - y(d.expense))} fill={CHART_COLORS.expense} />
                    <SvgText
                      x={cx}
                      y={HEIGHT - 8}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={isActive ? 'bold' : 'normal'}
                      fill={isActive ? CHART_COLORS.labelStrong : CHART_COLORS.label}
                    >
                      {`${d.label}${d.incomplete ? '*' : ''}`}
                    </SvgText>
                    {/* Zona táctil más grande que las barras */}
                    <Rect
                      x={gx}
                      y={0}
                      width={groupW}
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
              <Text className="mb-0.5 text-xs font-bold text-white">{point.fullLabel}</Text>
              <DetailRow color={CHART_COLORS.income} label="Ganaste" value={formatCLP(point.income)} />
              <DetailRow color={CHART_COLORS.expense} label="Gastaste" value={formatCLP(point.expense)} />
              {point.unclassified > 0 && <DetailRow label="· sin clasificar" value={formatCLP(point.unclassified)} />}
              <View className="mt-1 border-t border-neutral-700 pt-1">
                <DetailRow label={point.balance >= 0 ? 'Te sobró' : 'Te faltó'} value={`${point.balance >= 0 ? '+' : ''}${formatCLP(point.balance)}`} strong />
              </View>
              {point.incomplete && <Text className="text-[10px] text-neutral-400">* Datos incompletos</Text>}
            </ChartDetail>
          ) : (
            <Text className="mt-2 text-center text-[11px] text-neutral-400">{TAP_HINT}</Text>
          )}
        </View>
      )}
    </ChartFrame>
  );
}
