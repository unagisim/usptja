import { describe, expect, it } from 'vitest';
import { formatPhone, normalizePhone } from '../src/lib/phone';

describe('numéros de téléphone', () => {
  it.each([
    ['0612345678', '+33612345678'],
    ['06 12 34 56 78', '+33612345678'],
    ['06.12.34.56.78', '+33612345678'],
    ['+33612345678', '+33612345678'],
    ['33612345678', '+33612345678'],
    ['330612345678', '+33612345678'],
    ['+330612345678', '+33612345678'],
    ['0033612345678', '+33612345678'],
  ])('France : %s', (raw, e164) => {
    expect(normalizePhone(raw)?.e164).toBe(e164);
    expect(normalizePhone(raw)?.kind).toBe('mobile');
  });

  it('outre-mer écrit comme un numéro de métropole', () => {
    expect(normalizePhone('0694123456')).toMatchObject({ e164: '+594694123456', country: 'GF', kind: 'mobile' });
    expect(normalizePhone('0690123456')?.country).toBe('GP');
    expect(normalizePhone('+33692123456')?.e164).toBe('+262692123456');
  });

  it('numéros étrangers', () => {
    expect(normalizePhone('+32470123456')).toMatchObject({ country: 'BE', kind: 'mobile' });
    expect(normalizePhone('0032 470 12 34 56')?.e164).toBe('+32470123456');
    expect(normalizePhone('+41791234567')?.country).toBe('CH');
  });

  it('numéro fixe', () => {
    expect(normalizePhone('0490123456')?.kind).toBe('fixed');
  });

  it('absent ou invalide', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
    expect(normalizePhone('12')).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
  });

  it('affichage', () => {
    expect(formatPhone('+33612345678')).toBe('06 12 34 56 78');
    expect(formatPhone('+32470123456')).toBe('+32 470 12 34 56');
  });
});
