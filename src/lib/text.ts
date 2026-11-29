// Outils de texte communs.

/** Minuscules sans accents, pour comparer « Épreuve » et « epreuve ». */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Clé de comparaison : sans accents, sans espaces ni ponctuation. « Date d'inscription » → « datedinscription ». */
export const keyOf = (s: string) => fold(s).replace(/[^a-z0-9]/g, '');

/** Tous les mots de la recherche doivent être trouvés, dans n'importe quel ordre. */
export function matchesWords(haystack: string, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = fold(haystack);
  return words.every((w) => h.includes(w));
}

/** Montant en euros : « 22 € », « 22,50 € ». */
export function euros(n: number): string {
  return `${n.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Copie simple : les objets réactifs de Svelte ne peuvent pas être stockés tels quels. */
export const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
