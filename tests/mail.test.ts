import { describe, expect, it } from 'vitest';
import { mailLink } from '../src/lib/mail';

describe('e-mail', () => {
  it('un destinataire, avec objet', () => {
    expect(mailLink(['a@x.fr'], 'Tournoi de Noël')).toBe('mailto:a@x.fr?subject=Tournoi%20de%20No%C3%ABl');
  });

  it('plusieurs destinataires en copie cachée', () => {
    expect(mailLink(['a@x.fr', 'b@x.fr'])).toBe('mailto:?bcc=a%40x.fr,b%40x.fr');
  });
});
