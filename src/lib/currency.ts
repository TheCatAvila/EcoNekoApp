const clpFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

export const formatCLP = (amount: number | null | undefined) => clpFormatter.format(amount ?? 0);

const oneDecimal = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });

/** "$1,2 M", "$350 mil", "$900": para ejes y etiquetas cortas de gráficos. */
export const formatCompactCLP = (amount: number | null | undefined) => {
  const value = amount ?? 0;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${oneDecimal.format(abs / 1_000_000)} M`;
  if (abs >= 1_000) return `${sign}$${oneDecimal.format(Math.round(abs / 1_000))} mil`;
  return `${sign}$${oneDecimal.format(abs)}`;
};
