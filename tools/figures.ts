// Small sums and tables for the reports of runs.ts and lab.ts.
export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: readonly number[]): number => (xs.length > 0 ? sum(xs) / xs.length : 0);
/** The value a share `p` of the way up. */
export const rank = (xs: readonly number[], p: number): number =>
  [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))] ?? 0;
export const share = <T>(xs: readonly T[], of: (x: T) => boolean): number => (xs.length > 0 ? xs.filter(of).length / xs.length : 0);

export const pct = (x: number): string => `${Math.round(x * 100)}%`;
/** Least, middle and most. */
export const spread = (xs: readonly number[]): string => [0, 0.5, 1].map((p) => rank(xs, p).toFixed(0)).join('-');
/** A figure for each night, or a dash where nobody got so far. */
export const nightly = (nights: readonly (readonly number[])[], digits: number): string =>
  nights.map((xs) => (xs.length > 0 ? mean(xs).toFixed(digits) : '-')).join(' ');
/** Rows set out in columns, the first to the left and the rest to the right. */
export function aligned(rows: readonly (readonly string[])[]): string[] {
  const wide = rows[0]!.map((_, i) => Math.max(...rows.map((row) => row[i]!.length)));
  return rows.map((row) => `    ${row.map((x, i) => (i === 0 ? x.padEnd(wide[i]!) : x.padStart(wide[i]! + 2))).join('')}`);
}
