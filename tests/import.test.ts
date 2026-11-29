import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { readCsv, readRows, readXlsx, decodeText } from '../src/lib/sheet';
import { amounts, civilityFrom, diffPlayers, parseAmount, parseMoja } from '../src/lib/moja';

// Données fictives, au format de l'export « Liste des joueurs » de Moja.
const HEADERS = [
  'Nom', 'Prénom', 'Date de naissance', "Catégorie d'âge", 'Classement inscription', 'Licence', 'Millésime licence',
  'Club', 'Epreuve', 'Téléphone portable', 'Montant payé', 'Montant dû', "Date d'inscription", 'Inscription en ligne',
  'Statut inscription', 'Adresse mail', 'Commentaires',
];
const ROWS = [
  ['DUPONT', 'Paul', '01/02/1990', 'Senior', '15/2  ', '1234567', '2027', 'TC EXEMPLE', 'Simple Messieurs Senior', '0612345678', 0, 22, '01/11/2026', 'Oui', 'Participant', 'paul@example.com', ''],
  ['MARTIN', 'Julie', '03/04/2005', 'Senior', '30', '7654321', '2027', 'AS TEST', 'Simple Dames Senior', '+33698765432', 20, 20, '02/11/2026', 'Non', 'Participant', 'julie@example.com', '(Julie MARTIN: Libre le samedi\nmatin & le dimanche)'],
  ['DUPONT', 'Paul', '01/02/1990', 'Senior', '15/2', '1234567', '2027', 'TC EXEMPLE', 'Double Messieurs Senior', '0612345678', 10, 10, '01/11/2026', 'Oui', 'Participant', 'paul@example.com', ''],
];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const col = (i: number) => String.fromCharCode(65 + i);

/** Classeur Excel minimal, comme celui de Moja : textes partagés, montants en nombres. */
function makeXlsx(rows: (string | number)[][]): Uint8Array {
  const strings: string[] = [];
  const idx = (s: string) => (strings.includes(s) ? strings.indexOf(s) : strings.push(s) - 1);
  const sheetRows = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) =>
          typeof v === 'number'
            ? `<c r="${col(ci)}${ri + 1}" t="n"><v>${v}.0</v></c>`
            : `<c r="${col(ci)}${ri + 1}" t="s"><v>${idx(v)}</v></c>`,
        )
        .join('');
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join('');
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Liste joueurs" r:id="rId3" sheetId="1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<Relationships><Relationship Id="rId3" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${sheetRows}</sheetData></worksheet>`),
    'xl/sharedStrings.xml': strToU8(`<sst>${strings.map((s) => `<si><t>${esc(s)}</t></si>`).join('')}</sst>`),
  });
}

describe('lecture des fichiers', () => {
  it('lit un classeur Excel Moja', () => {
    const rows = readXlsx(makeXlsx([HEADERS, ...ROWS]));
    expect(rows[0]).toEqual(HEADERS);
    expect(rows[1][0]).toBe('DUPONT');
    expect(rows[1][10]).toBe('0');
    expect(rows[1][11]).toBe('22');
    expect(rows[2][16]).toContain('\nmatin & le dimanche');
  });

  it('lit un CSV avec point-virgule, guillemets et retours à la ligne', () => {
    const csv = 'Nom;Prénom;Commentaires\r\nDUPONT;Paul;"Dit ""bonjour""\nà tous"\r\nMARTIN;Julie;\r\n';
    expect(readCsv(csv)).toEqual([
      ['Nom', 'Prénom', 'Commentaires'],
      ['DUPONT', 'Paul', 'Dit "bonjour"\nà tous'],
      ['MARTIN', 'Julie', ''],
    ]);
  });

  it('lit un CSV avec virgule', () => {
    expect(readCsv('Nom,Prénom\nA,B')).toEqual([['Nom', 'Prénom'], ['A', 'B']]);
  });

  it('décode un CSV en Windows-1252', () => {
    const bytes = new Uint8Array([0x50, 0x72, 0xe9, 0x6e, 0x6f, 0x6d]); // « Prénom »
    expect(decodeText(bytes)).toBe('Prénom');
  });

  it("reconnaît le format d'après le contenu", () => {
    expect(readRows(makeXlsx([HEADERS, ...ROWS])).length).toBe(4);
    expect(readRows(strToU8('Nom;Prénom\n\nA;B\n')).length).toBe(2);
  });
});

describe('import Moja', () => {
  const result = parseMoja(readXlsx(makeXlsx([HEADERS, ...ROWS])));

  it('reconnaît toutes les colonnes', () => {
    expect(Object.keys(result.recognized)).toHaveLength(17);
    expect(result.extraColumns).toEqual([]);
  });

  it('regroupe les épreuves par licence', () => {
    expect(result.rowCount).toBe(3);
    expect(result.players).toHaveLength(2);
    const paul = result.players.find((p) => p.firstName === 'Paul')!;
    expect(paul.entries.map((e) => e.event)).toEqual(['Simple Messieurs Senior', 'Double Messieurs Senior']);
    expect(amounts(paul)).toEqual({ paid: 10, due: 32, remaining: 22 });
    expect(paul.ranking).toBe('15/2');
    expect(result.events).toEqual(['Double Messieurs Senior', 'Simple Dames Senior', 'Simple Messieurs Senior']);
  });

  it('normalise les numéros et déduit la civilité', () => {
    const [dupont, martin] = result.players;
    expect(dupont.phone?.e164).toBe('+33612345678');
    expect(dupont.civility).toBe('M.');
    expect(martin.civility).toBe('Mme');
    expect(martin.comments).toContain('samedi\nmatin');
  });

  it('conserve les colonnes inconnues', () => {
    const r = parseMoja([['Nom', 'Prénom', 'Taille de tee-shirt'], ['A', 'B', 'M']]);
    expect(r.extraColumns).toEqual(['Taille de tee-shirt']);
    expect(r.players[0].extra).toEqual({ 'Taille de tee-shirt': 'M' });
    expect(r.players[0].key).toMatch(/^N/);
  });

  it('refuse un fichier qui ne vient pas de Moja', () => {
    expect(() => parseMoja([['Date', 'Montant'], ['1', '2']])).toThrow(/Nom/);
  });

  it('lit les montants', () => {
    expect(parseAmount('22.0')).toBe(22);
    expect(parseAmount('22,50 €')).toBe(22.5);
    expect(parseAmount('')).toBeNull();
  });

  it('civilité : épreuves mixtes ou inconnues', () => {
    expect(civilityFrom(['Double Mixte', 'Simple Dames'])).toBe('Mme');
    expect(civilityFrom(['Simple Messieurs', 'Simple Dames'])).toBe('');
    expect(civilityFrom(['Open'])).toBe('');
  });

  it('compare deux imports', () => {
    const next = parseMoja(
      readXlsx(
        makeXlsx([
          HEADERS,
          ROWS[0].map((v, i) => (i === 9 ? '0611111111' : v)),
          ['NOUVEAU', 'Léo', '', '', '', '999', '', '', 'Simple Messieurs Senior', '', 0, 0, '', '', '', '', ''],
        ]),
      ),
    );
    const d = diffPlayers(result.players, next.players);
    expect(d.added.map((p) => p.lastName)).toEqual(['NOUVEAU']);
    expect(d.removed.map((p) => p.lastName)).toEqual(['MARTIN']);
    expect(d.changed).toHaveLength(1);
    expect(d.changed[0].fields).toEqual(expect.arrayContaining(['Téléphone', 'Épreuves', 'Paiement']));
  });
});
