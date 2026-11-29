// Messages : variables {prénom}, {nom}…, remplacement pour chaque joueur, comptage des SMS.

import { amounts, eventsOf, type PlayerData } from './moja';
import { formatPhone } from './phone';
import { euros, fold } from './text';

export interface TournamentInfo {
  name: string;
  startDate?: string;
  endDate?: string;
}

export interface Variable {
  /** Nom à écrire entre accolades. */
  name: string;
  get: (p: PlayerData, t: TournamentInfo) => string;
}

const frDate = (iso?: string) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export const VARIABLES: Variable[] = [
  { name: 'civilité', get: (p) => p.civility },
  { name: 'prénom', get: (p) => p.firstName },
  { name: 'nom', get: (p) => p.lastName },
  { name: 'classement', get: (p) => p.ranking },
  { name: 'club', get: (p) => p.club },
  { name: 'épreuves', get: (p) => eventsOf(p).join(', ') },
  { name: 'tournoi', get: (_p, t) => t.name },
  { name: 'début du tournoi', get: (_p, t) => frDate(t.startDate) },
  { name: 'fin du tournoi', get: (_p, t) => frDate(t.endDate) },
  { name: 'reste à payer', get: (p) => euros(amounts(p).remaining) },
  { name: 'montant dû', get: (p) => euros(amounts(p).due) },
  { name: 'montant payé', get: (p) => euros(amounts(p).paid) },
  { name: 'licence', get: (p) => p.licence },
  { name: "catégorie d'âge", get: (p) => p.ageCategory },
  { name: 'date de naissance', get: (p) => p.birthDate },
  { name: 'statut', get: (p) => [...new Set(p.entries.map((e) => e.status).filter(Boolean))].join(', ') },
  { name: 'téléphone', get: (p) => (p.phone ? formatPhone(p.phone.e164) : p.phoneRaw) },
  { name: 'e-mail', get: (p) => p.email },
];

/** Comparaison des noms de variables : sans accents, majuscules ni espaces en trop. */
const varKey = (s: string) => fold(s).replace(/\s+/g, ' ').trim();

const BY_KEY = new Map(VARIABLES.map((v) => [varKey(v.name), v]));

/** Variables proposées : les variables fixes, puis les colonnes en plus du fichier Moja. */
export function variableNames(extraColumns: string[] = []): string[] {
  return [...VARIABLES.map((v) => v.name), ...extraColumns.filter((c) => !BY_KEY.has(varKey(c)))];
}

export interface Rendered {
  text: string;
  /** Variables vides pour ce joueur. */
  empty: string[];
  /** Variables inconnues (faute de frappe). */
  unknown: string[];
}

/** Remplace les variables du modèle par les données du joueur. */
export function render(template: string, p: PlayerData, t: TournamentInfo): Rendered {
  const empty: string[] = [];
  const unknown: string[] = [];
  const extra = new Map(Object.entries(p.extra).map(([k, v]) => [varKey(k), v]));
  const text = template.replace(/\{([^{}\n]+)\}/g, (m, name: string) => {
    const k = varKey(name);
    const v = BY_KEY.get(k);
    let value: string | undefined;
    if (v) value = v.get(p, t);
    else if (extra.has(k)) value = extra.get(k);
    else {
      unknown.push(name);
      return m;
    }
    if (!value) empty.push(name);
    return value ?? '';
  });
  // Espaces doublés par une variable vide (« Bonjour  , »).
  return { text: text.replace(/ {2,}/g, ' ').replace(/ +,/g, ','), empty, unknown };
}

// --- Comptage des SMS -------------------------------------------------------------------------

/** Alphabet GSM 03.38 : 160 caractères par SMS. Hors de cet alphabet, 70 seulement. */
const GSM = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
);
/** Caractères GSM qui comptent double. */
const GSM_EXT = new Set('^{}\\[~]|€\f');

export interface SmsCount {
  chars: number;
  segments: number;
  /** true si le texte ne tient pas dans l'alphabet GSM (70 caractères par SMS). */
  unicode: boolean;
  /** Caractères qui font passer en mode 70 caractères. */
  offending: string[];
}

export function smsCount(text: string): SmsCount {
  const chars = [...text];
  const offending = [...new Set(chars.filter((c) => !GSM.has(c) && !GSM_EXT.has(c)))];
  if (!offending.length) {
    const septets = chars.reduce((n, c) => n + (GSM_EXT.has(c) ? 2 : 1), 0);
    return { chars: septets, segments: septets === 0 ? 0 : septets <= 160 ? 1 : Math.ceil(septets / 153), unicode: false, offending };
  }
  // UCS-2 : un emoji compte pour 2.
  const units = text.length;
  return { chars: units, segments: units <= 70 ? 1 : Math.ceil(units / 67), unicode: true, offending };
}

const REPLACEMENTS: Record<string, string> = {
  '’': "'",
  '‘': "'",
  '«': '"',
  '»': '"',
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '…': '...',
  'œ': 'oe',
  'Œ': 'OE',
  ' ': ' ',
  ' ': ' ',
  'ç': 'c',
};

/** Remplace les caractères hors alphabet GSM par leur forme simple (ê → e, ç → c) ; supprime les emojis. */
export function simplify(text: string): string {
  let out = '';
  for (const c of text) {
    if (GSM.has(c) || GSM_EXT.has(c)) out += c;
    else if (REPLACEMENTS[c] !== undefined) out += REPLACEMENTS[c];
    else {
      const base = c.normalize('NFD').replace(/[̀-ͯ]/g, '');
      if ([...base].every((b) => GSM.has(b))) out += base;
    }
  }
  return out;
}
