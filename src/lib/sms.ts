// Envoi des SMS : API httpSMS (https://httpsms.com), ou application SMS du téléphone.

const API = 'https://api.httpsms.com/v1';

export interface HttpSmsConfig {
  apiKey: string;
  /** Numéro du téléphone passerelle, au format international. */
  from: string;
}

export interface SendResult {
  ok: boolean;
  /** Identifiant du message chez httpSMS. */
  id?: string;
  error?: string;
}

/** Message d'erreur lisible d'après la réponse de l'API. */
function errorText(status: number, body: unknown): string {
  const b = body as { message?: string; data?: unknown } | null;
  if (status === 401) return 'Clé API httpSMS refusée. Vérifiez-la dans les réglages.';
  if (status === 422 && b?.data && typeof b.data === 'object') {
    const details = Object.values(b.data as Record<string, string[]>).flat().join(' ');
    if (details) return `Message refusé par httpSMS : ${details}`;
  }
  if (status === 402) return 'Quota httpSMS atteint pour ce mois.';
  if (status === 429) return 'Trop de demandes envoyées à httpSMS. Réessayez dans un instant.';
  return b?.message ? `httpSMS : ${b.message}` : `httpSMS a répondu par une erreur (${status}).`;
}

/** Envoie un SMS. httpSMS le met en file d'attente et le fait partir du téléphone passerelle. */
export async function sendHttpSms(cfg: HttpSmsConfig, to: string, content: string, fetcher: typeof fetch = fetch): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetcher(`${API}/messages/send`, {
      method: 'POST',
      headers: { 'x-api-key': cfg.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ from: cfg.from, to, content }),
    });
  } catch {
    return { ok: false, error: "Pas de connexion à httpSMS. Vérifiez l'accès à Internet." };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* réponse sans JSON */
  }
  if (!res.ok) return { ok: false, error: errorText(res.status, body) };
  const id = (body as { data?: { id?: string } } | null)?.data?.id;
  return { ok: true, ...(id ? { id } : {}) };
}

/** Lien qui ouvre l'application SMS avec le numéro et le texte (Android et iPhone). */
export function smsLink(to: string, body: string): string {
  return `sms:${to}?&body=${encodeURIComponent(body)}`;
}

/** Lien d'e-mail ; plusieurs destinataires sont mis en copie cachée. */
export function mailLink(to: string[], subject = '', body = ''): string {
  const params = new URLSearchParams();
  if (subject) params.set('subject', subject);
  if (body) params.set('body', body);
  const q = params.toString().replace(/\+/g, '%20');
  if (to.length === 1) return `mailto:${to[0]}${q ? `?${q}` : ''}`;
  return `mailto:?bcc=${to.map(encodeURIComponent).join(',')}${q ? `&${q}` : ''}`;
}

/** Le bouton « SMS » natif n'a de sens que sur un téléphone. */
export const isPhone = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
