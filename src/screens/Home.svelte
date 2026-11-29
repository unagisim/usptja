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

  /** Tournoi dont la suppression attend une confirmation. */
  let confirmId = $state<string | null>(null);
  let deleteError = $state('');
  async function remove(id: string) {
    deleteError = '';
    try {
      await deleteTournament(id);
      confirmId = null;
      await load();
    } catch {
      deleteError = 'La suppression a échoué. Réessayez.';
    }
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
        <span>Supprimer définitivement les joueurs de : {stale.map((t) => t.name).join(', ')} ?</span>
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
    {#if deleteError}<p class="error" role="alert">{deleteError}</p>{/if}
    {#each tournaments as t (t.id)}
      <div class="line" class:confirming={confirmId === t.id}>
        <button class="item" onclick={() => push({ name: 'tournament', id: t.id })}>
          <strong>{t.name}</strong>
          <span class="muted">{dates(t)} · {counts[t.id] ?? '…'} joueurs</span>
        </button>
        {#if confirmId === t.id}
          <div class="confirm" role="alertdialog" aria-label="Confirmer la suppression">
            <span>Supprimer définitivement « {t.name} » et ses {counts[t.id] ?? ''} joueurs ? Cette action est irréversible.</span>
            <div class="grid2">
              <button onclick={() => (confirmId = null)}>Annuler</button>
              <button class="danger" onclick={() => remove(t.id)}>Supprimer</button>
            </div>
          </div>
        {:else}
          <button class="trash" aria-label="Supprimer le tournoi {t.name}" title="Supprimer" onclick={() => (confirmId = t.id)}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"
              ><path
                d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
              /></svg
            >
          </button>
        {/if}
      </div>
    {/each}
  {:else}
    <div class="card stack">
      <h2>Pour commencer</h2>
      <p>Dans Moja, ouvrez votre tournoi et exportez la <strong>liste des joueurs</strong> (fichier Excel ou CSV).</p>
      <p>Importez ensuite ce fichier ici. Les données restent sur cet appareil.</p>
    </div>
  {/if}

  <button class="wide" onclick={() => push({ name: 'templates' })}>Messages pré-écrits (SMS)</button>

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
  .line {
    display: flex;
    gap: 6px;
    align-items: stretch;
    margin-bottom: 8px;
  }
  .line .item {
    flex: 1;
    min-width: 0;
    margin-bottom: 0;
  }
  .line.confirming {
    flex-direction: column;
  }
  .trash {
    flex: none;
    width: 48px;
    padding: 0;
    color: var(--muted);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .confirm {
    background: var(--danger-bg);
    color: var(--danger);
    border-radius: var(--radius);
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 14px;
  }
  /* Sur le fond rouge pâle de la confirmation, le bouton Supprimer est en rouge plein. */
  .confirm .danger {
    background: var(--danger);
    border-color: var(--danger);
    color: var(--danger-bg);
  }
  .version {
    font-size: 13px;
    margin-top: 24px;
  }
</style>
