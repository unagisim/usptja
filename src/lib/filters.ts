// Filtres de la liste des joueurs d'un tournoi.

import { eventsOf, type PlayerData } from './moja';
import { normalizeRanking, rankValue } from './ranking';
import { fold } from './text';

export type Sex = '' | 'M' | 'F';

export interface Filters {
  /** Début ou partie du prénom / du nom, sans tenir compte des accents. */
  firstName: string;
  lastName: string;
  /** Plage de classements, bornes comprises ; vide = pas de borne. */
  rankFrom: string;
  rankTo: string;
  /** Tableau (épreuve Moja). */
  event: string;
  club: string;
  sex: Sex;
  status: string;
  noPhone: boolean;
  /** Seulement les joueurs dont le champ Commentaires de Moja est renseigné. */
  withComment: boolean;
}

export const emptyFilters = (): Filters => ({
  firstName: '',
  lastName: '',
  rankFrom: '',
  rankTo: '',
  event: '',
  club: '',
  sex: '',
  status: '',
  noPhone: false,
  withComment: false,
});

/** Nombre de filtres actifs (la plage de classements compte pour un). */
export function activeCount(f: Filters): number {
  return (
    [f.firstName.trim(), f.lastName.trim(), f.rankFrom || f.rankTo, f.event, f.club, f.sex, f.status].filter(Boolean).length +
    (f.noPhone ? 1 : 0) +
    (f.withComment ? 1 : 0)
  );
}

export const sexOf = (p: Pick<PlayerData, 'civility'>): Sex => (p.civility === 'M.' ? 'M' : p.civility === 'Mme' ? 'F' : '');

/** Classement d'un joueur ; vide = non classé. */
export const rankingOf = (p: Pick<PlayerData, 'ranking'>) => normalizeRanking(p.ranking || 'NC');

export function matchesFilters(p: PlayerData, f: Filters): boolean {
  if (f.firstName.trim() && !fold(p.firstName).includes(fold(f.firstName.trim()))) return false;
  if (f.lastName.trim() && !fold(p.lastName).includes(fold(f.lastName.trim()))) return false;
  if (f.rankFrom || f.rankTo) {
    const v = rankValue(rankingOf(p));
    const lo = f.rankFrom ? rankValue(f.rankFrom) : -Infinity;
    const hi = f.rankTo ? rankValue(f.rankTo) : Infinity;
    if (v < Math.min(lo, hi) || v > Math.max(lo, hi)) return false;
  }
  if (f.event && !eventsOf(p).includes(f.event)) return false;
  if (f.club && p.club !== f.club) return false;
  if (f.sex && sexOf(p) !== f.sex) return false;
  if (f.status && !p.entries.some((e) => e.status === f.status)) return false;
  if (f.noPhone && p.phone && p.phone.kind !== 'fixed') return false;
  if (f.withComment && !p.comments.trim()) return false;
  return true;
}
