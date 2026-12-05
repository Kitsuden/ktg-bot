<!--
  Settings: the Discord connection (what Kitsuden has, never the values), the server's plan, the
  commands Discord will show, and the whole bot exported or imported as one JSON file.
-->
<script lang="ts">
  import { Badge, Button, CopyButton, FileUpload, Icon, InlineConfirm, Skeleton, StatusLight, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { SlashCommand, Watchtower } from "#lib/dc/types.ts";
  import { EE_FEATURES, useKtg, type EeTier } from "#lib/ktg/app.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;
  const s = t.settings;

  let commands = $state<SlashCommand[] | null>(null);
  let watch = $state<Watchtower | null>(null);
  $effect(() => {
    const g = app.guildId;
    if (g) app.api.watchtower(g).then((w) => (watch = w), () => (watch = null));
  });
  $effect(() => {
    const g = app.guildId;
    void app.unsynced;
    if (g) app.api.commands(g).then((c) => (commands = c), (e) => toast.error(messageOf(e)));
  });

  const configured = $derived(
    app.status
      ? ([
          ["publicKey", app.status.configured.publicKey],
          ["applicationId", app.status.configured.applicationId],
          ["botToken", app.status.configured.botToken],
          ["kitsudenApi", app.status.configured.kitsudenApi],
        ] as const)
      : []
  );
  const until = $derived(app.plan?.until ? new Intl.DateTimeFormat(app.locale, { dateStyle: "long" }).format(new Date(app.plan.until)) : null);
  const nameOf = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : id;
  };

  async function sync() {
    try {
      toast.success(t.synced(await app.sync()));
    } catch (e) {
      toast.error(messageOf(e));
    }
  }

  let exporting = $state(false);
  async function exportBot() {
    exporting = true;
    try {
      const data = await app.api.exportBot();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `ktg-bot-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      exporting = false;
    }
  }

  let pending = $state<unknown>(null);
  let pendingName = $state("");
  async function pick(files: File[]) {
    const f = files[0];
    if (!f) return;
    try {
      pending = JSON.parse(await f.text());
      pendingName = f.name;
    } catch {
      toast.error("JSON");
    }
  }
  async function importBot() {
    const file = pending;
    pending = null;
    pendingName = "";
    try {
      const r = await app.api.importBot(file);
      toast.success(s.importDone(r));
      if (r.skipped.length) toast.info(s.importSkipped(r.skipped));
      await app.reloadModules();
    } catch (e) {
      toast.error(messageOf(e));
    }
  }
</script>

<svelte:head><title>{t.nav.settings} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{s.title}</h1>
  </div>
</header>

<div class="grid">
  <section class="card k-cut ta-cut k-reveal" aria-labelledby="conn-title">
    <h2 id="conn-title" class="k-section-title">{s.connection}</h2>
    <ul class="checks">
      {#each configured as [key, ok] (key)}
        <li class:ok>
          <span class="mark" aria-hidden="true"><Icon name={ok ? "check" : "x"} size={15} /></span>
          <span>{s[key]}</span>
          <span class="state">{ok ? s.configured : s.missing}</span>
        </li>
      {/each}
    </ul>
    {#if configured.some(([, ok]) => !ok)}<p class="note">{s.missingHint}</p>{/if}
    {#if app.status?.interactionsUrl}
      <div class="copy">
        <span class="label">{s.interactionsUrl}</span>
        <CopyButton text={app.status.interactionsUrl} copyLabel={t.copy} copiedLabel={s.copied} />
        <span class="note">{s.interactionsHint}</span>
      </div>
    {/if}
    {#if app.status?.inviteUrl}
      <div class="copy">
        <span class="label">{s.invite}</span>
        <div class="copy-row">
          <CopyButton text={app.status.inviteUrl} label={s.invite} copyLabel={t.copy} copiedLabel={s.copied} />
          <Button size="sm" variant="outline" href={app.status.inviteUrl} target="_blank" rel="noopener">{t.noServers.invite} <Icon name="external" size={14} /></Button>
        </div>
      </div>
    {/if}
  </section>

  <section class="card k-cut ta-cut k-reveal watch" aria-labelledby="watch-title">
    <h2 id="watch-title" class="k-section-title">{t.watch.title}</h2>
    {#if watch}
      <p class="watch-state">
        <StatusLight status={!watch.gateway.live ? "down" : watch.status === "ok" ? "ok" : watch.status === "critical" ? "down" : "warn"} size="sm">
          {!watch.gateway.live ? t.watch.worker(false) : watch.activeProblems ? t.watch.pill(watch.activeProblems) : t.watch.statusTitle.ok}
        </StatusLight>
      </p>
    {/if}
    <Button size="sm" variant="outline" href={app.href("watchtower")}><Icon name="eye" size={15} />{t.watch.open}</Button>
  </section>

  <section class="card k-cut ta-cut k-reveal plan" class:premium={app.plan?.active} aria-labelledby="plan-title">
    <h2 id="plan-title" class="k-section-title">{s.plan}</h2>
    {#if app.plan}
      <p class="plan-name k-readout">{app.plan.active ? (until ? t.premiumUntil(until) : t.premium) : t.free}</p>
      <p class="note">{s.freeBlueprints(app.plan.freeBlueprints)}</p>
      {#if app.plan.premiumModules.length}
        <span class="label">{s.premiumModules}</span>
        <div class="tags">{#each app.plan.premiumModules as id (id)}<Badge variant="accent-2" size="sm">{nameOf(id)}</Badge>{/each}</div>
      {/if}
    {:else}
      <Skeleton height="6rem" />
    {/if}
  </section>

  <section class="card k-cut ta-cut k-reveal wide ee" aria-labelledby="ee-title">
    <div class="head">
      <div>
        <h2 id="ee-title" class="k-section-title">{t.ee.title}</h2>
        {#if app.license?.valid}
          <p class="note"><Badge size="sm" variant="accent-2">{t.ee.licensed(t.ee.tiers[app.license.tier as EeTier] ?? app.license.tier)}</Badge>{#if app.license.isDevelopment} · {t.ee.development}{/if}</p>
        {:else if app.license === null}
          <p class="note">{t.ee.notInstalled}</p>
        {/if}
      </div>
    </div>
    {#if EE_FEATURES.some(([f]) => !app.has(f))}<p class="note plans">{t.ee.plansLead}</p>{/if}
    <ul class="features">
      {#each EE_FEATURES as [feature, tier] (feature)}
        {@const on = app.has(feature)}
        <li class:on>
          <span class="feature-icon" aria-hidden="true"><Icon name={on ? "check" : "shield"} size={15} /></span>
          <span class="feature-text">
            <span class="feature-name">{t.ee.features[feature][0]}</span>
            <span class="feature-desc">{t.ee.features[feature][1]}</span>
          </span>
          {#if on}
            <Badge size="sm" variant="success">{t.ee.included}</Badge>
          {:else}
            <span class="tier tier-{tier}">{t.ee.locked(t.ee.tiers[tier])}</span>
          {/if}
        </li>
      {/each}
    </ul>
  </section>

  <section class="card k-cut ta-cut k-reveal wide" aria-labelledby="cmd-title">
    <div class="head">
      <div>
        <h2 id="cmd-title" class="k-section-title">{s.commands}</h2>
      </div>
      <Button variant={app.unsynced ? "primary" : "outline"} loading={app.syncing} onclick={sync}><Icon name="refresh" size={16} />{t.syncNow}</Button>
    </div>
    {#if !commands}
      <Skeleton height="4rem" />
    {:else}
      <ul class="cmds">
        {#each commands as c (c.name + c.type)}<li><code>{c.type === 1 ? "/" : ""}{c.name}</code></li>{/each}
      </ul>
    {/if}
  </section>

  <section class="card k-cut ta-cut k-reveal wide" aria-labelledby="tr-title">
    <h2 id="tr-title" class="k-section-title">{s.transfer}</h2>
    <div class="transfer">
      <Button variant="outline" loading={exporting} onclick={exportBot}><Icon name="download" size={16} />{s.export}</Button>
      <FileUpload accept=".json,application/json" chooseLabel={s.import} dropLabel={s.dropOne} onfiles={pick} />
    </div>
    <!-- Importing writes over the bot's modules: it asks in place, and a second press does it. -->
    {#if pending !== null}
      <div class="confirm">
        <InlineConfirm question={s.importAsk(pendingName)} confirmLabel={s.import} cancelLabel={t.cancel} onconfirm={importBot}>
          <Icon name="upload" size={16} />{s.import}: {pendingName}
        </InlineConfirm>
      </div>
    {/if}
  </section>
</div>

<style>
  .ee {
    --k-edge: var(--ta-accent-2);
  }
  .features {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
    gap: 0.5rem 1.25rem;
    margin: 0.75rem 0 0;
    padding: 0;
    list-style: none;
  }
  .features li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid rgb(var(--ta-border) / 0.6);
  }
  .feature-icon {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-elevated));
  }
  li.on .feature-icon {
    color: rgb(var(--ta-success));
    background: rgb(var(--ta-success) / 0.12);
  }
  .feature-text {
    display: grid;
    min-width: 0;
  }
  .feature-name {
    font-weight: 600;
    font-size: 0.9375rem;
  }
  li:not(.on) .feature-name {
    color: rgb(var(--ta-text-dim));
  }
  .feature-desc {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  /* The tier a locked feature needs, in its own colour; Platform wears the brand gradient. */
  .tier {
    padding: 0.125rem 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    white-space: nowrap;
    border-radius: 999px;
    border: 1px solid currentColor;
  }
  .tier-plus {
    color: rgb(var(--ta-accent-2));
  }
  .tier-pro {
    color: rgb(var(--ta-accent));
  }
  .tier-security {
    color: rgb(var(--ta-warning));
  }
  .tier-vip {
    color: rgb(var(--ta-accent-2));
  }
  /* Solid violet, not the brand gradient: white on its cyan end read 2.5:1; on violet it is 5:1. */
  .tier-platform {
    color: #fff;
    border-color: transparent;
    background: rgb(var(--k-violet));
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }
  .card {
    padding: 1.25rem 1.5rem 1.5rem;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .checks {
    display: grid;
    gap: 0.5rem;
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
  }
  .checks li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
  }
  .mark {
    display: grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    color: rgb(var(--ta-danger));
    background: rgb(var(--ta-danger) / 0.12);
    border-radius: 50%;
  }
  .ok .mark {
    color: rgb(var(--ta-success));
    background: rgb(var(--ta-success) / 0.12);
  }
  .state {
    font-size: 0.8125rem;
    color: rgb(var(--ta-danger));
  }
  .ok .state {
    color: rgb(var(--ta-success));
  }
  .copy {
    display: grid;
    gap: 0.375rem;
    margin-top: 1rem;
  }
  .copy-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }
  .label {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .note {
    margin: 0 0 0.5rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
  }
  .watch-state {
    margin: 0.25rem 0 0.875rem;
    font-size: 0.875rem;
  }
  .plan.premium {
    --k-edge: var(--ta-accent-2);
  }
  .plan-name {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
  }
  .premium .plan-name {
    color: rgb(var(--ta-accent-2));
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: 0.375rem;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }
  .cmds {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin: 0.5rem 0 0;
    padding: 0;
    list-style: none;
  }
  .cmds code {
    display: inline-block;
    padding: 0.25rem 0.5rem;
    color: rgb(var(--ta-accent));
    background: rgb(var(--ta-accent) / 0.08);
    border: 1px solid rgb(var(--ta-accent) / 0.3);
    border-radius: var(--ta-radius-sm);
  }
  .transfer {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }
  .confirm {
    margin-top: 1rem;
  }
  @media (max-width: 900px) {
    .grid,
    .transfer {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
