<script lang="ts">
  import { onMount } from 'svelte';
  import {
    deleteTournament,
    getTournament,
    listPlayers,
    messagesOfTournament,
    updateTournament,
    type Player,
    type SentMessage,
    type Tournament,
  } from '../lib/db';
  import { amounts, eventsOf } from '../lib/moja';
  import { formatPhone } from '../lib/phone';
  import { byRanking, rankValue } from '../lib/ranking';
  import { mailLink } from '../lib/sms';
  import { back, push } from '../lib/state.svelte';
  import { matchesPlayer, phoneKeys } from '../lib/search';
  import { activeCount, emptyFilters, matchesFilters, rankingOf, sexOf, type Filters } from '../lib/filters';
  import { fold } from '../lib/text';
  import Sheet from '../components/Sheet.svelte';
  import MessageList from '../components/MessageList.svelte';

  let { id }: { id: string } = $props();

  let tournament = $state<Tournament | null>(null);
  let players = $state<Player[]>([]);
  let messages = $state<SentMessage[]>([]);
  let loaded = $state(false);

  onMount(async () => {
    tournament = (await getTournament(id)) ?? null;
    players = await listPlayers(id);
    messages = await messagesOfTournament(id);
    loaded = true;
  });

  let tab = $state<'players' | 'messages'>('players');

  // --- Recherche, filtres, tri ---
  let query = $state('');
  let f = $state<Filters>(emptyFilters());
  let sort = $state<'name' | 'firstName' | 'ranking' | 'club'>('name');
  let showFilters = $state(false);

  const events = $derived([...new Set(players.flatMap(eventsOf))].sort());
  const clubs = $derived([...new Set(players.map((p) => p.club).filter(Boolean))].sort((a, b) => fold(a).localeCompare(fold(b))));
  const statuses = $derived([...new Set(players.flatMap((p) => p.entries.map((e) => e.status)).filter(Boolean))].sort());
  /** Classements présents dans le tournoi, du plus faible au meilleur. */
  const rankings = $derived([...new Set(players.map(rankingOf))].sort((a, b) => rankValue(a) - rankValue(b)));
  const hasSexes = $derived(players.some((p) => sexOf(p)));

  const nameKey = (p: Player) => fold(`${p.lastName} ${p.firstName}`);
  /** Formes de chaque numéro, calculées une fois pour la recherche. */
  const keys = $derived(new Map(players.map((p) => [p.id, phoneKeys(p)])));
  const filtered = $derived(
    players
      .filter((p) => matchesPlayer(p, query, keys.get(p.id)))
      .filter((p) => matchesFilters(p, f))
      .sort((a, b) => {
        if (sort === 'firstName') return fold(`${a.firstName} ${a.lastName}`).localeCompare(fold(`${b.firstName} ${b.lastName}`));
        if (sort === 'ranking') return byRanking(a.ranking, b.ranking) || nameKey(a).localeCompare(nameKey(b));
        if (sort === 'club') return fold(a.club).localeCompare(fold(b.club)) || nameKey(a).localeCompare(nameKey(b));
        return nameKey(a).localeCompare(nameKey(b));
      }),
  );
  const activeFilters = $derived(activeCount(f));

  function resetFilters() {
    f = emptyFilters();
  }

  // --- Sélection ---
  let selecting = $state(false);
  let selected = $state<Set<string>>(new Set());

  function toggle(pid: string) {
    const s = new Set(selected);
    if (s.has(pid)) s.delete(pid);
    else s.add(pid);
    selected = s;
  }
  const allFilteredSelected = $derived(filtered.length > 0 && filtered.every((p) => selected.has(p.id)));
  function toggleAll() {
    const s = new Set(selected);
    if (allFilteredSelected) filtered.forEach((p) => s.delete(p.id));
    else filtered.forEach((p) => s.add(p.id));
    selected = s;
  }
  function stopSelecting() {
    selecting = false;
    selected = new Set();
  }
  const selectedPlayers = $derived(players.filter((p) => selected.has(p.id)));
  const selectedEmails = $derived([...new Set(selectedPlayers.map((p) => p.email).filter(Boolean))]);

  function sms() {
    push({ name: 'compose', tournamentId: id, playerIds: selectedPlayers.map((p) => p.id) });
  }
  function email() {
    location.href = mailLink(selectedEmails, tournament?.name ?? '');
  }

  // --- Modification et suppression ---
  let editing = $state(false);
  let editName = $state('');
  let editStart = $state('');
  let editEnd = $state('');
  let confirmDelete = $state(false);
  let menu = $state(false);

  function openEdit() {
    if (!tournament) return;
    editName = tournament.name;
    editStart = tournament.startDate;
    editEnd = tournament.endDate;
    menu = false;
    editing = true;
  }
  async function saveEdit() {
    if (!tournament || !editName.trim()) return;
    const patch = { name: editName.trim(), startDate: editStart, endDate: editEnd || editStart };
    await updateTournament(id, patch);
    tournament = { ...tournament, ...patch };
    editing = false;
  }
  async function remove() {
    await deleteTournament(id);
    back();
  }

  const phoneText = (p: Player) => (p.phone ? formatPhone(p.phone.e164) : p.phoneRaw ? 'numéro invalide' : 'pas de numéro');
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1 class="title">{tournament?.name ?? ''}</h1>
    <button class="ghost" aria-label="Actions du tournoi" onclick={() => (menu = true)}>⋯</button>
  </div>

  {#if loaded && !tournament}
    <p>Ce tournoi n'existe plus.</p>
  {:else if tournament}
    <div class="seg tabs">
      <button aria-pressed={tab === 'players'} onclick={() => (tab = 'players')}>Joueurs ({players.length})</button>
      <button aria-pressed={tab === 'messages'} onclick={() => (tab = 'messages')}>SMS envoyés ({messages.length})</button>
    </div>

    {#if tab === 'players'}
      <div class="row search">
        <input
          type="search"
          bind:value={query}
          placeholder="Nom, tél., club, 15/2…"
          aria-label="Rechercher un joueur"
          autocomplete="off"
        />
        <button class="ghost" aria-expanded={showFilters} onclick={() => (showFilters = !showFilters)}>
          Filtres{activeFilters ? ` (${activeFilters})` : ''}
        </button>
      </div>

      {#if showFilters}
        <div class="card stack filters">
          <div class="grid2">
            <div>
              <label for="f-first">Prénom</label>
              <input id="f-first" bind:value={f.firstName} autocomplete="off" />
            </div>
            <div>
              <label for="f-last">Nom</label>
              <input id="f-last" bind:value={f.lastName} autocomplete="off" />
            </div>
          </div>
          {#if hasSexes}
            <div>
              <span class="lbl">Sexe</span>
              <div class="seg">
                <button aria-pressed={f.sex === ''} onclick={() => (f.sex = '')}>Tous</button>
                <button aria-pressed={f.sex === 'M'} onclick={() => (f.sex = 'M')}>Messieurs</button>
                <button aria-pressed={f.sex === 'F'} onclick={() => (f.sex = 'F')}>Dames</button>
              </div>
            </div>
          {/if}
          <div>
            <span class="lbl">Classement</span>
            <div class="grid2">
              <select bind:value={f.rankFrom} aria-label="Classement minimum">
                <option value="">De : tous</option>
                {#each rankings as r (r)}<option value={r}>De {r}</option>{/each}
              </select>
              <select bind:value={f.rankTo} aria-label="Classement maximum">
                <option value="">À : tous</option>
                {#each rankings as r (r)}<option value={r}>À {r}</option>{/each}
              </select>
            </div>
          </div>
          {#if events.length > 1}
            <div>
              <label for="f-event">Tableau</label>
              <select id="f-event" bind:value={f.event}>
                <option value="">Tous</option>
                {#each events as e (e)}<option value={e}>{e}</option>{/each}
              </select>
            </div>
          {/if}
          <div>
            <label for="f-club">Club</label>
            <select id="f-club" bind:value={f.club}>
              <option value="">Tous</option>
              {#each clubs as c (c)}<option value={c}>{c}</option>{/each}
            </select>
          </div>
          {#if statuses.length > 1}
            <div>
              <label for="f-status">Statut</label>
              <select id="f-status" bind:value={f.status}>
                <option value="">Tous</option>
                {#each statuses as s (s)}<option value={s}>{s}</option>{/each}
              </select>
            </div>
          {/if}
          <label class="check"><input type="checkbox" bind:checked={f.noPhone} /> Sans numéro de portable</label>
          <label class="check"><input type="checkbox" bind:checked={f.toPay} /> Reste à payer</label>
          <div>
            <label for="f-sort">Trier par</label>
            <select id="f-sort" bind:value={sort}>
              <option value="name">Nom</option>
              <option value="firstName">Prénom</option>
              <option value="ranking">Classement</option>
              <option value="club">Club</option>
            </select>
          </div>
          {#if activeFilters}<button onclick={resetFilters}>Effacer les filtres</button>{/if}
        </div>
      {/if}

      <div class="row listhead">
        <span class="muted grow">{filtered.length} joueur{filtered.length > 1 ? 's' : ''}</span>
        {#if selecting}
          <button class="ghost" onclick={toggleAll}>{allFilteredSelected ? 'Tout décocher' : 'Tout cocher'}</button>
          <button class="ghost" onclick={stopSelecting}>Terminer</button>
        {:else}
          <button class="ghost" onclick={() => (selecting = true)}>Sélectionner</button>
        {/if}
      </div>

      {#each filtered as p (p.id)}
        <div class="line">
          {#if selecting}
            <input type="checkbox" class="pick" checked={selected.has(p.id)} onchange={() => toggle(p.id)} aria-label="Sélectionner {p.firstName} {p.lastName}" />
          {/if}
          <button class="item" onclick={() => (selecting ? toggle(p.id) : push({ name: 'player', id: p.id }))}>
            <span class="row name">
              <strong class="grow">{p.lastName} {p.firstName}</strong>
              <span class="badge">{p.ranking || 'NC'}</span>
            </span>
            <span class="muted small">{p.club}</span>
            <span class="small">
              <span class:bad={!p.phone || p.phone.kind === 'fixed'}>{phoneText(p)}</span>
              {#if amounts(p).remaining > 0}<span class="badge warn">reste {amounts(p).remaining} €</span>{/if}
              {#if events.length > 1}<span class="muted"> · {eventsOf(p).join(', ')}</span>{/if}
            </span>
          </button>
        </div>
      {:else}
        <p class="muted">Aucun joueur ne correspond.</p>
      {/each}

      {#if selecting}
        <div class="bottombar">
          <button class="primary" disabled={!selected.size} onclick={sms}>SMS ({selected.size})</button>
          <button disabled={!selectedEmails.length} onclick={email}>E-mail ({selectedEmails.length})</button>
        </div>
      {/if}
    {:else}
      <MessageList {messages} showPlayer />
    {/if}
  {/if}
</div>

{#if menu}
  <Sheet title="Tournoi" onClose={() => (menu = false)}>
    <button onclick={openEdit}>Modifier le nom et les dates</button>
    <button onclick={() => { menu = false; push({ name: 'import', tournamentId: id }); }}>Mettre à jour avec un nouvel export Moja</button>
    {#if confirmDelete}
      <p class="error">Supprimer définitivement ce tournoi, ses {players.length} joueurs et l'historique de ses SMS ? Cette action est irréversible.</p>
      <div class="grid2">
        <button onclick={() => (confirmDelete = false)}>Annuler</button>
        <button class="danger" onclick={remove}>Supprimer</button>
      </div>
    {:else}
      <button class="danger" onclick={() => (confirmDelete = true)}>Supprimer le tournoi et ses données</button>
    {/if}
  </Sheet>
{/if}

{#if editing}
  <Sheet title="Modifier le tournoi" onClose={() => (editing = false)}>
    <div class="stack">
      <div>
        <label for="e-name">Nom</label>
        <input id="e-name" bind:value={editName} />
      </div>
      <div class="grid2">
        <div>
          <label for="e-start">Début</label>
          <input id="e-start" type="date" bind:value={editStart} />
        </div>
        <div>
          <label for="e-end">Fin</label>
          <input id="e-end" type="date" bind:value={editEnd} min={editStart} />
        </div>
      </div>
      <button class="primary" disabled={!editName.trim()} onclick={saveEdit}>Enregistrer</button>
    </div>
  </Sheet>
{/if}

<style>
  .title {
    font-size: 19px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tabs {
    margin-bottom: 12px;
  }
  .tabs button {
    flex: 1;
  }
  .search {
    margin-bottom: 10px;
  }
  .search input {
    flex: 1;
  }
  .filters {
    margin-bottom: 10px;
  }
  .lbl {
    display: block;
    font-size: 14px;
    color: var(--muted);
    margin-bottom: 6px;
  }
  .seg button {
    flex: 1;
  }
  .listhead {
    margin-bottom: 8px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .pick {
    width: 26px;
    min-height: 26px;
    flex: none;
    margin-bottom: 8px;
  }
  .name {
    width: 100%;
  }
  .small {
    font-size: 14px;
  }
  .bad {
    color: var(--danger);
    font-weight: 600;
  }
</style>
