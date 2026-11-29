// Export « Liste des joueurs » de Moja : une ligne par joueur et par épreuve.
// Les lignes sont regroupées par joueur (numéro de licence).

import { normalizePhone, type Phone } from './phone';
import { fold, keyOf } from './text';
import type { Rows } from './sheet';

export type Field =
  | 'lastName'
  | 'firstName'
  | 'birthDate'
  | 'ageCategory'
  | 'ranking'
  | 'licence'
  | 'licenceYear'
  | 'club'
  | 'event'
  | 'phone'
  | 'amountPaid'
  | 'amountDue'
  | 'registeredAt'
  | 'online'
  | 'status'
  | 'email'
  | 'comments';

/** Noms de colonnes reconnus (comparés sans accents, espaces ni ponctuation). */
const ALIASES: Record<Field, string[]> = {
  lastName: ['nom', 'nomdefamille'],
  firstName: ['prenom'],
  birthDate: ['datedenaissance', 'naissance'],
  ageCategory: ['categoriedage', 'categorie'],
  ranking: ['classementinscription', 'classement', 'classementactuel'],
  licence: ['licence', 'numerodelicence', 'nlicence', 'nodelicence'],
  licenceYear: ['millesimelicence', 'millesime'],
  club: ['club', 'nomduclub'],
  event: ['epreuve', 'epreuves'],
  phone: ['telephoneportable', 'telephone', 'portable', 'mobile', 'tel'],
  amountPaid: ['montantpaye'],
  amountDue: ['montantdu'],
  registeredAt: ['datedinscription', 'dateinscription'],
  online: ['inscriptionenligne'],
  status: ['statutinscription', 'statut'],
  email: ['adressemail', 'email', 'mail', 'courriel', 'adresseemail'],
  comments: ['commentaires', 'commentaire'],
};

/** Libellé affiché de chaque champ. */
export const FIELD_LABELS: Record<Field, string> = {
  lastName: 'Nom',
  firstName: 'Prénom',
  birthDate: 'Date de naissance',
  ageCategory: "Catégorie d'âge",
  ranking: 'Classement',
  licence: 'Licence',
  licenceYear: 'Millésime licence',
  club: 'Club',
  event: 'Épreuve',
  phone: 'Téléphone',
  amountPaid: 'Montant payé',
  amountDue: 'Montant dû',
  registeredAt: "Date d'inscription",
  online: 'Inscription en ligne',
  status: 'Statut',
  email: 'E-mail',
  comments: 'Commentaires',
};

/** Inscription à une épreuve. */
export interface Entry {
  event: string;
  status: string;
  ranking: string;
  amountPaid: number | null;
  amountDue: number | null;
  registeredAt: string;
  online: string;
}

export type Civility = 'M.' | 'Mme' | '';

/** Joueur tel qu'il sort de l'import (sans identifiant de stockage). */
export interface PlayerData {
  /** Identifiant stable d'un import à l'autre : la licence, sinon nom, prénom et date de naissance. */
  key: string;
  lastName: string;
  firstName: string;
  civility: Civility;
  birthDate: string;
  ageCategory: string;
  ranking: string;
  licence: string;
  licenceYear: string;
  club: string;
  phoneRaw: string;
  phone: Phone | null;
  email: string;
  comments: string;
  entries: Entry[];
  /** Colonnes non reconnues, par nom de colonne. */
  extra: Record<string, string>;
}

export interface ImportResult {
  headers: string[];
  /** Champs reconnus, et la colonne qui leur correspond. */
  recognized: Partial<Record<Field, string>>;
  /** Colonnes conservées telles quelles. */
  extraColumns: string[];
  players: PlayerData[];
  /** Nombre de lignes du fichier (hors en-tête). */
  rowCount: number;
  events: string[];
}

export class ImportError extends Error {}

function mapHeaders(headers: string[]): { byField: Partial<Record<Field, number>>; extra: number[] } {
  const byField: Partial<Record<Field, number>> = {};
  const extra: number[] = [];
  headers.forEach((h, i) => {
    const k = keyOf(h);
    const field = (Object.keys(ALIASES) as Field[]).find((f) => byField[f] === undefined && ALIASES[f].includes(k));
    if (field) byField[field] = i;
    else if (h.trim()) extra.push(i);
  });
  return { byField, extra };
}

/** « 22.0 », « 22,50 », « 22 € » → nombre ; vide → null. */
export function parseAmount(s: string): number | null {
  const t = s.replace(/\s|€/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Civilité déduite des épreuves : « Dames » → Mme, « Messieurs » → M. */
export function civilityFrom(events: string[]): Civility {
  let men = false;
  let women = false;
  for (const e of events) {
    const f = fold(e);
    if (f.includes('mixte')) continue;
    if (/\b(dames|femmes|filles)\b/.test(f)) women = true;
    if (/\b(messieurs|hommes|garcons)\b/.test(f)) men = true;
  }
  if (men === women) return '';
  return men ? 'M.' : 'Mme';
}

/** Première ligne qui ressemble à un en-tête (contient « Nom » et « Prénom »). */
function headerRow(rows: Rows): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const keys = rows[i].map(keyOf);
    if (keys.includes('nom') && keys.includes('prenom')) return i;
  }
  return -1;
}

export function parseMoja(rows: Rows): ImportResult {
  const h = headerRow(rows);
  if (h < 0) throw new ImportError("Ce fichier ne ressemble pas à une liste de joueurs Moja : les colonnes « Nom » et « Prénom » sont introuvables.");
  const headers = rows[h].map((c) => c.trim());
  const { byField, extra } = mapHeaders(headers);
  const data = rows.slice(h + 1);

  const players = new Map<string, PlayerData>();
  for (const r of data) {
    const get = (f: Field) => (byField[f] === undefined ? '' : (r[byField[f]!] ?? '').trim());
    const lastName = get('lastName');
    const firstName = get('firstName');
    if (!lastName && !firstName) continue;

    const licence = get('licence');
    const key = licence ? `L${licence.replace(/^0+/, '')}` : `N${keyOf(`${lastName} ${firstName} ${get('birthDate')}`)}`;
    const entry: Entry = {
      event: get('event'),
      status: get('status'),
      ranking: get('ranking'),
      amountPaid: parseAmount(get('amountPaid')),
      amountDue: parseAmount(get('amountDue')),
      registeredAt: get('registeredAt'),
      online: get('online'),
    };

    const existing = players.get(key);
    if (existing) {
      existing.entries.push(entry);
      // Complète les champs vides avec la ligne suivante.
      if (!existing.phoneRaw && get('phone')) {
        existing.phoneRaw = get('phone');
        existing.phone = normalizePhone(existing.phoneRaw);
      }
      if (!existing.email) existing.email = get('email');
      const c = get('comments');
      if (c && !existing.comments.includes(c)) existing.comments = existing.comments ? `${existing.comments}\n${c}` : c;
      continue;
    }

    const phoneRaw = get('phone');
    players.set(key, {
      key,
      lastName,
      firstName,
      civility: '',
      birthDate: get('birthDate'),
      ageCategory: get('ageCategory'),
      ranking: get('ranking'),
      licence,
      licenceYear: get('licenceYear'),
      club: get('club'),
      phoneRaw,
      phone: normalizePhone(phoneRaw),
      email: get('email'),
      comments: get('comments'),
      entries: [entry],
      extra: Object.fromEntries(extra.map((i) => [headers[i], (r[i] ?? '').trim()])),
    });
  }

  const list = [...players.values()];
  for (const p of list) p.civility = civilityFrom(p.entries.map((e) => e.event));
  list.sort((a, b) => fold(`${a.lastName} ${a.firstName}`).localeCompare(fold(`${b.lastName} ${b.firstName}`)));

  const events = [...new Set(list.flatMap((p) => p.entries.map((e) => e.event)).filter(Boolean))].sort();

  return {
    headers,
    recognized: Object.fromEntries(Object.entries(byField).map(([f, i]) => [f, headers[i!]])) as Partial<Record<Field, string>>,
    extraColumns: extra.map((i) => headers[i]),
    players: list,
    rowCount: data.filter((r) => r.some((c) => c.trim())).length,
    events,
  };
}

/** Totaux d'un joueur, toutes épreuves confondues. */
export function amounts(p: Pick<PlayerData, 'entries'>): { paid: number; due: number; remaining: number } {
  const paid = p.entries.reduce((s, e) => s + (e.amountPaid ?? 0), 0);
  const due = p.entries.reduce((s, e) => s + (e.amountDue ?? 0), 0);
  return { paid, due, remaining: Math.max(0, Math.round((due - paid) * 100) / 100) };
}

export const eventsOf = (p: Pick<PlayerData, 'entries'>) => p.entries.map((e) => e.event).filter(Boolean);

/** Différences entre deux imports d'un même tournoi. */
export interface ImportDiff {
  added: PlayerData[];
  removed: PlayerData[];
  changed: { before: PlayerData; after: PlayerData; fields: string[] }[];
}

/** Champs comparés d'un import à l'autre, avec leur libellé. */
const COMPARED: [string, (p: PlayerData) => string][] = [
  ['Téléphone', (p) => p.phone?.e164 ?? p.phoneRaw],
  ['E-mail', (p) => p.email],
  ['Classement', (p) => p.ranking],
  ['Club', (p) => p.club],
  ['Épreuves', (p) => eventsOf(p).join(', ')],
  ['Statut', (p) => p.entries.map((e) => e.status).join(', ')],
  ['Paiement', (p) => JSON.stringify(amounts(p))],
  ['Commentaires', (p) => p.comments],
];

export function diffPlayers(before: PlayerData[], after: PlayerData[]): ImportDiff {
  const old = new Map(before.map((p) => [p.key, p]));
  const next = new Map(after.map((p) => [p.key, p]));
  const diff: ImportDiff = { added: [], removed: [], changed: [] };
  for (const p of after) {
    const b = old.get(p.key);
    if (!b) diff.added.push(p);
    else {
      const fields = COMPARED.filter(([, get]) => get(b) !== get(p)).map(([label]) => label);
      if (fields.length) diff.changed.push({ before: b, after: p, fields });
    }
  }
  for (const p of before) if (!next.has(p.key)) diff.removed.push(p);
  return diff;
}
