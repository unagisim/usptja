import { describe, expect, it, vi } from 'vitest';
import { render, simplify, smsCount, variableNames } from '../src/lib/template';
import { mailLink, sendHttpSms, smsLink } from '../src/lib/sms';
import type { PlayerData } from '../src/lib/moja';

const player: PlayerData = {
  key: 'L1',
  lastName: 'DUPONT',
  firstName: 'Paul',
  civility: 'M.',
  birthDate: '01/02/1990',
  ageCategory: 'Senior',
  ranking: '15/2',
  licence: '1234567',
  licenceYear: '2027',
  club: '',
  phoneRaw: '0612345678',
  phone: { e164: '+33612345678', kind: 'mobile', country: 'FR' },
  email: 'paul@example.com',
  comments: '',
  entries: [
    { event: 'Simple Messieurs', status: 'Participant', ranking: '15/2', amountPaid: 0, amountDue: 22, registeredAt: '', online: 'Oui' },
    { event: 'Double Messieurs', status: 'Participant', ranking: '15/2', amountPaid: 10.5, amountDue: 10.5, registeredAt: '', online: 'Oui' },
  ],
  extra: { 'Taille de tee-shirt': 'M' },
};
const tournament = { name: 'Open de Noël', startDate: '2026-12-20', endDate: '2026-12-28' };

describe('variables', () => {
  it('remplace les variables, avec ou sans accents ni majuscules', () => {
    const r = render('Bonjour {Civilité} {prenom} {NOM}, {épreuves} au {tournoi}. Reste : {reste à payer}', player, tournament);
    expect(r.text).toBe('Bonjour M. Paul DUPONT, Simple Messieurs, Double Messieurs au Open de Noël. Reste : 22 €');
    expect(r.empty).toEqual([]);
    expect(r.unknown).toEqual([]);
  });

  it('dates du tournoi et colonnes en plus', () => {
    expect(render('{début du tournoi} / {taille de tee-shirt}', player, tournament).text).toBe('20 décembre 2026 / M');
  });

  it('signale les variables vides et inconnues', () => {
    const r = render('Club : {club}, {prénon}', player, tournament);
    expect(r.empty).toEqual(['club']);
    expect(r.unknown).toEqual(['prénon']);
    expect(r.text).toBe('Club :, {prénon}');
  });

  it('liste les variables, colonnes en plus comprises', () => {
    const names = variableNames(['Taille de tee-shirt', 'Club']);
    expect(names).toContain('prénom');
    expect(names).toContain('Taille de tee-shirt');
    expect(names.filter((n) => n.toLowerCase() === 'club')).toHaveLength(1);
  });
});

describe('comptage des SMS', () => {
  it('alphabet GSM : 160 puis 153 caractères', () => {
    expect(smsCount('Bonjour, à demain : été 2026 !')).toMatchObject({ segments: 1, unicode: false });
    expect(smsCount('a'.repeat(160)).segments).toBe(1);
    expect(smsCount('a'.repeat(161)).segments).toBe(2);
    expect(smsCount('a'.repeat(306)).segments).toBe(2);
    expect(smsCount('€').chars).toBe(2);
  });

  it('caractères hors GSM : 70 puis 67 caractères', () => {
    const c = smsCount('Tête à tête ça');
    expect(c.unicode).toBe(true);
    expect(c.offending).toEqual(['ê', 'ç']);
    expect(smsCount('ê'.repeat(70)).segments).toBe(1);
    expect(smsCount('ê'.repeat(71)).segments).toBe(2);
  });

  it('simplifie le texte', () => {
    expect(simplify('Tête-à-tête, ça « marche » l’été… 🎾')).toBe('Tete-à-tete, ca " marche " l\'été... ');
    expect(smsCount(simplify('Où ça ? Noël !')).unicode).toBe(false);
  });
});

describe('envoi', () => {
  it('appelle l’API httpSMS', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ data: { id: 'abc' }, status: 'success' }), { status: 200 }));
    const r = await sendHttpSms({ apiKey: 'k', from: '+33600000000' }, '+33612345678', 'Salut', fetcher as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, id: 'abc' });
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.httpsms.com/v1/messages/send');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe('k');
    expect(JSON.parse(init.body as string)).toEqual({ from: '+33600000000', to: '+33612345678', content: 'Salut' });
  });

  it('erreurs lisibles', async () => {
    const unauthorized = vi.fn(async () => new Response('{}', { status: 401 }));
    expect((await sendHttpSms({ apiKey: 'x', from: '' }, '+33', 'a', unauthorized as unknown as typeof fetch)).error).toMatch(/Clé API/);
    const invalid = vi.fn(async () => new Response(JSON.stringify({ data: { to: ['numéro invalide'] } }), { status: 422 }));
    expect((await sendHttpSms({ apiKey: 'x', from: '' }, '+33', 'a', invalid as unknown as typeof fetch)).error).toMatch(/numéro invalide/);
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect((await sendHttpSms({ apiKey: 'x', from: '' }, '+33', 'a', offline as unknown as typeof fetch)).error).toMatch(/connexion/);
  });

  it('liens SMS et e-mail', () => {
    expect(smsLink('+33612345678', 'À demain & merci')).toBe('sms:+33612345678?&body=%C3%80%20demain%20%26%20merci');
    expect(mailLink(['a@x.fr'], 'Tournoi')).toBe('mailto:a@x.fr?subject=Tournoi');
    expect(mailLink(['a@x.fr', 'b@x.fr'])).toBe('mailto:?bcc=a%40x.fr,b%40x.fr');
  });
});
