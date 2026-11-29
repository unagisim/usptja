<script lang="ts">
  import { deleteAllTournaments, type Theme } from '../lib/db';
  import { app, back, updateSettings } from '../lib/state.svelte';

  const themes: [Theme, string][] = [
    ['auto', 'Automatique'],
    ['light', 'Clair'],
    ['dark', 'Sombre'],
    ['sun', 'Plein soleil'],
  ];

  let confirmWipe = $state(false);
  let wiped = $state(false);
  async function wipe() {
    await deleteAllTournaments();
    confirmWipe = false;
    wiped = true;
  }
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1>Réglages</h1>
  </div>

  <div class="card stack">
    <h2>Affichage</h2>
    <div class="seg">
      {#each themes as [t, label] (t)}
        <button aria-pressed={app.settings.theme === t} onclick={() => updateSettings({ theme: t })}>{label}</button>
      {/each}
    </div>
  </div>

  <div class="card stack">
    <h2>Données personnelles</h2>
    <p class="muted">Les données des joueurs restent sur cet appareil. Elles ne sont envoyées à aucun serveur.</p>
    <div class="row">
      <label for="purge" class="grow">Proposer de supprimer un tournoi terminé depuis (jours)</label>
      <input
        id="purge"
        class="num"
        type="number"
        min="1"
        value={app.settings.purgeDays}
        onchange={(e) => {
          const n = Math.round(Number(e.currentTarget.value));
          if (n >= 1) void updateSettings({ purgeDays: n });
        }}
      />
    </div>
    {#if wiped}
      <p role="status">Tous les tournois et leurs joueurs ont été supprimés.</p>
    {:else if confirmWipe}
      <p class="error">Supprimer définitivement tous les tournois et leurs joueurs ? Les réglages sont conservés.</p>
      <div class="grid2">
        <button onclick={() => (confirmWipe = false)}>Annuler</button>
        <button class="danger" onclick={wipe}>Tout supprimer</button>
      </div>
    {:else}
      <button class="danger" onclick={() => (confirmWipe = true)}>Supprimer toutes les données des joueurs</button>
    {/if}
  </div>
</div>

<style>
  .grow {
    flex: 1;
    margin: 0;
    color: var(--text);
    font-size: 16px;
  }
  .num {
    width: 90px;
  }
  p {
    margin: 0;
  }
</style>
