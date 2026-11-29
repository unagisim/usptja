// SMS par l'application Messages du téléphone : USPTJA prépare les numéros et le texte,
// l'utilisateur appuie sur « Envoyer ». Aucun service extérieur.

import { eventsOf, type PlayerData } from './moja';
import { fold } from './text';

export const isIOS = (ua = navigator.userAgent) => /iPhone|iPad|iPod/i.test(ua);
export const isMobile = (ua = navigator.userAgent) => /Android|iPhone|iPad|iPod/i.test(ua);

/**
 * Lien qui ouvre l'application Messages avec un ou plusieurs destinataires et le texte.
 * Android : sms:num1,num2?body=… ; iPhone : sms:num&body=… (un seul) ou sms://open?addresses=…&body=… (plusieurs).
 */
export function smsLink(to: string | string[], body = '', ios = isIOS()): string {
  const list = Array.isArray(to) ? to : [to];
  const text = body ? encodeURIComponent(body) : '';
  if (ios) {
    if (list.length > 1) return `sms://open?addresses=${list.join(',')}${text ? `&body=${text}` : ''}`;
    return `sms:${list[0]}${text ? `&body=${text}` : ''}`;
  }
  return `sms:${list.join(',')}${text ? `?body=${text}` : ''}`;
}

/** Découpe une liste en paquets (les applications Messages limitent le nombre de destinataires). */
export function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// --- Texte personnalisé ---

export interface Variable {
  name: string;
  get: (p: PlayerData, tournament: string) => string;
}

export const VARIABLES: Variable[] = [
  { name: 'prénom', get: (p) => p.firstName },
  { name: 'nom', get: (p) => p.lastName },
  { name: 'civilité', get: (p) => p.civility },
  { name: 'classement', get: (p) => p.ranking || 'NC' },
  { name: 'club', get: (p) => p.club },
  { name: 'tableau', get: (p) => eventsOf(p).join(', ') },
  { name: 'tournoi', get: (_p, t) => t },
];

const varKey = (s: string) => fold(s).replace(/\s+/g, ' ').trim();
const BY_KEY = new Map(VARIABLES.map((v) => [varKey(v.name), v]));

/** Le texte contient-il des données à remplacer, comme {prénom} ? */
export const hasVariables = (text: string) => /\{[^{}\n]+\}/.test(text);

export interface Rendered {
  text: string;
  /** Données vides pour ce joueur. */
  empty: string[];
  /** Noms inconnus entre accolades (faute de frappe). */
  unknown: string[];
}

/** Remplace {prénom}, {nom}… par les données du joueur (accents et majuscules indifférents). */
export function render(template: string, p: PlayerData, tournament: string): Rendered {
  const empty: string[] = [];
  const unknown: string[] = [];
  const text = template.replace(/\{([^{}\n]+)\}/g, (m, name: string) => {
    const v = BY_KEY.get(varKey(name));
    if (!v) {
      unknown.push(name);
      return m;
    }
    const value = v.get(p, tournament);
    if (!value) empty.push(name);
    return value;
  });
  return { text: text.replace(/ {2,}/g, ' ').replace(/ +,/g, ','), empty, unknown };
}
