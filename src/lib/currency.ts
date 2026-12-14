const clpFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});

/** "$185.430" / "-$1.514.667" (en Android, Intl deja el signo después del "$": "$-1.514.667"). */
export const formatCLP = (amount: number | null | undefined) => {
  const value = Math.round(amount ?? 0) || 0; // sin "-$0"
  return value < 0 ? `-${clpFormatter.format(-value)}` : clpFormatter.format(value);
};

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
