<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { db, getTournament, listTemplates, type Player, type Template, type Tournament } from '../lib/db';
  import { formatPhone } from '../lib/phone';
  import { chunks, hasVariables, isMobile, render, smsLink, VARIABLES } from '../lib/sms';
  import { back, push } from '../lib/state.svelte';
  import { fold } from '../lib/text';

  let { tournamentId, playerIds }: { tournamentId: string; playerIds: string[] } = $props();

  /** Nombre de destinataires par SMS groupé (les applications Messages en limitent le nombre). */
  const GROUP_SIZE = 20;

  let tournament = $state<Tournament | null>(null);
  let players = $state<Player[]>([]);

  // Brouillon gardé sur l'appareil, par tournoi (simple confort : peut être absent).
  const draftKey = $derived(`usptja-sms-${tournamentId}`);
  let body = $state('');
  let mode = $state<'group' | 'each'>('group');

  let templates = $state<Template[]>([]);
  /** Applique un message pré-écrit ; un message personnalisé passe en envoi un par un. */
  function useTemplate(tid: string) {
    const t = templates.find((x) => x.id === tid);
    if (!t) return;
    body = t.body;
    mode = hasVariables(t.body) ? 'each' : 'group';
    idx = 0;
  }

  onMount(async () => {
    tournament = (await getTournament(tournamentId)) ?? null;
    players = (await db.players.bulkGet(playerIds)).filter((p): p is Player => !!p);
    templates = await listTemplates();
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        body = saved;
        if (hasVariables(saved)) mode = 'each';
      }
    } catch {
      /* stockage indisponible */
    }
  });

  $effect(() => {
    try {
      if (body) localStorage.setItem(draftKey, body);
      else localStorage.removeItem(draftKey);
    } catch {
      /* stockage indisponible */
    }
  });

  /** Destinataires : joueurs avec un numéro de portable valide. */
  const recipients = $derived(
    players
      .filter((p) => p.phone && p.phone.kind !== 'fixed')
      .sort((a, b) => fold(`${a.lastName} ${a.firstName}`).localeCompare(fold(`${b.lastName} ${b.firstName}`))),
  );
  const excluded = $derived(players.filter((p) => !p.phone || p.phone.kind === 'fixed'));
  const name = (p: Player) => `${p.firstName} ${p.lastName}`;

  let textarea: HTMLTextAreaElement | undefined = $state();
  async function insertVar(v: string) {
    const token = `{${v}}`;
    const start = textarea?.selectionStart ?? body.length;
    const end = textarea?.selectionEnd ?? body.length;
    body = body.slice(0, start) + token + body.slice(end);
    await tick();
    textarea?.focus();
    textarea?.setSelectionRange(start + token.length, start + token.length);
  }

  // --- SMS groupé : même texte pour tous, par paquets ---
  const groups = $derived(chunks(recipients, GROUP_SIZE));
  let opened = $state<Set<number>>(new Set());
  const groupBlocked = $derived(hasVariables(body));
  function markOpened(i: number) {
    opened = new Set([...opened, i]);
  }

  // --- Un par un : texte personnalisé ---
  const rendered = $derived(recipients.map((p) => ({ player: p, ...render(body, p, tournament?.name ?? '') })));
  const unknown = $derived([...new Set(rendered.flatMap((r) => r.unknown))]);
  const withEmpty = $derived(rendered.filter((r) => r.empty.length));
  let idx = $state(0);
  const cur = $derived(rendered[idx]);
  const done = $derived(idx >= rendered.length);
  function next() {
    idx++;
  }

  const mobile = isMobile();
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1>SMS</h1>
  </div>

  <div class="card stack">
    <p><strong>{recipients.length} destinataire{recipients.length > 1 ? 's' : ''}</strong>{#if recipients.length <= 3} : {recipients.map(name).join(', ')}{/if}</p>
    {#if excluded.length}
      <p class="notice">Sans numéro de portable, non contactés : {excluded.map(name).join(', ')}.</p>
    {/if}
    {#if !mobile}
      <p class="muted small">
        Les SMS s'envoient depuis l'application Messages du téléphone : ouvrez USPTJA sur votre téléphone. Sur PC, le lien
        n'ouvre que l'application de SMS de Windows, si elle est reliée à votre téléphone.
      </p>
    {/if}
  </div>

  {#if recipients.length}
    <div class="seg modes">
      <button aria-pressed={mode === 'group'} onclick={() => (mode = 'group')}>Groupé</button>
      <button aria-pressed={mode === 'each'} onclick={() => { mode = 'each'; idx = 0; }}>Personnalisé, un par un</button>
    </div>

    <div class="card stack">
      <div>
        <label for="tpl">Message pré-écrit</label>
        <div class="row">
          <select id="tpl" onchange={(e) => { useTemplate(e.currentTarget.value); e.currentTarget.value = ''; }}>
            <option value="">Choisir un message…</option>
            {#each templates as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
          </select>
          <button class="ghost" onclick={() => push({ name: 'templates' })}>Gérer</button>
        </div>
      </div>
      <div>
        <label for="body">Message</label>
        <textarea id="body" bind:this={textarea} bind:value={body} rows="5"
          placeholder={mode === 'each' ? 'Bonjour {prénom}, …' : 'Bonjour, …'}></textarea>
        <p class="muted small">{[...body].length} caractères</p>
      </div>
      {#if mode === 'each'}
        <div>
          <span class="lbl">Insérer une donnée du joueur</span>
          <div class="chips">
            {#each VARIABLES as v (v.name)}<button class="chip" onclick={() => insertVar(v.name)}>{v.name}</button>{/each}
          </div>
        </div>
      {/if}
    </div>

    {#if mode === 'group'}
      <div class="card stack">
        <h2>Envoi groupé</h2>
        {#if groupBlocked}
          <p class="notice">
            Le message contient des données à remplacer, comme {'{prénom}'} : choisissez « Personnalisé, un par un », ou
            retirez-les.
          </p>
        {:else}
          <p class="muted">
            Un même SMS, envoyé séparément à chaque joueur.
            {#if groups.length > 1}Les joueurs sont répartis en {groups.length} SMS de {GROUP_SIZE} destinataires au plus.{/if}
          </p>
          {#each groups as g, i (i)}
            <a class="btn primary" class:done={opened.has(i)} href={smsLink(g.map((p) => p.phone!.e164), body)} onclick={() => markOpened(i)}>
              {opened.has(i) ? '✓ ' : ''}{groups.length > 1
                ? `Ouvrir le SMS ${i + 1} (joueurs ${i * GROUP_SIZE + 1} à ${i * GROUP_SIZE + g.length})`
                : `Ouvrir le SMS pour les ${g.length} joueurs`}
            </a>
          {/each}
          <p class="muted small">
            Dans l'application Messages, appuyez sur « Envoyer ». Sur Android, pour que chaque joueur reçoive un SMS
            normal et ne voie pas les autres, réglez Messages ➜ Paramètres ➜ Messages de groupe sur l'envoi individuel.
          </p>
        {/if}
      </div>
    {:else}
      <div class="card stack">
        <h2>Envoi un par un</h2>
        {#if !body.trim()}
          <p class="muted">Écrivez le message ci-dessus. Les données entre accolades, comme {'{prénom}'}, sont remplacées pour chaque joueur.</p>
        {:else if unknown.length}
          <p class="error">Donnée inconnue : {unknown.map((u) => `{${u}}`).join(', ')}. Vérifiez l'orthographe ou utilisez les boutons.</p>
        {:else if done}
          <p>✓ Les {rendered.length} messages ont été ouverts.</p>
          <button onclick={() => (idx = 0)}>Recommencer depuis le premier</button>
        {:else if cur}
          {#if withEmpty.length}
            <p class="notice">
              Donnée vide pour : {withEmpty.slice(0, 5).map((r) => `${name(r.player)} (${r.empty.join(', ')})`).join(', ')}{withEmpty.length > 5 ? '…' : ''}
            </p>
          {/if}
          <progress max={rendered.length} value={idx}></progress>
          <p><strong>{idx + 1} / {rendered.length} · {name(cur.player)}</strong> · {formatPhone(cur.player.phone!.e164)}</p>
          <p class="bubble">{cur.text}</p>
          <a class="btn primary" href={smsLink(cur.player.phone!.e164, cur.text)} onclick={() => setTimeout(next, 300)}>
            Ouvrir le SMS pour {cur.player.firstName}
          </a>
          <p class="muted small">Appuyez sur « Envoyer » dans Messages, puis revenez ici : le joueur suivant s'affiche.</p>
          <div class="grid2">
            <button disabled={idx === 0} onclick={() => idx--}>Précédent</button>
            <button onclick={next}>Passer ce joueur</button>
          </div>
        {/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  p {
    margin: 0;
  }
  .small {
    font-size: 13px;
  }
  .modes {
    margin-bottom: 12px;
  }
  .modes button {
    flex: 1;
  }
  .lbl {
    display: block;
    font-size: 14px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    min-height: 36px;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 14px;
    background: var(--surface-2);
  }
  .bubble {
    white-space: pre-wrap;
    background: var(--surface-2);
    border-radius: 14px 14px 14px 4px;
    padding: 10px 12px;
  }
  .btn {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: var(--tap);
    padding: 0 14px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
    text-align: center;
  }
  .btn.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-fg);
    font-weight: 600;
  }
  .btn.done {
    opacity: 0.6;
  }
  progress {
    width: 100%;
    height: 10px;
  }
</style>
