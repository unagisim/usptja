<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { getTournament, listTemplates, logMessage, saveTemplate, db, type Player, type Template, type Tournament } from '../lib/db';
  import { formatPhone } from '../lib/phone';
  import { isPhone, sendHttpSms, smsLink } from '../lib/sms';
  import { app, back, httpSmsReady, push } from '../lib/state.svelte';
  import { render, simplify, smsCount, variableNames } from '../lib/template';
  import Sheet from '../components/Sheet.svelte';

  let { tournamentId, playerIds }: { tournamentId: string; playerIds: string[] } = $props();

  let tournament = $state<Tournament | null>(null);
  let players = $state<Player[]>([]);
  let templates = $state<Template[]>([]);

  onMount(async () => {
    tournament = (await getTournament(tournamentId)) ?? null;
    const list = (await db.players.bulkGet(playerIds)).filter((p): p is Player => !!p);
    players = list;
    templates = await listTemplates();
  });

  /** Destinataires : joueurs avec un numéro de portable valide. */
  const recipients = $derived(players.filter((p) => p.phone && p.phone.kind !== 'fixed'));
  const excluded = $derived(players.filter((p) => !p.phone || p.phone.kind === 'fixed'));

  let body = $state('');
  let withSignature = $state(true);
  let simplifyOnSend = $state(false);
  let textarea: HTMLTextAreaElement | undefined = $state();

  const info = $derived({ name: tournament?.name ?? '', startDate: tournament?.startDate, endDate: tournament?.endDate });
  const fullTemplate = $derived(withSignature && app.settings.signature.trim() ? `${body.trimEnd()}\n${app.settings.signature.trim()}` : body);

  /** Message réel de chaque destinataire. */
  const rendered = $derived(
    recipients.map((p) => {
      const r = render(fullTemplate, p, info);
      const text = simplifyOnSend ? simplify(r.text) : r.text;
      return { player: p, ...r, text, count: smsCount(text) };
    }),
  );
  const unknown = $derived([...new Set(rendered.flatMap((r) => r.unknown))]);
  const withEmpty = $derived(rendered.filter((r) => r.empty.length));
  const offending = $derived([...new Set(rendered.flatMap((r) => r.count.offending))]);
  const totalSegments = $derived(rendered.reduce((n, r) => n + r.count.segments, 0));
  const templateOffending = $derived(smsCount(body).offending);

  let previewIdx = $state(0);
  const preview = $derived(rendered[Math.min(previewIdx, rendered.length - 1)]);

  // --- Rédaction ---
  const vars = $derived(variableNames(tournament?.extraColumns ?? []));

  async function insertVar(name: string) {
    const token = `{${name}}`;
    const el = textarea;
    if (!el) {
      body += token;
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    body = body.slice(0, start) + token + body.slice(end);
    await tick();
    el.focus();
    el.setSelectionRange(start + token.length, start + token.length);
  }

  function useTemplate(id: string) {
    const t = templates.find((x) => x.id === id);
    if (t) body = t.body;
  }

  let savingTemplate = $state(false);
  let templateName = $state('');
  async function saveAsTemplate() {
    if (!templateName.trim() || !body.trim()) return;
    await saveTemplate({ name: templateName.trim(), body });
    templates = await listTemplates();
    savingTemplate = false;
    templateName = '';
  }

  // --- Envoi ---
  const canNative = isPhone();
  const ready = $derived(httpSmsReady());
  let confirming = $state(false);
  let sending = $state(false);
  let stopRequested = false;
  let done = $state<{ name: string; ok: boolean; error?: string }[]>([]);
  let finished = $state(false);

  async function sendAll() {
    confirming = false;
    sending = true;
    finished = false;
    stopRequested = false;
    done = [];
    const cfg = { apiKey: app.settings.httpsmsKey.trim(), from: app.settings.httpsmsFrom.trim() };
    for (const r of rendered) {
      if (stopRequested) break;
      const name = `${r.player.firstName} ${r.player.lastName}`;
      const res = await sendHttpSms(cfg, r.player.phone!.e164, r.text);
      await logMessage({
        tournamentId,
        playerId: r.player.id,
        playerName: name,
        to: r.player.phone!.e164,
        body: r.text,
        channel: 'httpsms',
        status: res.ok ? 'queued' : 'error',
        ...(res.error ? { error: res.error } : {}),
        ...(res.id ? { providerId: res.id } : {}),
      });
      done = [...done, { name, ok: res.ok, ...(res.error ? { error: res.error } : {}) }];
      // Clé refusée ou pas de réseau : inutile de continuer.
      if (!res.ok && /Clé API|connexion/.test(res.error ?? '')) break;
    }
    sending = false;
    finished = true;
  }

  // Envoi par l'application SMS du téléphone, un destinataire après l'autre.
  let nativeIdx = $state<number | null>(null);
  async function openNative() {
    if (nativeIdx === null) return;
    const r = rendered[nativeIdx];
    await logMessage({
      tournamentId,
      playerId: r.player.id,
      playerName: `${r.player.firstName} ${r.player.lastName}`,
      to: r.player.phone!.e164,
      body: r.text,
      channel: 'native',
      status: 'opened',
    });
    location.href = smsLink(r.player.phone!.e164, r.text);
    nativeIdx = nativeIdx + 1 < rendered.length ? nativeIdx + 1 : null;
    if (nativeIdx === null) finished = true;
  }

  const failures = $derived(done.filter((d) => !d.ok));
  const minutes = $derived(Math.max(1, Math.ceil(rendered.length / 10)));
</script>

<div class="page">
  <div class="topbar">
    <button class="ghost" onclick={back} disabled={sending}>← Retour</button>
    <h1>SMS</h1>
  </div>

  <div class="card stack">
    <p>
      <strong>{recipients.length} destinataire{recipients.length > 1 ? 's' : ''}</strong>
      {#if recipients.length <= 3}: {recipients.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}{/if}
    </p>
    {#if excluded.length}
      <p class="notice">Sans numéro de portable, non contactés par SMS : {excluded.map((p) => `${p.firstName} ${p.lastName}`).join(', ')}.</p>
    {/if}
  </div>

  {#if finished}
    <div class="card stack" role="status">
      <h2>Envoi terminé</h2>
      {#if done.length}
        <p>{done.length - failures.length} SMS transmis à httpSMS{failures.length ? `, ${failures.length} en échec` : ''}.</p>
        <p class="muted">Ils partent du téléphone passerelle à son rythme (environ {minutes} min pour {rendered.length} SMS au réglage par défaut).</p>
        {#each failures as f (f.name)}<p class="error">{f.name} : {f.error}</p>{/each}
      {:else}
        <p>Tous les messages ont été ouverts dans l'application SMS.</p>
      {/if}
      <button class="primary" onclick={back}>Terminer</button>
    </div>
  {:else if sending}
    <div class="card stack" role="status">
      <h2>Envoi en cours… {done.length} / {rendered.length}</h2>
      <progress max={rendered.length} value={done.length}></progress>
      <button onclick={() => (stopRequested = true)}>Arrêter</button>
    </div>
  {:else if nativeIdx !== null}
    <div class="card stack">
      <h2>Message {nativeIdx + 1} sur {rendered.length}</h2>
      <p><strong>{rendered[nativeIdx].player.firstName} {rendered[nativeIdx].player.lastName}</strong> · {formatPhone(rendered[nativeIdx].player.phone!.e164)}</p>
      <p class="bubble">{rendered[nativeIdx].text}</p>
      <button class="primary" onclick={openNative}>Ouvrir dans l'application SMS</button>
      <p class="muted">Appuyez sur « Envoyer » dans l'application SMS, puis revenez ici pour le suivant.</p>
      <button onclick={() => (nativeIdx = nativeIdx! + 1 < rendered.length ? nativeIdx! + 1 : null)}>Passer ce joueur</button>
      <button onclick={() => (nativeIdx = null)}>Arrêter</button>
    </div>
  {:else}
    <div class="card stack">
      {#if templates.length}
        <div>
          <label for="tpl">Message type</label>
          <select id="tpl" onchange={(e) => useTemplate(e.currentTarget.value)}>
            <option value="">Texte libre</option>
            {#each templates as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
          </select>
        </div>
      {/if}
      <div>
        <label for="body">Message</label>
        <textarea id="body" bind:this={textarea} bind:value={body} rows="6" placeholder="Bonjour {'{prénom}'}, …"></textarea>
      </div>
      <div>
        <span class="lbl">Insérer une donnée du joueur</span>
        <div class="chips">
          {#each vars as v (v)}<button class="chip" onclick={() => insertVar(v)}>{v}</button>{/each}
        </div>
      </div>
      {#if app.settings.signature.trim()}
        <label class="check"><input type="checkbox" bind:checked={withSignature} /> Ajouter la signature « {app.settings.signature.trim()} »</label>
      {/if}
      {#if savingTemplate}
        <div class="row">
          <input bind:value={templateName} placeholder="Nom du message type" aria-label="Nom du message type" />
          <button onclick={saveAsTemplate} disabled={!templateName.trim()}>Enregistrer</button>
        </div>
      {:else}
        <button class="ghost" disabled={!body.trim()} onclick={() => (savingTemplate = true)}>Enregistrer comme message type</button>
      {/if}
    </div>

    {#if body.trim() && preview}
      <div class="card stack">
        <div class="row">
          <h2 class="grow">Aperçu</h2>
          {#if rendered.length > 1}
            <button class="ghost" aria-label="Précédent" disabled={previewIdx === 0} onclick={() => previewIdx--}>‹</button>
            <span class="muted">{previewIdx + 1}/{rendered.length}</span>
            <button class="ghost" aria-label="Suivant" disabled={previewIdx >= rendered.length - 1} onclick={() => previewIdx++}>›</button>
          {/if}
        </div>
        <p class="muted">{preview.player.firstName} {preview.player.lastName} · {formatPhone(preview.player.phone!.e164)}</p>
        <p class="bubble">{preview.text}</p>
        <p class="muted small">
          {preview.count.chars} caractères · {preview.count.segments} SMS{preview.count.unicode ? ' (70 caractères par SMS)' : ''}
          {#if rendered.length > 1} · {totalSegments} SMS au total{/if}
        </p>

        {#if unknown.length}
          <p class="error">Variable inconnue : {unknown.map((u) => `{${u}}`).join(', ')}. Vérifiez l'orthographe.</p>
        {/if}
        {#if withEmpty.length}
          <p class="notice">
            Donnée vide pour {withEmpty.length} joueur{withEmpty.length > 1 ? 's' : ''} :
            {withEmpty.slice(0, 5).map((r) => `${r.player.firstName} ${r.player.lastName} (${r.empty.join(', ')})`).join(', ')}{withEmpty.length > 5 ? '…' : ''}
          </p>
        {/if}
        {#if offending.length || simplifyOnSend}
          <div class="notice stack">
            <span>
              {offending.length
                ? `Ces caractères limitent chaque SMS à 70 caractères : ${offending.join(' ')}`
                : 'Les caractères spéciaux des noms sont simplifiés à l\'envoi.'}
            </span>
            {#if templateOffending.length}
              <button onclick={() => (body = simplify(body))}>Simplifier le message (ê → e, ç → c…)</button>
            {:else}
              <label class="check"><input type="checkbox" bind:checked={simplifyOnSend} /> Les simplifier aussi dans les noms à l'envoi</label>
            {/if}
          </div>
        {/if}
      </div>

      <div class="stack">
        {#if ready}
          <button class="primary send" disabled={!rendered.length || unknown.length > 0} onclick={() => (confirming = true)}>
            Envoyer {rendered.length} SMS avec httpSMS
          </button>
        {:else}
          <div class="notice stack">
            <span>Pour envoyer automatiquement, configurez httpSMS dans les réglages.</span>
            <button onclick={() => push({ name: 'settings' })}>Ouvrir les réglages</button>
          </div>
        {/if}
        {#if canNative}
          <button class:primary={!ready} disabled={!rendered.length || unknown.length > 0} onclick={() => (nativeIdx = 0)}>
            Envoyer avec l'application SMS du téléphone
          </button>
        {/if}
      </div>
    {/if}
  {/if}
</div>

{#if confirming}
  <Sheet title="Confirmer l'envoi" onClose={() => (confirming = false)}>
    <div class="stack">
      <p>
        Envoyer <strong>{rendered.length} SMS</strong> ({totalSegments} SMS facturés au total) depuis le téléphone
        <strong>{formatPhone(app.settings.httpsmsFrom)}</strong> ?
      </p>
      <p class="muted">Un SMS envoyé ne peut pas être annulé. httpSMS les fait partir à son rythme : environ {minutes} min au réglage par défaut.</p>
      <button class="primary" onclick={sendAll}>Envoyer</button>
      <button onclick={() => (confirming = false)}>Annuler</button>
    </div>
  </Sheet>
{/if}

<style>
  .grow {
    flex: 1;
    margin: 0;
  }
  p {
    margin: 0;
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
    min-height: 36px;
    padding: 0 10px;
    border-radius: 999px;
    font-size: 14px;
    background: var(--surface-2);
  }
  .bubble {
    white-space: pre-wrap;
    background: var(--surface-2);
    border-radius: 14px 14px 14px 4px;
    padding: 10px 12px;
  }
  .small {
    font-size: 13px;
  }
  .send {
    width: 100%;
  }
  .stack > button {
    width: 100%;
  }
  progress {
    width: 100%;
    height: 12px;
  }
</style>
