// src/lib/query.ts
// URLSearchParams tiene soporte limitado en React Native: el query se arma a mano.

type QueryValue = string | number | boolean | null | undefined;

/** { a: 1, b: 'x y', c: undefined } → "a=1&b=x%20y" (omite null/undefined/''). */
export function buildQuery(params: Record<string, QueryValue>): string {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&');
}
