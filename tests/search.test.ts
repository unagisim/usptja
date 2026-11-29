import { describe, expect, it } from 'vitest';
import { matchesPlayer, numericQuery, phoneKeys } from '../src/lib/search';
import { normalizePhone } from '../src/lib/phone';
import type { PlayerData } from '../src/lib/moja';

const make = (phoneRaw: string, licence = '1234567'): PlayerData => ({
  key: `L${licence}`,
  lastName: 'DUPONT',
  firstName: 'Paul',
  civility: 'M.',
  birthDate: '',
  ageCategory: '',
  ranking: '15/2',
  licence,
  licenceYear: '',
  club: 'TC EXEMPLE',
  phoneRaw,
  phone: normalizePhone(phoneRaw),
  email: '',
  comments: '',
  entries: [],
  extra: {},
});

describe('recherche par téléphone', () => {
  const paul = make('0623452552');

  it.each([
    '0623452552',
    '06.23.45.25.52',
    '06 23 45 25 52',
    '06/23/45/25./52',
    '06-23-45-25-52',
    '+33623452552',
    '+33 6 23 45 25 52',
    '+33 (0)6 23 45 25 52',
    '0033623452552',
    '33623452552',
    '623452552',
    '06 23 45',
    '25 52',
  ])('trouve le joueur avec « %s »', (q) => {
    expect(matchesPlayer(paul, q)).toBe(true);
  });

  it('quelle que soit la notation dans Moja', () => {
    for (const raw of ['+33623452552', '06.23.45.25.52', '330623452552']) {
      expect(matchesPlayer(make(raw), '06 23 45 25 52')).toBe(true);
      expect(matchesPlayer(make(raw), '+33 6 23 45 25 52')).toBe(true);
    }
  });

  it('ne trouve pas un autre numéro', () => {
    expect(matchesPlayer(paul, '06 23 45 25 53')).toBe(false);
    expect(matchesPlayer(paul, '+32 623 45 25 52')).toBe(false);
  });

  it('numéros étrangers et d’outre-mer', () => {
    const be = make('+32470123456');
    expect(matchesPlayer(be, '+32 470 12 34 56')).toBe(true);
    expect(matchesPlayer(be, '0470 12 34 56')).toBe(true);
    expect(matchesPlayer(be, '0032470123456')).toBe(true);
    const gf = make('0694123456');
    expect(matchesPlayer(gf, '06 94 12 34 56')).toBe(true);
    expect(matchesPlayer(gf, '+594 694 12 34 56')).toBe(true);
  });

  it('numéro invalide : recherche sur les chiffres saisis', () => {
    expect(matchesPlayer(make('06 12 34'), '061234')).toBe(true);
  });

  it('licence, nom et classement', () => {
    expect(matchesPlayer(paul, '1234567')).toBe(true);
    expect(matchesPlayer(paul, 'dupont paul')).toBe(true);
    expect(matchesPlayer(paul, '15/2')).toBe(true);
    expect(matchesPlayer(paul, 'martin')).toBe(false);
  });

  it('formes comparées', () => {
    expect(phoneKeys(paul)).toEqual(expect.arrayContaining(['0623452552', '33623452552']));
    expect(numericQuery('+33 06 23')).toBe('33623');
    expect(numericQuery('Paul 06')).toBeNull();
    expect(numericQuery('15')).toBeNull();
    expect(numericQuery('-2/6')).toBeNull();
  });
});
