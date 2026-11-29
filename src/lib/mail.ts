// Liens d'e-mail vers les joueurs.

/** Lien d'e-mail ; plusieurs destinataires sont mis en copie cachée. */
export function mailLink(to: string[], subject = '', body = ''): string {
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const q = params.toString().replace(/\+/g, '%20');
  if (to.length === 1) return `mailto:${to[0]}${q ? `?${q}` : ''}`;
  return `mailto:?bcc=${to.map(encodeURIComponent).join(',')}${q ? `&${q}` : ''}`;
}
