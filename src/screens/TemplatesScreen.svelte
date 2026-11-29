<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { deleteTemplate, listTemplates, saveTemplate, type Template } from '../lib/db';
  import { VARIABLES } from '../lib/sms';
  import { back } from '../lib/state.svelte';
  import Sheet from '../components/Sheet.svelte';

  let templates = $state<Template[]>([]);
  onMount(async () => {
    templates = await listTemplates();
  });

  /** Message en cours de modification (sans id : nouveau message). */
  let editing = $state<{ id?: string; name: string; body: string } | null>(null);
  let confirmDelete = $state(false);
  let textarea: HTMLTextAreaElement | undefined = $state();

  function edit(t?: Template) {
    editing = t ? { id: t.id, name: t.name, body: t.body } : { name: '', body: '' };
    confirmDelete = false;
  }

  async function insertVar(name: string) {
    if (!editing) return;
    const token = `{${name}}`;
    const start = textarea?.selectionStart ?? editing.body.length;
    const end = textarea?.selectionEnd ?? editing.body.length;
    editing.body = editing.body.slice(0, start) + token + editing.body.slice(end);
    await tick();
    textarea?.focus();
    textarea?.setSelectionRange(start + token.length, start + token.length);
  }

  async function save() {
    if (!editing || !editing.name.trim() || !editing.body.trim()) return;
    await saveTemplate({ ...(editing.id ? { id: editing.id } : {}), name: editing.name.trim(), body: editing.body.trim() });
    templates = await listTemplates();
    editing = null;
  }

  async function remove() {
    if (!editing?.id) return;
    await deleteTemplate(editing.id);
    templates = await listTemplates();
    editing = null;
  }
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back}>← Retour</button>
    <h1>Messages pré-écrits</h1>
  </div>

  <button class="primary wide" onclick={() => edit()}>Nouveau message</button>

  {#each templates as t (t.id)}
    <button class="item" onclick={() => edit(t)}>
      <strong>{t.name}</strong>
      <span class="body">{t.body}</span>
    </button>
  {:else}
    <p class="muted">Aucun message pré-écrit.</p>
  {/each}

  <p class="muted small">
    Ces messages sont proposés au moment d'envoyer un SMS, depuis la fiche d'un joueur ou une sélection. Les données entre
    accolades, comme {'{prénom}'}, sont remplacées par celles de chaque joueur. Remplacez les « ... » au moment de l'envoi.
  </p>
</div>

{#if editing}
  <Sheet title={editing.id ? 'Modifier le message' : 'Nouveau message'} onClose={() => (editing = null)}>
    <div class="stack">
      <div>
        <label for="t-name">Nom</label>
        <input id="t-name" bind:value={editing.name} placeholder="Convocation" />
      </div>
      <div>
        <label for="t-body">Message</label>
        <textarea id="t-body" bind:this={textarea} bind:value={editing.body} rows="6"></textarea>
      </div>
      <div>
        <span class="lbl">Insérer une donnée du joueur</span>
        <div class="chips">
          {#each VARIABLES as v (v.name)}<button class="chip" onclick={() => insertVar(v.name)}>{v.name}</button>{/each}
        </div>
      </div>
      <button class="primary" disabled={!editing.name.trim() || !editing.body.trim()} onclick={save}>Enregistrer</button>
      {#if editing.id}
        {#if confirmDelete}
          <p class="error">Supprimer définitivement ce message ?</p>
          <div class="grid2">
            <button onclick={() => (confirmDelete = false)}>Annuler</button>
            <button class="danger" onclick={remove}>Supprimer</button>
          </div>
        {:else}
          <button class="danger" onclick={() => (confirmDelete = true)}>Supprimer ce message</button>
        {/if}
      {/if}
    </div>
  </Sheet>
{/if}

<style>
  .wide {
    width: 100%;
    margin-bottom: 12px;
  }
  .body {
    color: var(--muted);
    font-size: 14px;
    white-space: pre-wrap;
  }
  .small {
    font-size: 13px;
    margin-top: 16px;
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
    min-height: 36px !important;
    width: auto !important;
    margin: 0 !important;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 14px;
    background: var(--surface-2);
  }
  p {
    margin: 0;
  }
</style>
