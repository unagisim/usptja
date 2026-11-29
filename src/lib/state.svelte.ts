// État partagé : réglages et navigation.

import { defaultSettings, loadSettings, saveSettings, type Settings } from './db';

export const app = $state({ settings: defaultSettings() });

export async function initApp(): Promise<void> {
  app.settings = await loadSettings();
  applyTheme();
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  app.settings = { ...app.settings, ...patch };
  applyTheme();
  await saveSettings(app.settings);
}

function applyTheme(): void {
  const t = app.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
}

/** httpSMS est prêt quand la clé et le numéro d'envoi sont renseignés. */
export const httpSmsReady = () => !!app.settings.httpsmsKey.trim() && !!app.settings.httpsmsFrom.trim();

// --- Navigation : une pile d'écrans ; le bouton retour d'Android revient à l'écran précédent. ---

export type Route =
  | { name: 'home' }
  | { name: 'import'; tournamentId?: string }
  | { name: 'tournament'; id: string }
  | { name: 'player'; id: string }
  | { name: 'compose'; tournamentId: string; playerIds: string[] }
  | { name: 'templates' }
  | { name: 'settings' };

export const nav = $state({ stack: [{ name: 'home' }] as Route[] });

export const current = () => nav.stack[nav.stack.length - 1];

export function push(r: Route): void {
  nav.stack = [...nav.stack, r];
  history.pushState({ depth: nav.stack.length }, '');
}

/** Remplace l'écran courant (après un import, on arrive sur le tournoi). */
export function replace(r: Route): void {
  nav.stack = [...nav.stack.slice(0, -1), r];
}

export function back(): void {
  if (nav.stack.length > 1) history.back();
}

export function initNav(): () => void {
  const onPop = () => {
    if (nav.stack.length > 1) nav.stack = nav.stack.slice(0, -1);
  };
  addEventListener('popstate', onPop);
  return () => removeEventListener('popstate', onPop);
}
