import { describe, expect, it } from 'vitest';
import { chunks, hasVariables, isIOS, render, smsLink } from '../src/lib/sms';
import { normalizePhone } from '../src/lib/phone';
import type { PlayerData } from '../src/lib/moja';
import { DEFAULT_TEMPLATES } from '../src/lib/db';

const paul: PlayerData = {
  key: 'L1',
  lastName: 'DUPONT',
  firstName: 'Paul',
  civility: 'M.',
  birthDate: '',
  ageCategory: '',
  ranking: '15/2',
  licence: '1',
  licenceYear: '',
  club: '',
  phoneRaw: '0612345678',
  phone: normalizePhone('0612345678'),
  email: '',
  comments: '',
  entries: [{ event: 'Simple Messieurs', status: '', ranking: '15/2', amountPaid: 0, amountDue: 0, registeredAt: '', online: '' }],
  extra: {},
};

describe('liens SMS', () => {
  it('Android : un ou plusieurs destinataires', () => {
    expect(smsLink('+33612345678', 'À demain & merci', false)).toBe('sms:+33612345678?body=%C3%80%20demain%20%26%20merci');
    expect(smsLink(['+33611111111', '+33622222222'], 'Salut', false)).toBe('sms:+33611111111,+33622222222?body=Salut');
    expect(smsLink('+33612345678', '', false)).toBe('sms:+33612345678');
  });

  it('iPhone : un ou plusieurs destinataires', () => {
    expect(smsLink('+33612345678', 'Salut', true)).toBe('sms:+33612345678&body=Salut');
    expect(smsLink(['+33611111111', '+33622222222'], 'Salut', true)).toBe('sms://open?addresses=+33611111111,+33622222222&body=Salut');
  });

  it('reconnaît l’iPhone', () => {
    expect(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)')).toBe(true);
    expect(isIOS('Mozilla/5.0 (Linux; Android 14)')).toBe(false);
  });

  it('découpe en paquets', () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunks([], 20)).toEqual([]);
  });
});

describe('texte personnalisé', () => {
  it('remplace les données du joueur', () => {
    const r = render('Bonjour {Prénom} {NOM} ({classement}, {tableau}), tournoi {tournoi}.', paul, 'Open de Noël');
    expect(r.text).toBe('Bonjour Paul DUPONT (15/2, Simple Messieurs), tournoi Open de Noël.');
    expect(r.empty).toEqual([]);
  });

  it('signale les données vides et les fautes de frappe', () => {
    const r = render('Club : {club}, {prenon}', paul, 'T');
    expect(r.empty).toEqual(['club']);
    expect(r.unknown).toEqual(['prenon']);
    expect(r.text).toBe('Club :, {prenon}');
  });

  it('les messages pré-écrits fournis n’utilisent que des données connues', () => {
    for (const t of DEFAULT_TEMPLATES) {
      const r = render(t.body, { ...paul, club: 'TC' }, 'Open');
      expect(r.unknown, t.name).toEqual([]);
      expect(r.empty, t.name).toEqual([]);
    }
  });

  it('repère un texte personnalisé', () => {
    expect(hasVariables('Bonjour {prénom}')).toBe(true);
    expect(hasVariables('Bonjour à tous')).toBe(false);
  });
});
