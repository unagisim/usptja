// Stockage local (IndexedDB via Dexie). Rien ne quitte l'appareil, sauf les SMS envoyés par httpSMS.

import Dexie, { type EntityTable } from 'dexie';
import type { PlayerData } from './moja';
import { plain, uid } from './text';

export interface Tournament {
  id: string;
  name: string;
  /** Dates au format AAAA-MM-JJ. */
  startDate: string;
  endDate: string;
  createdAt: number;
  importedAt: number;
  fileName: string;
  /** Colonnes du fichier Moja non reconnues, utilisables comme variables. */
  extraColumns: string[];
}

export interface Player extends PlayerData {
  id: string;
  tournamentId: string;
}

export interface Template {
  id: string;
  name: string;
  body: string;
  updatedAt: number;
}

export type Channel = 'httpsms' | 'native' | 'email';
/** queued : accepté par httpSMS ; opened : ouvert dans l'application SMS du téléphone ; error : échec. */
export type SendStatus = 'queued' | 'opened' | 'error';

export interface SentMessage {
  id: string;
  tournamentId: string;
  playerId: string;
  playerName: string;
  to: string;
  body: string;
  channel: Channel;
  status: SendStatus;
  error?: string;
  /** Identifiant du message chez httpSMS. */
  providerId?: string;
  at: number;
}

export type Theme = 'auto' | 'light' | 'dark' | 'sun';

export interface Settings {
  id: 'settings';
  theme: Theme;
  httpsmsKey: string;
  /** Numéro du téléphone passerelle httpSMS, au format international. */
  httpsmsFrom: string;
  /** Signature ajoutée en fin de message, si elle est remplie. */
  signature: string;
  /** Délai après la fin d'un tournoi au-delà duquel on propose de supprimer ses données. */
  purgeDays: number;
}

export const defaultSettings = (): Settings => ({
  id: 'settings',
  theme: 'auto',
  httpsmsKey: '',
  httpsmsFrom: '',
  signature: '',
  purgeDays: 30,
});

/** Exemples fournis au premier lancement. */
export const DEFAULT_TEMPLATES: Omit<Template, 'id' | 'updatedAt'>[] = [
  {
    name: 'Convocation',
    body: 'Bonjour {prénom}, votre match du tournoi {tournoi} ({épreuves}) est prévu le ... à ... Merci de confirmer votre présence par retour de SMS.',
  },
  {
    name: 'Reste à payer',
    body: "Bonjour {prénom}, il vous reste {reste à payer} à régler pour votre inscription au tournoi {tournoi}. Merci de passer à la table du juge-arbitre.",
  },
];

class AppDB extends Dexie {
  tournaments!: EntityTable<Tournament, 'id'>;
  players!: EntityTable<Player, 'id'>;
  templates!: EntityTable<Template, 'id'>;
  messages!: EntityTable<SentMessage, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor() {
    super('usptja');
    this.version(1).stores({
      tournaments: 'id, importedAt',
      players: 'id, tournamentId, [tournamentId+key]',
      templates: 'id, updatedAt',
      messages: 'id, tournamentId, playerId, at',
      settings: 'id',
    });
    this.on('populate', (tx) => {
      const now = Date.now();
      void tx.table('templates').bulkAdd(DEFAULT_TEMPLATES.map((t, i) => ({ ...t, id: uid(), updatedAt: now - i })));
    });
  }
}

export const db = new AppDB();

// --- Réglages ---

export async function loadSettings(): Promise<Settings> {
  return { ...defaultSettings(), ...(await db.settings.get('settings')) };
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put(plain(s));
}

// --- Tournois et joueurs ---

export const listTournaments = () => db.tournaments.orderBy('importedAt').reverse().toArray();
export const getTournament = (id: string) => db.tournaments.get(id);
export const listPlayers = (tournamentId: string) => db.players.where('tournamentId').equals(tournamentId).toArray();
export const getPlayer = (id: string) => db.players.get(id);

/** Crée un tournoi avec ses joueurs. */
export async function createTournament(
  info: Pick<Tournament, 'name' | 'startDate' | 'endDate' | 'fileName' | 'extraColumns'>,
  players: PlayerData[],
): Promise<string> {
  const id = uid();
  const now = Date.now();
  await db.transaction('rw', db.tournaments, db.players, async () => {
    await db.tournaments.add(plain({ ...info, id, createdAt: now, importedAt: now }));
    await db.players.bulkAdd(players.map((p) => plain({ ...p, id: uid(), tournamentId: id })));
  });
  return id;
}

/**
 * Remplace les joueurs d'un tournoi par un nouvel import. Un joueur déjà présent garde son
 * identifiant, et donc son historique de SMS.
 */
export async function reimportTournament(
  id: string,
  patch: Pick<Tournament, 'fileName' | 'extraColumns'>,
  players: PlayerData[],
): Promise<void> {
  await db.transaction('rw', db.tournaments, db.players, async () => {
    const old = await listPlayers(id);
    const byKey = new Map(old.map((p) => [p.key, p.id]));
    await db.players.where('tournamentId').equals(id).delete();
    await db.players.bulkAdd(players.map((p) => plain({ ...p, id: byKey.get(p.key) ?? uid(), tournamentId: id })));
    await db.tournaments.update(id, { ...plain(patch), importedAt: Date.now() });
  });
}

export async function updateTournament(id: string, patch: Partial<Pick<Tournament, 'name' | 'startDate' | 'endDate'>>): Promise<void> {
  await db.tournaments.update(id, plain(patch));
}

/** Supprime un tournoi, ses joueurs et l'historique de ses SMS. */
export async function deleteTournament(id: string): Promise<void> {
  await db.transaction('rw', db.tournaments, db.players, db.messages, async () => {
    await db.players.where('tournamentId').equals(id).delete();
    await db.messages.where('tournamentId').equals(id).delete();
    await db.tournaments.delete(id);
  });
}

/** Tournois terminés depuis plus de `days` jours. */
export function isStale(t: Tournament, days: number, now = Date.now()): boolean {
  const end = t.endDate || t.startDate;
  if (!end) return now - t.importedAt > (days + 60) * 86400000;
  return now - new Date(`${end}T23:59:59`).getTime() > days * 86400000;
}

// --- Messages types ---

export const listTemplates = () => db.templates.orderBy('updatedAt').reverse().toArray();

export async function saveTemplate(t: Omit<Template, 'updatedAt' | 'id'> & { id?: string }): Promise<string> {
  const id = t.id ?? uid();
  await db.templates.put(plain({ ...t, id, updatedAt: Date.now() }));
  return id;
}

export const deleteTemplate = (id: string) => db.templates.delete(id);

// --- Historique des envois ---

export async function logMessage(m: Omit<SentMessage, 'id' | 'at'>): Promise<SentMessage> {
  const full = plain({ ...m, id: uid(), at: Date.now() });
  await db.messages.add(full);
  return full;
}

export const messagesOfPlayer = (playerId: string) =>
  db.messages.where('playerId').equals(playerId).reverse().sortBy('at');

export const messagesOfTournament = (tournamentId: string) =>
  db.messages.where('tournamentId').equals(tournamentId).reverse().sortBy('at');
