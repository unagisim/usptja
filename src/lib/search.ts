// Recherche d'un joueur : par nom, prénom, club, classement, licence ou numéro de téléphone.
// Un numéro se retrouve quelle que soit sa notation : 06.23.45.25.52, 06 23 45 25 52,
// 06/23/45/25/52, +33 6 23 45 25 52, 0033623452552…

import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { eventsOf, type PlayerData } from './moja';
import { isRanking, normalizeRanking } from './ranking';
import { fold } from './text';

/** Formes d'un numéro à comparer, en chiffres seuls : international (33623452552) et national (0623452552). */
export function phoneKeys(p: Pick<PlayerData, 'phone' | 'phoneRaw'>): string[] {
  const keys = new Set<string>();
  const raw = p.phoneRaw.replace(/\D/g, '');
  if (raw) keys.add(raw);
  if (p.phone) {
    keys.add(p.phone.e164.slice(1));
    const parsed = parsePhoneNumberFromString(p.phone.e164);
    if (parsed) keys.add(`0${parsed.nationalNumber}`);
  }
  return [...keys];
}

/**
 * Recherche numérique : pas de lettre et au moins 3 chiffres. Renvoie les chiffres à chercher,
 * avec l'indicatif ramené à sa forme sans « + » (+33 6… → 336…, 0033 6… → 336…, +33 06… → 336…).
 */
export function numericQuery(query: string): string | null {
  if (/\p{L}/u.test(query)) return null;
  // Classement (15/2, 30/1, -2/6) : recherche par mots.
  if (/^\s*-?\d{1,2}\s*\/\s*\d\s*$/.test(query)) return null;
  let q = query.trim().replace(/[^\d+]/g, '');
  if (q.startsWith('00')) q = `+${q.slice(2)}`;
  const international = q.startsWith('+');
  let digits = q.replace(/\D/g, '');
  // +33 suivi du 0 national : +33 06 23… → 33623…
  if (international && digits.startsWith('330')) digits = `33${digits.slice(3)}`;
  return digits.length >= 3 ? digits : null;
}

/** Mots qui désignent le sexe du joueur dans la recherche. */
const SEX_WORDS: Record<string, string> = { 'M.': 'messieurs homme hommes masculin', Mme: 'dames dame femme femmes feminin' };

/** Texte dans lequel on cherche : identité, licence, club, tableaux (épreuves), sexe et commentaires. */
function haystack(p: PlayerData): string {
  return fold(
    [p.lastName, p.firstName, p.licence, p.club, ...eventsOf(p), SEX_WORDS[p.civility] ?? '', p.comments].join(' '),
  );
}

/**
 * Le joueur correspond-il à la recherche ? Chaque mot doit être trouvé. Un mot qui est un
 * classement (15/2, 30, NC) désigne exactement ce classement : « 30 » ne trouve pas les 30/1.
 */
export function matchesPlayer(p: PlayerData, query: string, keys: string[] = phoneKeys(p)): boolean {
  const digits = numericQuery(query);
  if (digits !== null) {
    if (p.licence.replace(/\D/g, '').includes(digits)) return true;
    return keys.some((k) => k.includes(digits));
  }
  const words = query.split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const h = haystack(p);
  const ranking = normalizeRanking(p.ranking || 'NC');
  return words.every((w) => (isRanking(w) ? normalizeRanking(w) === ranking : h.includes(fold(w))));
}
