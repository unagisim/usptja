import { describe, expect, it } from 'vitest';
import { commentPreview, parseComments } from '../src/lib/comments';

describe('commentaires Moja', () => {
  it('auteur et texte', () => {
    expect(parseComments('(Jean ARBITRE: Remplaçant : Léo 0612345678)')).toEqual([
      { author: 'Jean ARBITRE', text: 'Remplaçant : Léo 0612345678' },
    ]);
  });

  it('texte sur plusieurs lignes', () => {
    expect(parseComments('(Paul DUPONT: Libre le samedi\nmatin.\nCordialement )')).toEqual([
      { author: 'Paul DUPONT', text: 'Libre le samedi\nmatin.\nCordialement' },
    ]);
  });

  it('plusieurs commentaires à la suite', () => {
    expect(parseComments('(Paul DUPONT: Dispo le soir)\n(Jean ARBITRE: Prévenu par téléphone)')).toEqual([
      { author: 'Paul DUPONT', text: 'Dispo le soir' },
      { author: 'Jean ARBITRE', text: 'Prévenu par téléphone' },
    ]);
  });

  it('texte libre, sans auteur', () => {
    expect(parseComments('Arrive en retard')).toEqual([{ author: '', text: 'Arrive en retard' }]);
    expect(parseComments('')).toEqual([]);
  });

  it('aperçu sur une ligne', () => {
    expect(commentPreview('(Paul DUPONT: Libre le samedi\nmatin)')).toBe('Libre le samedi matin');
  });
});
