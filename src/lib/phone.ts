// Numéros de téléphone : normalisation au format international (E.164) et affichage.

import { parsePhoneNumberFromString, type CountryCode, type PhoneNumber } from 'libphonenumber-js/max';

/** Départements et collectivités d'outre-mer : leurs numéros s'écrivent aussi en 06… */
const OVERSEAS: CountryCode[] = ['GP', 'GF', 'MQ', 'RE', 'YT', 'PM', 'BL', 'MF'];

export type PhoneKind = 'mobile' | 'fixed' | 'other';

export interface Phone {
  /** Format international, par exemple +33612345678. */
  e164: string;
  kind: PhoneKind;
  /** Pays du numéro (FR, BE…). */
  country: string;
}

function kindOf(p: PhoneNumber): PhoneKind {
  const t = p.getType();
  if (t === 'MOBILE' || t === 'FIXED_LINE_OR_MOBILE') return 'mobile';
  if (t === 'FIXED_LINE' || t === 'VOIP') return 'fixed';
  return 'other';
}

function parseValid(s: string, country: CountryCode): PhoneNumber | null {
  const p = parsePhoneNumberFromString(s, country);
  return p && p.isValid() ? p : null;
}

/**
 * Normalise un numéro saisi dans Moja : « 06 12 34 56 78 », « +33612345678 », « 33612345678 »,
 * « 330612345678 », « 0032 470 12 34 56 », numéros d'outre-mer (0694… pour la Guyane).
 * Renvoie null si le numéro est absent ou invalide.
 */
export function normalizePhone(raw: string | undefined | null, country: CountryCode = 'FR'): Phone | null {
  let s = (raw ?? '').trim().replace(/[\s.\-()/]/g, '');
  if (!s) return null;
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  // Indicatif sans « + » : 33612345678, ou avec le 0 en trop : 330612345678, +330612345678.
  if (/^\+?330\d{9}$/.test(s)) s = `+33${s.slice(s.startsWith('+') ? 4 : 3)}`;
  else if (/^33\d{9}$/.test(s)) s = `+${s}`;

  let p = parseValid(s, country);
  if (!p) {
    // Numéro d'outre-mer écrit comme un numéro de métropole (0694… ou +33694…).
    const national = s.startsWith('+33') ? `0${s.slice(3)}` : s;
    if (/^0\d{9}$/.test(national)) {
      for (const c of OVERSEAS) {
        p = parseValid(national, c);
        if (p) break;
      }
    }
  }
  if (!p) return null;
  return { e164: p.number, kind: kindOf(p), country: p.country ?? '' };
}

/** Affichage : « 06 12 34 56 78 » pour la France, « +32 470 12 34 56 » sinon. */
export function formatPhone(e164: string): string {
  const p = parsePhoneNumberFromString(e164);
  if (!p) return e164;
  return p.country === 'FR' ? p.formatNational() : p.formatInternational();
}
