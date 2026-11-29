<script lang="ts">
  import { onMount } from 'svelte';
  import { getPlayer, getTournament, listTemplates, type Player, type Template } from '../lib/db';
  import { amounts } from '../lib/moja';
  import { formatPhone } from '../lib/phone';
  import { mailLink } from '../lib/mail';
  import { render, smsLink } from '../lib/sms';
  import { back, push } from '../lib/state.svelte';
  import { euros } from '../lib/text';
  import Sheet from '../components/Sheet.svelte';

  let { id }: { id: string } = $props();

  let player = $state<Player | null>(null);
  let tournamentName = $state('');
  let templates = $state<Template[]>([]);
  let loaded = $state(false);

  onMount(async () => {
    player = (await getPlayer(id)) ?? null;
    if (player) tournamentName = (await getTournament(player.tournamentId))?.name ?? '';
    templates = await listTemplates();
    loaded = true;
  });

  /** Choix du message pré-écrit avant d'ouvrir Messages. */
  let choosing = $state(false);
  const canSms = $derived(!!player?.phone && player.phone.kind !== 'fixed');
  /** Messages pré-écrits remplis avec les données de ce joueur. */
  const ready = $derived(player ? templates.map((t) => ({ t, text: render(t.body, player!, tournamentName).text })) : []);

  const money = $derived(player ? amounts(player) : null);

  let copied = $state(false);
  async function copyPhone() {
    if (!player?.phone) return;
    try {
      await navigator.clipboard.writeText(player.phone.e164);
      copied = true;
      setTimeout(() => (copied = false), 1500);
    } catch {
      /* presse-papiers indisponible */
    }
  }
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1 class="title">{player ? `${player.civility ? `${player.civility} ` : ''}${player.firstName} ${player.lastName}` : ''}</h1>
  </div>

  {#if loaded && !player}
    <p>Ce joueur n'existe plus.</p>
  {:else if player}
    <div class="card stack">
      <div class="phone">
        {#if player.phone}
          <button class="link" onclick={copyPhone} title="Copier le numéro">{formatPhone(player.phone.e164)}</button>
          {#if copied}<span class="badge">copié</span>{/if}
          {#if player.phone.kind === 'fixed'}<span class="badge">fixe</span>{/if}
          {#if player.phone.country !== 'FR'}<span class="badge">{player.phone.country}</span>{/if}
        {:else if player.phoneRaw}
          <span class="error">Numéro invalide : « {player.phoneRaw} »</span>
        {:else}
          <span class="muted">Pas de numéro de téléphone</span>
        {/if}
      </div>
      <div class="actions">
        <a class="btn primary" class:off={!player.phone} href={player.phone ? `tel:${player.phone.e164}` : undefined}>Appeler</a>
        <button class="primary" disabled={!canSms} onclick={() => (choosing = true)}>SMS</button>
        <a class="btn" class:off={!player.email} href={player.email ? mailLink([player.email]) : undefined}>E-mail</a>
      </div>
      {#if player.email}<p class="muted small">{player.email}</p>{/if}
    </div>

    <div class="card">
      <dl>
        <dt>Classement</dt><dd>{player.ranking || '—'}</dd>
        <dt>Club</dt><dd>{player.club || '—'}</dd>
        <dt>Licence</dt><dd>{player.licence || '—'}{player.licenceYear ? ` (${player.licenceYear})` : ''}</dd>
        <dt>Naissance</dt><dd>{player.birthDate || '—'}{player.ageCategory ? ` · ${player.ageCategory}` : ''}</dd>
        {#if money}
          <dt>Montant payé</dt><dd>{euros(money.paid)}</dd>
          <dt>Montant dû</dt><dd>{euros(money.due)}</dd>
        {/if}
        {#each Object.entries(player.extra) as [k, v] (k)}
          {#if v}<dt>{k}</dt><dd>{v}</dd>{/if}
        {/each}
      </dl>
    </div>

    <div class="card stack">
      <h2>Épreuves</h2>
      {#each player.entries as e, i (i)}
        <div class="entry">
          <strong>{e.event || 'Épreuve'}</strong>
          <span class="muted small">
            {[e.status, e.registeredAt && `inscrit le ${e.registeredAt}`, e.online === 'Oui' ? 'en ligne' : e.online === 'Non' ? 'hors ligne' : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
      {/each}
    </div>

    {#if player.comments}
      <div class="card">
        <h2>Commentaires</h2>
        <p class="comments">{player.comments}</p>
      </div>
    {/if}
  {/if}
</div>

{#if choosing && player?.phone}
  <Sheet title="SMS à {player.firstName} {player.lastName}" onClose={() => (choosing = false)}>
    <p class="muted small hint">Choisissez un message : Messages s'ouvre avec le texte prêt, à compléter si besoin.</p>
    {#each ready as r (r.t.id)}
      <a class="choice" href={smsLink(player.phone.e164, r.text)} onclick={() => (choosing = false)}>
        <strong>{r.t.name}</strong>
        <span>{r.text}</span>
      </a>
    {/each}
    <a class="choice" href={smsLink(player.phone.e164)} onclick={() => (choosing = false)}>
      <strong>Message vide</strong>
      <span>Écrire le texte directement dans Messages.</span>
    </a>
    <button class="ghost" onclick={() => { choosing = false; push({ name: 'templates' }); }}>Gérer les messages pré-écrits</button>
  </Sheet>
{/if}

<style>
  .hint {
    margin-bottom: 10px;
  }
  .choice {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 14px;
    margin-bottom: 8px;
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
  }
  .choice span {
    color: var(--muted);
    font-size: 14px;
    white-space: pre-wrap;
  }
  .title {
    font-size: 19px;
  }
  .phone {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    min-height: auto;
    font-size: 24px;
    font-weight: 700;
    color: var(--text);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 8px;
  }
  .btn {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: var(--tap);
    border-radius: var(--radius);
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    text-decoration: none;
  }
  .btn.primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-fg);
    font-weight: 600;
  }
  .btn.off {
    opacity: 0.45;
    pointer-events: none;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 6px 14px;
    margin: 0;
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
  }
  .entry {
    display: flex;
    flex-direction: column;
  }
  .small {
    font-size: 14px;
  }
  .comments {
    white-space: pre-wrap;
    margin: 0;
  }
  p {
    margin: 0;
  }
</style>
