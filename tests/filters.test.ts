import { describe, expect, it } from 'vitest';
import { activeCount, emptyFilters, matchesFilters, type Filters } from '../src/lib/filters';
import { matchesPlayer } from '../src/lib/search';
import { normalizePhone } from '../src/lib/phone';
import type { Civility, PlayerData } from '../src/lib/moja';

function make(lastName: string, firstName: string, civility: Civility, ranking: string, club: string, event: string, phone = '0612345678'): PlayerData {
  return {
    key: `N${lastName}${firstName}`,
    lastName,
    firstName,
    civility,
    birthDate: '',
    ageCategory: '',
    ranking,
    licence: '',
    licenceYear: '',
    club,
    phoneRaw: phone,
    phone: normalizePhone(phone),
    email: '',
    comments: '',
    entries: [{ event, status: 'Participant', ranking, amountPaid: 0, amountDue: 0, registeredAt: '', online: '' }],
    extra: {},
  };
}

const players = [
  make('DUPONT', 'Paul', 'M.', '15/2', 'TC EXEMPLE', 'Simple Messieurs Senior'),
  make('MARTIN', 'Julie', 'Mme', '30', 'AS TEST', 'Simple Dames Senior'),
  make('LEROY', 'François', 'M.', '30/1', 'AS TEST', 'Simple Messieurs Senior'),
  make('DURAND', 'Hélène', 'Mme', '4/6', 'TC EXEMPLE', 'Simple Dames Senior'),
  make('PETIT', 'Léo', 'M.', '', 'TC EXEMPLE', 'Simple Messieurs Senior'),
];

const names = (list: PlayerData[]) => list.map((p) => p.lastName);
const search = (q: string) => names(players.filter((p) => matchesPlayer(p, q)));
const filter = (patch: Partial<Filters>) => names(players.filter((p) => matchesFilters(p, { ...emptyFilters(), ...patch })));

describe('recherche', () => {
  it('par classement exact', () => {
    expect(search('30')).toEqual(['MARTIN']);
    expect(search('30/1')).toEqual(['LEROY']);
    expect(search('4/6')).toEqual(['DURAND']);
    expect(search('NC')).toEqual(['PETIT']);
  });

  it('par tableau, club et sexe', () => {
    expect(search('dames')).toEqual(['MARTIN', 'DURAND']);
    expect(search('femme')).toEqual(['MARTIN', 'DURAND']);
    expect(search('messieurs')).toEqual(['DUPONT', 'LEROY', 'PETIT']);
    expect(search('homme')).toEqual(['DUPONT', 'LEROY', 'PETIT']);
    expect(search('as test')).toEqual(['MARTIN', 'LEROY']);
  });

  it('en combinant les mots', () => {
    expect(search('dames exemple')).toEqual(['DURAND']);
    expect(search('messieurs 30/1')).toEqual(['LEROY']);
    expect(search('helene')).toEqual(['DURAND']);
  });
});

describe('filtres', () => {
  it('prénom et nom, sans accents', () => {
    expect(filter({ firstName: 'helene' })).toEqual(['DURAND']);
    expect(filter({ lastName: 'du' })).toEqual(['DUPONT', 'DURAND']);
    expect(filter({ firstName: 'l', lastName: 'p' })).toEqual(['DUPONT', 'PETIT']);
  });

  it('plage de classements, dans un sens ou dans l’autre', () => {
    expect(filter({ rankFrom: '30/1', rankTo: '15/2' })).toEqual(['DUPONT', 'MARTIN', 'LEROY']);
    expect(filter({ rankFrom: '15/2', rankTo: '30/1' })).toEqual(['DUPONT', 'MARTIN', 'LEROY']);
    expect(filter({ rankFrom: '15' })).toEqual(['DURAND']);
    expect(filter({ rankTo: '30/1' })).toEqual(['LEROY', 'PETIT']);
    expect(filter({ rankFrom: '30', rankTo: '30' })).toEqual(['MARTIN']);
  });

  it('tableau, club, sexe', () => {
    expect(filter({ event: 'Simple Dames Senior' })).toEqual(['MARTIN', 'DURAND']);
    expect(filter({ club: 'AS TEST' })).toEqual(['MARTIN', 'LEROY']);
    expect(filter({ sex: 'F' })).toEqual(['MARTIN', 'DURAND']);
    expect(filter({ sex: 'M', club: 'TC EXEMPLE' })).toEqual(['DUPONT', 'PETIT']);
  });

  it('avec un commentaire, et recherche dans les commentaires', () => {
    const withComment = players.map((p) => (p.lastName === 'LEROY' ? { ...p, comments: '(François LEROY: Libre le samedi)' } : p));
    expect(names(withComment.filter((p) => matchesFilters(p, { ...emptyFilters(), withComment: true })))).toEqual(['LEROY']);
    expect(names(withComment.filter((p) => matchesPlayer(p, 'samedi')))).toEqual(['LEROY']);
  });

  it('compte les filtres actifs', () => {
    expect(activeCount(emptyFilters())).toBe(0);
    expect(activeCount({ ...emptyFilters(), firstName: 'a', rankFrom: '30', rankTo: '15', sex: 'F', noPhone: true })).toBe(4);
  });
});
