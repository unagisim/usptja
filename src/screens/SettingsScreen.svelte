<script lang="ts">
  import { db, type Theme } from '../lib/db';
  import { normalizePhone } from '../lib/phone';
  import { sendHttpSms } from '../lib/sms';
  import { app, back, updateSettings } from '../lib/state.svelte';

  const themes: [Theme, string][] = [
    ['auto', 'Automatique'],
    ['light', 'Clair'],
    ['dark', 'Sombre'],
    ['sun', 'Plein soleil'],
  ];

  let showKey = $state(false);
  let fromInput = $state(app.settings.httpsmsFrom);
  let fromError = $state('');

  function saveFrom() {
    fromError = '';
    if (!fromInput.trim()) {
      void updateSettings({ httpsmsFrom: '' });
      return;
    }
    const p = normalizePhone(fromInput);
    if (!p) {
      fromError = 'Numéro invalide.';
      return;
    }
    fromInput = p.e164;
    void updateSettings({ httpsmsFrom: p.e164 });
  }

  // SMS de test.
  let testTo = $state('');
  let testResult = $state('');
  let testOk = $state(false);
  let testing = $state(false);
  async function test() {
    const to = normalizePhone(testTo);
    if (!to) {
      testOk = false;
      testResult = 'Numéro de destination invalide.';
      return;
    }
    testing = true;
    const r = await sendHttpSms(
      { apiKey: app.settings.httpsmsKey.trim(), from: app.settings.httpsmsFrom },
      to.e164,
      'Test USPTJA : la liaison avec httpSMS fonctionne.',
    );
    testing = false;
    testOk = r.ok;
    testResult = r.ok ? 'SMS de test transmis à httpSMS. Il doit arriver dans quelques secondes.' : (r.error ?? 'Échec.');
  }

  let confirmWipe = $state(false);
  let wiped = $state(false);
  async function wipe() {
    await db.transaction('rw', db.tournaments, db.players, db.messages, async () => {
      await db.players.clear();
      await db.messages.clear();
      await db.tournaments.clear();
    });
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
    <h2>httpSMS</h2>
    <p class="muted">
      httpSMS envoie les SMS depuis un téléphone Android sur lequel son application est installée. Créez un compte sur
      <a href="https://httpsms.com" target="_blank" rel="noopener noreferrer">httpsms.com</a>, installez l'application sur
      le téléphone qui enverra les SMS, puis copiez ici la clé API de la page « Settings ».
    </p>
    <div>
      <label for="key">Clé API</label>
      <div class="row">
        <input
          id="key"
          type={showKey ? 'text' : 'password'}
          value={app.settings.httpsmsKey}
          autocomplete="off"
          spellcheck="false"
          onchange={(e) => updateSettings({ httpsmsKey: e.currentTarget.value.trim() })}
        />
        <button class="ghost" onclick={() => (showKey = !showKey)}>{showKey ? 'Masquer' : 'Afficher'}</button>
      </div>
    </div>
    <div>
      <label for="from">Numéro du téléphone qui envoie les SMS</label>
      <input id="from" type="tel" bind:value={fromInput} onchange={saveFrom} placeholder="06 12 34 56 78" />
      {#if fromError}<p class="error">{fromError}</p>{/if}
    </div>
    <p class="muted small">La clé reste sur cet appareil. Ne la communiquez à personne : elle permet d'envoyer des SMS à vos frais.</p>

    {#if app.settings.httpsmsKey && app.settings.httpsmsFrom}
      <div>
        <label for="testto">Envoyer un SMS de test à</label>
        <div class="row">
          <input id="testto" type="tel" bind:value={testTo} placeholder="Votre numéro" />
          <button onclick={test} disabled={testing || !testTo.trim()}>{testing ? 'Envoi…' : 'Tester'}</button>
        </div>
        {#if testResult}<p class:error={!testOk} role="status">{testResult}</p>{/if}
      </div>
    {/if}
  </div>

  <div class="card stack">
    <h2>Messages</h2>
    <div>
      <label for="sig">Signature ajoutée en fin de SMS (facultatif)</label>
      <input id="sig" value={app.settings.signature} placeholder="Le juge-arbitre, Jean Dupont" onchange={(e) => updateSettings({ signature: e.currentTarget.value })} />
    </div>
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
    <p class="muted">Les données des joueurs restent sur cet appareil. Seuls le numéro et le texte d'un SMS passent par httpSMS au moment de l'envoi.</p>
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
      <p role="status">Tous les tournois, joueurs et SMS ont été supprimés.</p>
    {:else if confirmWipe}
      <p class="error">Supprimer définitivement tous les tournois, joueurs et l'historique des SMS ? Les messages types et réglages sont conservés.</p>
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
  .small {
    font-size: 13px;
  }
  p {
    margin: 0;
  }
  a {
    color: var(--accent);
  }
</style>
