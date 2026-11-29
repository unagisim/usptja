<script lang="ts">
  import type { SentMessage } from '../lib/db';
  import { formatPhone } from '../lib/phone';

  // Historique des envois, du plus récent au plus ancien.
  let { messages, showPlayer = false }: { messages: SentMessage[]; showPlayer?: boolean } = $props();

  const when = (ts: number) =>
    new Date(ts).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const STATUS: Record<SentMessage['status'], [string, string]> = {
    queued: ['Transmis à httpSMS', ''],
    opened: ["Ouvert dans l'application SMS", ''],
    error: ['Échec', 'bad'],
  };
</script>

{#each messages as m (m.id)}
  <div class="card msg">
    <div class="head">
      <strong>{showPlayer ? m.playerName : when(m.at)}</strong>
      <span class="badge {STATUS[m.status][1]}">{STATUS[m.status][0]}</span>
    </div>
    <p class="muted small">{showPlayer ? `${when(m.at)} · ` : ''}{formatPhone(m.to)}</p>
    <p class="body">{m.body}</p>
    {#if m.error}<p class="error small">{m.error}</p>{/if}
  </div>
{:else}
  <p class="muted">Aucun SMS envoyé.</p>
{/each}

<style>
  .msg {
    padding: 12px 14px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: center;
  }
  p {
    margin: 4px 0 0;
  }
  .small {
    font-size: 13px;
  }
  .body {
    white-space: pre-wrap;
  }
</style>
