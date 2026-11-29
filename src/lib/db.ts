// Stockage local (IndexedDB via Dexie). Les données des joueurs ne quittent pas l'appareil.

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
  /** Colonnes du fichier Moja non reconnues, affichées dans la fiche du joueur. */
  extraColumns: string[];
}

export interface Player extends PlayerData {
  id: string;
  tournamentId: string;
}

/** Message pré-écrit pour les SMS, avec ou sans données du joueur ({prénom}…). */
export interface Template {
  id: string;
  name: string;
  body: string;
  updatedAt: number;
}

/** Exemples proposés au départ, modifiables et supprimables. */
export const DEFAULT_TEMPLATES: Pick<Template, 'name' | 'body'>[] = [
  {
    name: 'Convocation',
    body: 'Bonjour {prénom}, votre match ({tableau}) du tournoi {tournoi} est prévu le ... à ... Merci de confirmer votre présence par retour de SMS.',
  },
  {
    name: 'Retard (pluie)',
    body: 'Bonjour {prénom}, en raison de la pluie, les matchs du tournoi {tournoi} sont retardés. Nouvel horaire : ...',
  },
  {
    name: 'Appel au court',
    body: 'Bonjour {prénom}, votre match va commencer : merci de vous présenter à la table du juge-arbitre.',
  },
];

const defaultTemplates = (): Template[] => {
  const now = Date.now();
  return DEFAULT_TEMPLATES.map((t, i) => ({ ...t, id: uid(), updatedAt: now - i }));
};

export type Theme = 'auto' | 'light' | 'dark' | 'sun';

export interface Settings {
  id: 'settings';
  theme: Theme;
  /** Délai après la fin d'un tournoi au-delà duquel on propose de supprimer ses données. */
  purgeDays: number;
}

export const defaultSettings = (): Settings => ({
  id: 'settings',
  theme: 'auto',
  purgeDays: 30,
});

class AppDB extends Dexie {
  tournaments!: EntityTable<Tournament, 'id'>;
  players!: EntityTable<Player, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  templates!: EntityTable<Template, 'id'>;

  constructor() {
    super('usptja');
    this.version(1).stores({
      tournaments: 'id, importedAt',
      players: 'id, tournamentId, [tournamentId+key]',
      templates: 'id, updatedAt',
      messages: 'id, tournamentId, playerId, at',
      settings: 'id',
    });
    // Version 2 : envoi de SMS abandonné ; messages types et historique des envois supprimés.
    this.version(2)
      .stores({ templates: null, messages: null })
      .upgrade((tx) =>
        tx
          .table('settings')
          .toCollection()
          .modify((s: Record<string, unknown>) => {
            delete s.httpsmsKey;
            delete s.httpsmsFrom;
            delete s.signature;
          }),
      );
    // Version 3 : messages pré-écrits pour les SMS envoyés par l'application Messages.
    this.version(3)
      .stores({ templates: 'id, updatedAt' })
      .upgrade((tx) => tx.table('templates').bulkAdd(defaultTemplates()));
    // Première installation : les exemples sont créés avec la base.
    this.on('populate', (tx) => {
      void tx.table('templates').bulkAdd(defaultTemplates());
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

/** Remplace les joueurs d'un tournoi par un nouvel import. Un joueur déjà présent garde son identifiant. */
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

/** Supprime un tournoi et ses joueurs. */
export async function deleteTournament(id: string): Promise<void> {
  await db.transaction('rw', db.tournaments, db.players, async () => {
    await db.players.where('tournamentId').equals(id).delete();
    await db.tournaments.delete(id);
  });
}

/** Supprime tous les tournois et tous les joueurs (les réglages sont conservés). */
export async function deleteAllTournaments(): Promise<void> {
  await db.transaction('rw', db.tournaments, db.players, async () => {
    await db.players.clear();
    await db.tournaments.clear();
  });
}

// --- Messages pré-écrits ---

export const listTemplates = () => db.templates.orderBy('updatedAt').reverse().toArray();

export async function saveTemplate(t: Pick<Template, 'name' | 'body'> & { id?: string }): Promise<string> {
  const id = t.id ?? uid();
  await db.templates.put(plain({ id, name: t.name, body: t.body, updatedAt: Date.now() }));
  return id;
}

export const deleteTemplate = (id: string) => db.templates.delete(id);

/** Tournoi terminé depuis plus de `days` jours. */
export function isStale(t: Tournament, days: number, now = Date.now()): boolean {
  const end = t.endDate || t.startDate;
  if (!end) return now - t.importedAt > (days + 60) * 86400000;
  return now - new Date(`${end}T23:59:59`).getTime() > days * 86400000;
}
