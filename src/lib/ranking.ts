// Ordre des classements FFT, du plus faible au meilleur.

const ORDER = [
  'NC', '40', '30/5', '30/4', '30/3', '30/2', '30/1', '30', '15/5', '15/4', '15/3', '15/2', '15/1', '15',
  '5/6', '4/6', '3/6', '2/6', '1/6', '0', '-2/6', '-4/6', '-15', '-30',
];

/** Écriture commune d'un classement : « 15/2  » → « 15/2 », « nc » → « NC ». */
export const normalizeRanking = (r: string) => r.trim().toUpperCase().replace(/\s+/g, '');

/** Le texte est-il un classement FFT (15/2, NC, -2/6, N60…) ? */
export const isRanking = (r: string) => rankValue(r) >= 0;

/** Rang d'un classement : plus il est grand, meilleur est le joueur. Numérotés (N60, T…) en tête. */
export function rankValue(r: string): number {
  const s = normalizeRanking(r);
  const i = ORDER.indexOf(s);
  if (i >= 0) return i;
  const n = s.match(/^[NT]°?(\d+)$/);
  if (n) return 1000 - Number(n[1]);
  return -1;
}

/** Comparaison pour un tri du meilleur au plus faible. */
export const byRanking = (a: string, b: string) => rankValue(b) - rankValue(a);
