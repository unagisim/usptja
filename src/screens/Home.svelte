<script lang="ts">
  import { onMount } from 'svelte';
  import { db, deleteTournament, isStale, listTournaments, type Tournament } from '../lib/db';
  import { app, push } from '../lib/state.svelte';
  import { pwa, applyUpdate, install } from '../lib/pwa.svelte';

  let tournaments = $state<Tournament[]>([]);
  let counts = $state<Record<string, number>>({});

  async function load() {
    tournaments = await listTournaments();
    const c: Record<string, number> = {};
    for (const t of tournaments) c[t.id] = await db.players.where('tournamentId').equals(t.id).count();
    counts = c;
  }
  onMount(load);

  const stale = $derived(tournaments.filter((t) => isStale(t, app.settings.purgeDays)));

  const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  function dates(t: Tournament): string {
    if (t.startDate && t.endDate && t.startDate !== t.endDate) return `du ${day(t.startDate)} au ${day(t.endDate)}`;
    if (t.startDate) return day(t.startDate);
    return `importé le ${new Date(t.importedAt).toLocaleDateString('fr-FR')}`;
  }

  let purging = $state(false);
  async function purge() {
    for (const t of stale) await deleteTournament(t.id);
    purging = false;
    await load();
  }
</script>

<div class="page">
  <div class="topbar brand">
    <img src="{import.meta.env.BASE_URL}logo.png" alt="US Pontet Tennis" width="56" height="55" />
    <h1>USPTJA<small>Assistant du juge-arbitre</small></h1>
    <button class="ghost" onclick={() => push({ name: 'settings' })}>Réglages</button>
  </div>

  {#if pwa.needRefresh}
    <div class="notice row">
      <span style="flex:1">Une nouvelle version est prête.</span>
      <button class="primary" onclick={applyUpdate}>Mettre à jour</button>
    </div>
  {/if}

  <button class="primary big" onclick={() => push({ name: 'import' })}>Importer un tournoi Moja</button>

  {#if stale.length}
    <div class="notice stack" role="status">
      {#if purging}
        <span>Supprimer définitivement les joueurs et l'historique des SMS de : {stale.map((t) => t.name).join(', ')} ?</span>
        <div class="grid2">
          <button onclick={() => (purging = false)}>Annuler</button>
          <button class="danger" onclick={purge}>Supprimer</button>
        </div>
      {:else}
        <span>
          {stale.length === 1 ? 'Un tournoi est terminé' : `${stale.length} tournois sont terminés`} depuis plus de {app.settings.purgeDays} jours.
          Pensez à supprimer les données personnelles des joueurs.
        </span>
        <button onclick={() => (purging = true)}>Supprimer ces données</button>
      {/if}
    </div>
  {/if}

  {#if tournaments.length}
    <h2>Tournois</h2>
    {#each tournaments as t (t.id)}
      <button class="item" onclick={() => push({ name: 'tournament', id: t.id })}>
        <strong>{t.name}</strong>
        <span class="muted">{dates(t)} · {counts[t.id] ?? '…'} joueurs</span>
      </button>
    {/each}
  {:else}
    <div class="card stack">
      <h2>Pour commencer</h2>
      <p>Dans Moja, ouvrez votre tournoi et exportez la <strong>liste des joueurs</strong> (fichier Excel ou CSV).</p>
      <p>Importez ensuite ce fichier ici. Les données restent sur cet appareil.</p>
    </div>
  {/if}

  <button class="wide" onclick={() => push({ name: 'templates' })}>Messages types</button>

  {#if pwa.canInstall}
    <button class="wide" onclick={install}>Installer l'application sur l'écran d'accueil</button>
  {/if}

  <p class="muted version">Version {__APP_VERSION__} ({__APP_COMMIT__})</p>
</div>

<style>
  .brand {
    gap: 10px;
  }
  .brand img {
    flex: none;
    border-radius: 10px;
    background: #fff;
  }
  .brand h1 {
    flex: 1;
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }
  .brand small {
    font-size: 13px;
    font-weight: 500;
    color: var(--muted);
  }
  .big {
    width: 100%;
    min-height: 64px;
    font-size: 18px;
    margin: 8px 0 16px;
  }
  .notice {
    margin-bottom: 16px;
  }
  h2 {
    margin-top: 12px;
  }
  .wide {
    width: 100%;
    margin-top: 12px;
  }
  .version {
    font-size: 13px;
    margin-top: 24px;
  }
</style>
