// Commentaires Moja : « (Auteur: texte) », éventuellement plusieurs à la suite.
// L'auteur est le joueur (à l'inscription) ou le juge-arbitre.

export interface Comment {
  author: string;
  text: string;
}

/** Découpe le champ Commentaires en blocs « auteur + texte » ; un texte libre est gardé tel quel. */
export function parseComments(raw: string): Comment[] {
  const s = raw.trim();
  if (!s) return [];
  const blocks: Comment[] = [];
  const re = /\(\s*([^:()\n]{1,60}?)\s*:\s*([\s\S]*?)\s*\)(?=\s*\(|\s*$)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    const before = s.slice(last, m.index).trim();
    if (before) blocks.push({ author: '', text: before });
    blocks.push({ author: m[1].trim(), text: m[2].trim() });
    last = m.index! + m[0].length;
  }
  const rest = s.slice(last).trim();
  if (rest) blocks.push({ author: '', text: rest });
  return blocks.filter((b) => b.text);
}

/** Texte des commentaires sur une ligne, pour la liste des joueurs. */
export function commentPreview(raw: string): string {
  return parseComments(raw)
    .map((c) => c.text)
    .join(' · ')
    .replace(/\s+/g, ' ');
}
