<!--
  Members and economy: each currency's ranking in this server, a member's balance adjusted by
  hand (give, take or set, with a reason), and levels brought from another bot.
-->
<script lang="ts">
  import { Button, Dialog, Field, FileUpload, Icon, Input, NumberInput, Select, Skeleton, ToggleGroup, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { Economy, Ranked } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  const app = useKtg();
  const t = app.t;
  const m = t.members;
  const num = new Intl.NumberFormat(app.locale);

  let economy = $state<Economy | null>(null);
  let currency = $state<string | undefined>(undefined);

  const load = () => app.guildId && app.api.economy(app.guildId, currency).then((e) => (economy = e), (err) => toast.error(messageOf(err)));
  $effect(() => {
    void app.guildId;
    void currency;
    load();
  });

  const label = (c: string) => m.currencies[c] ?? c;

  // ── Adjust one member ──
  let target = $state<Ranked | null>(null);
  let mode = $state<"add" | "take" | "set">("add");
  let amount = $state<number | null>(null);
  let reason = $state("");
  let adjusting = $state(false);

  function openAdjust(r: Ranked) {
    target = r;
    mode = "add";
    amount = null;
    reason = "";
  }

  async function adjust(e: SubmitEvent) {
    e.preventDefault();
    if (!app.guildId || !target || !economy || amount == null) return;
    adjusting = true;
    try {
      const change = mode === "set" ? { set: amount } : { add: mode === "take" ? -amount : amount };
      const balance = await app.api.adjustBalance(app.guildId, target.userId, { currency: economy.currency, ...change, reason: reason || undefined });
      toast.success(m.adjusted(num.format(balance)));
      target = null;
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      adjusting = false;
    }
  }

  // ── Import levels from a CSV: userId,xp per line (a header line is skipped) ──
  let source = $state("arcane");
  let importing = $state(false);
  async function importCsv(files: File[]) {
    const file = files[0];
    if (!file || !app.guildId) return;
    const rows = (await file.text())
      .split(/\r?\n/)
      .map((l) => l.split(/[,;\t]/).map((x) => x.trim().replace(/^"|"$/g, "")))
      .filter(([id, xp]) => /^\d{15,20}$/.test(id ?? "") && /^\d+$/.test(xp ?? ""))
      .map(([userId, xp]) => ({ userId, xp: Number(xp) }));
    if (!rows.length) {
      toast.error(m.importBad);
      return;
    }
    importing = true;
    try {
      const r = await app.api.importLevels(app.guildId, rows, source);
      toast.success(m.imported(r.members));
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      importing = false;
    }
  }
</script>

<svelte:head><title>{t.nav.members} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{m.title}</h1>
    <p>{m.lead}</p>
  </div>
</header>

{#if !economy}
  <Skeleton height="18rem" />
{:else}
  <div class="bar">
    <ToggleGroup
      label={m.currency}
      value={economy.currency}
      onchange={(v: string) => (currency = v)}
      options={economy.currencies.map((c) => ({ value: c.currency, label: label(c.currency), count: c.members }))}
    />
    <dl class="totals">
      <div class="k-cut k-cut-sm"><dt>{m.inCirculation}</dt><dd class="k-readout">{num.format(economy.total)}</dd></div>
      <div class="k-cut k-cut-sm"><dt>{m.holders}</dt><dd class="k-readout">{num.format(economy.docs.length)}</dd></div>
    </dl>
  </div>

  {#if !economy.docs.length}
    <p class="note">{m.empty}</p>
  {:else}
    <ol class="board k-cut">
      {#each economy.docs as r, i (r.userId)}
        <li class:podium={i < 3}>
          <span class="rank k-readout">{i + 1}</span>
          <span class="who">{r.name ?? r.userId}</span>
          <span class="bal k-readout">{num.format(r.value)}<span class="cur"> {label(economy.currency)}</span></span>
          <Button size="sm" variant="ghost" onclick={() => openAdjust(r)} ariaLabel={m.adjustTitle(r.name ?? r.userId)}>{m.adjust}</Button>
        </li>
      {/each}
    </ol>
  {/if}
{/if}

<section class="import k-cut" aria-labelledby="import-title">
  <h2 id="import-title" class="k-section-title">{m.importTitle}</h2>
  <p class="note">{m.importLead}</p>
  <div class="import-row">
    <Field label={m.importSource}>
      <Select
        value={source}
        options={["arcane", "amari", "tatsu", "lurkr", "other"].map((x) => ({ value: x, label: x[0].toUpperCase() + x.slice(1) }))}
        onchange={(e: Event) => (source = (e.currentTarget as HTMLSelectElement).value)}
      />
    </Field>
    <FileUpload accept=".csv,text/csv,text/plain" chooseLabel={m.importFile} disabled={importing} onfiles={importCsv} />
  </div>
</section>

<Dialog open={!!target} title={target ? m.adjustTitle(target.name ?? target.userId) : ""} closeLabel={t.close} size="sm" onClose={() => (target = null)}>
  <form class="adjust" onsubmit={adjust}>
    <ToggleGroup
      label={m.adjust}
      value={mode}
      onchange={(v: string) => (mode = v as typeof mode)}
      options={[
        { value: "add", label: m.give },
        { value: "take", label: m.take },
        { value: "set", label: m.setTo },
      ]}
    />
    <Field label={m.amount} required><NumberInput bind:value={amount} min={0} /></Field>
    <Field label={m.reason}><Input bind:value={reason} maxlength={200} /></Field>
    <div class="actions">
      <Button variant="ghost" onclick={() => (target = null)}>{t.cancel}</Button>
      <Button type="submit" variant="primary" loading={adjusting} disabled={amount == null}><Icon name="check" size={16} />{t.save}</Button>
    </div>
  </form>
</Dialog>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .totals {
    display: flex;
    gap: 0.625rem;
    margin: 0;
  }
  .totals div {
    padding: 0.5rem 0.875rem;
  }
  .totals dt {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .totals dd {
    margin: 0;
    font-size: 1.25rem;
    color: rgb(var(--ta-accent));
  }
  .board {
    margin: 0 0 2rem;
    padding: 0.5rem;
    list-style: none;
  }
  .board li {
    display: grid;
    grid-template-columns: 2.5rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 0.75rem;
    padding: 0.375rem 0.625rem;
    border-radius: var(--ta-radius);
  }
  .board li:nth-child(odd) {
    background: rgb(var(--ta-elevated) / 0.45);
  }
  .rank {
    color: rgb(var(--ta-text-dim));
  }
  .podium .rank {
    color: rgb(var(--ta-accent-2));
    text-shadow: 0 0 10px rgb(var(--ta-accent-2) / 0.6);
  }
  .who {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bal {
    text-align: right;
  }
  .cur {
    font-family: var(--ta-font-sans);
    font-size: 0.75rem;
    font-weight: 400;
    color: rgb(var(--ta-text-dim));
  }
  .import {
    padding: 1.25rem 1.5rem 1.5rem;
  }
  .import-row {
    display: grid;
    grid-template-columns: 12rem minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }
  .note {
    margin: 0 0 1rem;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
    max-width: 70ch;
  }
  .adjust {
    display: grid;
    gap: 1rem;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  @media (max-width: 700px) {
    .import-row {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
