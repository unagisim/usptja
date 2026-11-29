<script lang="ts">
  import { onMount } from 'svelte';
  import { createTournament, getTournament, listPlayers, reimportTournament, type Tournament } from '../lib/db';
  import { diffPlayers, FIELD_LABELS, parseMoja, type Field, type ImportDiff, type ImportResult } from '../lib/moja';
  import { readRows } from '../lib/sheet';
  import { back, replace } from '../lib/state.svelte';

  /** Si présent : mise à jour de ce tournoi par un nouvel export. */
  let { tournamentId }: { tournamentId?: string } = $props();

  let existing = $state<Tournament | null>(null);
  onMount(async () => {
    if (tournamentId) existing = (await getTournament(tournamentId)) ?? null;
  });

  let fileName = $state('');
  let result = $state<ImportResult | null>(null);
  let diff = $state<ImportDiff | null>(null);
  let error = $state('');
  let busy = $state(false);

  let name = $state('');
  let startDate = $state('');
  let endDate = $state('');

  async function onFile(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    if (!file) return;
    error = '';
    result = null;
    diff = null;
    fileName = file.name;
    try {
      const r = parseMoja(readRows(new Uint8Array(await file.arrayBuffer())));
      if (!r.players.length) throw new Error('Le fichier ne contient aucun joueur.');
      result = r;
      if (tournamentId) diff = diffPlayers(await listPlayers(tournamentId), r.players);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Fichier illisible.';
    }
  }

  const noPhone = $derived(result?.players.filter((p) => !p.phoneRaw) ?? []);
  const badPhone = $derived(result?.players.filter((p) => p.phoneRaw && !p.phone) ?? []);
  const fixedPhone = $derived(result?.players.filter((p) => p.phone && p.phone.kind === 'fixed') ?? []);
  const foreign = $derived(result?.players.filter((p) => p.phone && p.phone.country !== 'FR') ?? []);
  const missingFields = $derived(
    result ? (['phone', 'licence', 'email', 'event'] as Field[]).filter((f) => !result!.recognized[f]) : [],
  );

  const full = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;

  async function save() {
    if (!result) return;
    busy = true;
    error = '';
    try {
      if (tournamentId) {
        await reimportTournament(tournamentId, { fileName, extraColumns: result.extraColumns }, result.players);
        replace({ name: 'tournament', id: tournamentId });
      } else {
        const id = await createTournament(
          { name: name.trim(), startDate, endDate: endDate || startDate, fileName, extraColumns: result.extraColumns },
          result.players,
        );
        replace({ name: 'tournament', id });
      }
    } catch {
      error = "L'enregistrement a échoué. Réessayez.";
      busy = false;
    }
  }
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1>{tournamentId ? 'Mettre à jour' : 'Importer un tournoi'}</h1>
  </div>

  {#if existing}<p class="muted">Nouvel export Moja pour <strong>{existing.name}</strong>.</p>{/if}

  <div class="card stack">
    <label for="file">Liste des joueurs exportée de Moja (Excel ou CSV)</label>
    <input id="file" type="file" accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onchange={onFile} />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </div>

  {#if result}
    <div class="card stack">
      <h2>Contenu du fichier</h2>
      <p>
        <strong>{result.players.length} joueurs</strong>
        {#if result.rowCount !== result.players.length}({result.rowCount} inscriptions){/if}
      </p>
      {#if result.events.length}
        <div class="badges">
          {#each result.events as e (e)}<span class="badge">{e}</span>{/each}
        </div>
      {/if}
      <p class="muted">
        {Object.keys(result.recognized).length} colonnes reconnues{#if result.extraColumns.length}, {result.extraColumns.length} en plus conservées
          ({result.extraColumns.join(', ')}){/if}.
      </p>
      {#if missingFields.length}
        <p class="notice">Colonnes absentes : {missingFields.map((f) => FIELD_LABELS[f]).join(', ')}.</p>
      {/if}

      {#if noPhone.length || badPhone.length || fixedPhone.length}
        <h3>Téléphones à vérifier</h3>
        <ul>
          {#each noPhone as p (p.key)}<li>{full(p)} : <span class="badge warn">pas de numéro</span></li>{/each}
          {#each badPhone as p (p.key)}<li>{full(p)} : <span class="badge bad">numéro invalide</span> « {p.phoneRaw} »</li>{/each}
          {#each fixedPhone as p (p.key)}<li>{full(p)} : <span class="badge warn">numéro fixe, pas de SMS</span></li>{/each}
        </ul>
      {:else}
        <p>Tous les joueurs ont un numéro de portable valide.</p>
      {/if}
      {#if foreign.length}
        <p class="muted">Numéros hors métropole : {foreign.map((p) => `${full(p)} (${p.phone!.country})`).join(', ')}.</p>
      {/if}
    </div>

    {#if diff}
      <div class="card stack">
        <h2>Changements depuis le dernier import</h2>
        {#if !diff.added.length && !diff.removed.length && !diff.changed.length}
          <p>Aucun changement.</p>
        {/if}
        {#if diff.added.length}
          <h3>{diff.added.length} ajouté{diff.added.length > 1 ? 's' : ''}</h3>
          <p>{diff.added.map(full).join(', ')}</p>
        {/if}
        {#if diff.removed.length}
          <h3>{diff.removed.length} retiré{diff.removed.length > 1 ? 's' : ''}</h3>
          <p>{diff.removed.map(full).join(', ')}</p>
          <p class="muted">Leur historique de SMS reste consultable dans le tournoi.</p>
        {/if}
        {#if diff.changed.length}
          <h3>{diff.changed.length} modifié{diff.changed.length > 1 ? 's' : ''}</h3>
          <ul>
            {#each diff.changed as c (c.after.key)}<li>{full(c.after)} : {c.fields.join(', ')}</li>{/each}
          </ul>
        {/if}
        <button class="primary" disabled={busy} onclick={save}>Valider la mise à jour</button>
      </div>
    {:else if !tournamentId}
      <div class="card stack">
        <h2>Tournoi</h2>
        <div>
          <label for="name">Nom du tournoi</label>
          <input id="name" bind:value={name} placeholder="Open de l'US Pontet 2026" />
        </div>
        <div class="grid2">
          <div>
            <label for="start">Début</label>
            <input id="start" type="date" bind:value={startDate} />
          </div>
          <div>
            <label for="end">Fin</label>
            <input id="end" type="date" bind:value={endDate} min={startDate} />
          </div>
        </div>
        <button class="primary" disabled={busy || !name.trim()} onclick={save}>Importer {result.players.length} joueurs</button>
      </div>
    {/if}
  {/if}
</div>

<style>
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  ul {
    margin: 0;
    padding-left: 20px;
  }
  li {
    margin-bottom: 4px;
  }
  h3 {
    font-size: 16px;
    margin-bottom: 4px;
  }
  p {
    margin: 0;
  }
</style>
