<!--
  Members and economy: each currency's ranking in this server, a member's balance adjusted by
  hand (give, take or set, with a reason), and levels brought from another bot.
-->
<script lang="ts">
  import { Avatar, AvatarGroup, Button, Dialog, Field, FileUpload, HoverCard, Icon, Input, NumberInput, Pagination, RadialMenu, RollingCounter, SearchInput, Select, Skeleton, ToggleGroup, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { Economy, Ranked } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  const app = useKtg();
  const t = app.t;
  const m = t.members;
  // Spanish groups only from 10 000 by default (CLDR): "8420" beside "15.900" in one column.
  const num = new Intl.NumberFormat(app.locale, { useGrouping: "always" });
  // Spanish groups only from 10 000 by default (CLDR); a column of figures groups them all.
  const figure: Intl.NumberFormatOptions = { useGrouping: "always", maximumFractionDigits: 0 };

  let economy = $state<Economy | null>(null);
  let currency = $state<string | undefined>(undefined);

  const load = () => app.guildId && app.api.economy(app.guildId, currency).then((e) => (economy = e), (err) => toast.error(messageOf(err)));
  $effect(() => {
    void app.guildId;
    void currency;
    load();
  });

  const label = (c: string) => m.currencies[c] ?? c;
  const nameOf = (r: Ranked) => r.name ?? r.userId;
  // The member's part of what is in circulation, for their card.
  const pct = new Intl.NumberFormat(app.locale, { style: "percent", maximumFractionDigits: 1 });

  // ── Search and pages: the rank stays the member's place in the whole list ──
  const PAGE = 20;
  let query = $state("");
  let page = $state(1);
  const ranked = $derived((economy?.docs ?? []).map((r, i) => ({ ...r, rank: i + 1 })));
  const found = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return q ? ranked.filter((r) => (r.name ?? "").toLowerCase().includes(q) || r.userId.includes(q)) : ranked;
  });
  const shown = $derived(found.slice((page - 1) * PAGE, page * PAGE));
  $effect(() => {
    void query;
    void currency;
    page = 1;
  });

  // ── Adjust one member ──
  let target = $state<Ranked | null>(null);
  let mode = $state<"add" | "take" | "set">("add");
  let amount = $state<number | null>(null);
  let reason = $state("");
  let adjusting = $state(false);

  function openAdjust(r: Ranked, as: typeof mode = "add") {
    target = r;
    mode = as;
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
      <div class="k-cut ta-cut k-cut-sm ta-cut-sm"><dt>{m.inCirculation}</dt><dd class="k-readout"><RollingCounter value={economy.total} locale={app.locale} format={figure} size="inherit" rollIn /></dd></div>
      <div class="k-cut ta-cut k-cut-sm ta-cut-sm"><dt>{m.holders}</dt><dd class="k-readout"><RollingCounter value={economy.docs.length} locale={app.locale} format={figure} size="inherit" rollIn /></dd></div>
      {#if economy.docs.length}
        <div class="k-cut ta-cut k-cut-sm ta-cut-sm top"><dt>{m.top}</dt><dd><AvatarGroup avatars={economy.docs.slice(0, 5).map((r) => ({ name: nameOf(r) }))} total={economy.docs.length} max={5} size="sm" tooltip ariaLabel={m.top} moreLabel={m.more} /></dd></div>
      {/if}
    </dl>
  </div>

  {#if !economy.docs.length}
    <p class="note">{m.empty}</p>
  {:else}
    <div class="find">
      <SearchInput bind:value={query} placeholder={m.search} ariaLabel={m.search} clearLabel={m.clear} />
      <span class="count" aria-live="polite">{m.showing(found.length, economy.docs.length)}</span>
    </div>
    {#if !found.length}
      <p class="note">{m.noMatch(query.trim())}</p>
    {:else}
    <ol class="board k-cut ta-cut">
      {#each shown as r (r.userId)}
        <li class:podium={r.rank <= 3} value={r.rank}>
          <span class="rank k-readout">{r.rank}</span>
          <HoverCard placement="bottom-start" ariaLabel={nameOf(r)}>
            {#snippet trigger(props)}
              <button {...props} type="button" class="who" onclick={() => openAdjust(r)}><Avatar name={nameOf(r)} size="sm" decorative /><span class="who-name">{nameOf(r)}</span></button>
            {/snippet}
            <div class="card">
              <div class="card-head">
                <Avatar name={nameOf(r)} size="md" decorative />
                <div>
                  <p class="card-name">{nameOf(r)}</p>
                  <p class="card-place">{m.place(r.rank, economy.docs.length)}</p>
                </div>
              </div>
              <dl class="card-facts">
                <div><dt>{m.balance}</dt><dd class="k-readout">{num.format(r.value)} <span class="cur">{label(economy.currency)}</span></dd></div>
                {#if economy.total > 0}<div><dt>{m.share}</dt><dd class="k-readout">{pct.format(r.value / economy.total)}</dd></div>{/if}
                <div><dt>{m.discordId}</dt><dd class="k-readout">{r.userId}</dd></div>
              </dl>
            </div>
          </HoverCard>
          <span class="bal k-readout">{num.format(r.value)}{" "}<span class="cur">{label(economy.currency)}</span></span>
          <span class="acts">
            <RadialMenu
              class="quick"
              label={m.quick(nameOf(r))}
              radius={64}
              spread={180}
              startAngle={-180}
              items={[
                { icon: "plus", label: m.give, onselect: () => openAdjust(r, "add") },
                { icon: "minus", label: m.take, onselect: () => openAdjust(r, "take") },
                { icon: "edit", label: m.setTo, onselect: () => openAdjust(r, "set") },
              ]}
            />
            <Button size="sm" variant="outline" onclick={() => openAdjust(r)} ariaLabel={m.adjustTitle(nameOf(r))}>{m.adjust}</Button>
          </span>
        </li>
      {/each}
    </ol>
    {#if found.length > PAGE}
      <Pagination class="pages" {page} total={found.length} pageSize={PAGE} ariaLabel={m.pages} previousLabel={m.prev} nextLabel={m.next} pageLabel={m.pageN} onchange={(n: number) => (page = n)} />
    {/if}
    {/if}
  {/if}
{/if}

<section class="import k-cut ta-cut k-reveal" aria-labelledby="import-title">
  <h2 id="import-title" class="k-section-title">{m.importTitle}</h2>
  <p class="note">{m.importLead}</p>
  <div class="import-row">
    <Field label={m.importSource}>
      <Select
        value={source}
        options={["arcane", "amari", "tatsu", "lurkr", "other"].map((x) => ({ value: x, label: x === "other" ? m.importOther : x[0].toUpperCase() + x.slice(1) }))}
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
  .find { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin-bottom: 0.75rem; }
  .find :global(.ta-search) { flex: 1 1 16rem; max-width: 24rem; }
  .count { font-size: 0.875rem; color: rgb(var(--ta-text-dim)); }
  .who {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
    max-width: 100%;
    padding: 0.125rem 0.25rem 0.125rem 0;
    font: inherit;
    color: inherit;
    text-align: left;
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .who:hover .who-name {
    color: rgb(var(--ta-accent));
  }
  .who-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .acts {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }
  /* The quick menu: an outline as quiet as "Ajustar"; it fills only while open. */
  .acts :global(.quick) {
    width: 2rem;
    height: 2rem;
    color: rgb(var(--ta-accent));
    background: transparent;
    border-color: rgb(var(--ta-border));
  }
  .acts :global(.quick:not(:focus-visible)) {
    box-shadow: none;
  }
  .acts :global(.quick:hover) {
    border-color: rgb(var(--ta-accent) / 0.6);
  }
  .acts :global(.quick.ta-radial-trigger--open) {
    color: rgb(var(--ta-on-accent));
    background: var(--ta-accent-fill, color-mix(in srgb, rgb(var(--ta-accent)) 88%, black));
    border-color: rgb(var(--ta-accent) / 0.6);
  }
  .totals .top dd {
    padding-top: 0.25rem;
  }
  .card {
    display: grid;
    gap: 0.75rem;
    min-width: 14rem;
  }
  .card-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .card-name {
    margin: 0;
    font-weight: 600;
  }
  .card-place {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .card-facts {
    display: grid;
    gap: 0.25rem;
    margin: 0;
  }
  .card-facts div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }
  .card-facts dt {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .card-facts dd {
    margin: 0;
  }
  :global(.pages) { margin-top: 0.75rem; }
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
  /* A narrow screen: the name keeps the row, the balance goes under it. */
  @media (max-width: 560px) {
    .board li {
      grid-template-columns: 1.75rem minmax(0, 1fr) auto;
      row-gap: 0;
    }
    .bal {
      grid-column: 2;
      grid-row: 2;
      text-align: left;
      padding-left: calc(1.75rem + 0.625rem);
      font-size: 0.875rem;
    }
    .acts {
      grid-column: 3;
      grid-row: 1 / span 2;
    }
  }
</style>
