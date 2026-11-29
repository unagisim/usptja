<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { deleteTemplate, listTemplates, saveTemplate, type Template } from '../lib/db';
  import { back } from '../lib/state.svelte';
  import { smsCount, variableNames } from '../lib/template';
  import Sheet from '../components/Sheet.svelte';

  let templates = $state<Template[]>([]);
  onMount(async () => {
    templates = await listTemplates();
  });

  /** Message type en cours de modification (id absent : nouveau). */
  let editing = $state<{ id?: string; name: string; body: string } | null>(null);
  let confirmDelete = $state(false);
  let textarea: HTMLTextAreaElement | undefined = $state();

  const vars = variableNames();

  function edit(t?: Template) {
    editing = t ? { id: t.id, name: t.name, body: t.body } : { name: '', body: '' };
    confirmDelete = false;
  }
  function duplicate(t: Template) {
    editing = { name: `${t.name} (copie)`, body: t.body };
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
    await saveTemplate({ ...(editing.id ? { id: editing.id } : {}), name: editing.name.trim(), body: editing.body });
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
    <h1>Messages types</h1>
  </div>

  <button class="primary wide" onclick={() => edit()}>Nouveau message type</button>

  {#each templates as t (t.id)}
    <div class="card">
      <div class="row">
        <strong class="grow">{t.name}</strong>
        <button class="ghost" onclick={() => duplicate(t)}>Dupliquer</button>
        <button class="ghost" onclick={() => edit(t)}>Modifier</button>
      </div>
      <p class="body">{t.body}</p>
    </div>
  {:else}
    <p class="muted">Aucun message type.</p>
  {/each}

  <p class="muted small">
    Les données entre accolades, comme {'{prénom}'}, sont remplacées par celles de chaque joueur au moment de l'envoi.
  </p>
</div>

{#if editing}
  <Sheet title={editing.id ? 'Modifier le message type' : 'Nouveau message type'} onClose={() => (editing = null)}>
    <div class="stack">
      <div>
        <label for="t-name">Nom</label>
        <input id="t-name" bind:value={editing.name} placeholder="Convocation" />
      </div>
      <div>
        <label for="t-body">Message</label>
        <textarea id="t-body" bind:this={textarea} bind:value={editing.body} rows="6"></textarea>
        <p class="muted small">{smsCount(editing.body).chars} caractères avant remplacement des données</p>
      </div>
      <div class="chips">
        {#each vars as v (v)}<button class="chip" onclick={() => insertVar(v)}>{v}</button>{/each}
      </div>
      <button class="primary" disabled={!editing.name.trim() || !editing.body.trim()} onclick={save}>Enregistrer</button>
      {#if editing.id}
        {#if confirmDelete}
          <div class="grid2">
            <button onclick={() => (confirmDelete = false)}>Annuler</button>
            <button class="danger" onclick={remove}>Supprimer</button>
          </div>
        {:else}
          <button class="danger" onclick={() => (confirmDelete = true)}>Supprimer ce message type</button>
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
  .grow {
    flex: 1;
  }
  .body {
    white-space: pre-wrap;
    margin: 8px 0 0;
  }
  .small {
    font-size: 13px;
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
</style>
