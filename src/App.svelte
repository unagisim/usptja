<script lang="ts">
  import { onMount } from 'svelte';
  import { current, initNav } from './lib/state.svelte';
  import Home from './screens/Home.svelte';
  import ImportScreen from './screens/ImportScreen.svelte';
  import TournamentScreen from './screens/TournamentScreen.svelte';
  import PlayerScreen from './screens/PlayerScreen.svelte';
  import ComposeScreen from './screens/ComposeScreen.svelte';
  import TemplatesScreen from './screens/TemplatesScreen.svelte';
  import SettingsScreen from './screens/SettingsScreen.svelte';

  onMount(initNav);

  const route = $derived(current());
</script>

{#key route}
  {#if route.name === 'home'}
    <Home />
  {:else if route.name === 'import'}
    <ImportScreen tournamentId={route.tournamentId} />
  {:else if route.name === 'tournament'}
    <TournamentScreen id={route.id} />
  {:else if route.name === 'player'}
    <PlayerScreen id={route.id} />
  {:else if route.name === 'compose'}
    <ComposeScreen tournamentId={route.tournamentId} playerIds={route.playerIds} />
  {:else if route.name === 'templates'}
    <TemplatesScreen />
  {:else}
    <SettingsScreen />
  {/if}
{/key}
