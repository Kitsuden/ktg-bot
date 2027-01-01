<!--
  Activity: messages and voice minutes per day, the members who keep the server going, and the
  bot's own schedule (what it will do later), which can be cancelled item by item.
-->
<script lang="ts">
  import { BarList, Button, ConfirmDialog, DotGlobe, DotMatrix, LineChart, RollingCounter, Skeleton, ToggleGroup, WorldClock, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { Activity, Schedule } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { fx } from "#lib/ktg/fx.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;
  const a = t.activity;

  let days = $state("30");
  let data = $state<Activity | null>(null);
  let schedules = $state<Schedule[] | null>(null);

  $effect(() => {
    const g = app.guildId;
    const n = Number(days);
    if (!g) return;
    app.api.activity(g, n).then((x) => (data = x), (e) => toast.error(messageOf(e)));
  });
  $effect(() => {
    const g = app.guildId;
    if (g) app.api.schedules(g).then((x) => (schedules = x), () => (schedules = []));
  });

  const num = new Intl.NumberFormat(app.locale, { useGrouping: "always" });
  // Spanish groups only from 10 000 by default (CLDR); a column of figures groups them all.
  const figure: Intl.NumberFormatOptions = { useGrouping: "always", maximumFractionDigits: 0 };
  type Metric = "messages" | "voiceMinutes";
  const series = (k: Metric) => data?.days.map((d) => d[k]) ?? [];
  const perDay = (k: Metric) => {
    const d = series(k);
    return d.length ? num.format(Math.round(d.reduce((x, v) => x + v, 0) / d.length)) : "0";
  };
  const dotsLabel = (what: string, k: Metric) => {
    const d = series(k);
    return a.dots(what, d.length, num.format(Math.max(0, ...d)), num.format(d[d.length - 1] ?? 0));
  };

  const fmtDay = new Intl.DateTimeFormat(app.locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const rows = $derived(data?.days.map((d) => ({ day: fmtDay.format(new Date(d.date)), messages: d.messages, voice: d.voiceMinutes })) ?? []);
  const columns = $derived(rows.map((r) => r.day));
  /** The day under each instrument's cursor while it is scrubbed; its line then reads that day. */
  let scrubbed = $state<Record<Metric, number | null>>({ messages: null, voiceMinutes: null });

  // ── Where the schedule's clock is: the time zones its tasks name (`spec.timezone`), nothing guessed ──
  /** Where a few zones' cities are, for the globe's hub. A zone missing here gets a clock but no hub. */
  const PLACES: Record<string, [number, number]> = {
    "America/Lima": [-12.05, -77.04],
    "America/Bogota": [4.71, -74.07],
    "America/Mexico_City": [19.43, -99.13],
    "America/Panama": [8.98, -79.52],
    "America/Caracas": [10.49, -66.88],
    "America/Santiago": [-33.45, -70.67],
    "America/Argentina/Buenos_Aires": [-34.6, -58.38],
    "America/Sao_Paulo": [-23.55, -46.63],
    "America/New_York": [40.71, -74.01],
    "America/Chicago": [41.88, -87.63],
    "America/Los_Angeles": [34.05, -118.24],
    "Europe/Madrid": [40.42, -3.7],
    "Europe/London": [51.51, -0.13],
    "Europe/Paris": [48.86, 2.35],
    "Europe/Berlin": [52.52, 13.4],
    "Asia/Tokyo": [35.68, 139.69],
  };
  const city = (zone: string) => zone.split("/").pop()!.replace(/_/g, " ");
  const zones = $derived.by(() => {
    const seen = new Set<string>();
    for (const s of schedules ?? []) {
      const z = (s.spec as { timezone?: unknown } | null)?.timezone;
      if (typeof z === "string" && z) seen.add(z);
    }
    return [...seen].map((timeZone) => ({ timeZone, label: city(timeZone) }));
  });
  const hub = $derived.by(() => {
    const z = zones.find((x) => PLACES[x.timeZone]);
    return z ? { lat: PLACES[z.timeZone][0], lon: PLACES[z.timeZone][1], label: z.label } : undefined;
  });
  const when = (iso: string) => new Intl.DateTimeFormat(app.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const moduleName = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : id;
  };
  const weekday = new Intl.DateTimeFormat(app.locale, { weekday: "long", timeZone: "UTC" });
  const list = new Intl.ListFormat(app.locale, { type: "conjunction" });
  /** What the task does, in words: its prize or message, else its rhythm. Never its internal key. */
  const summary = (s: Schedule) => {
    const p = s.payload as { prize?: string; content?: string };
    if (p.prize ?? p.content) return (p.prize ?? p.content) as string;
    const spec = (s.spec ?? {}) as { everyMinutes?: number; at?: string; days?: number[] };
    if (spec.at) {
      // 0 is Sunday: 7 January 2024 was one.
      const days = spec.days?.length && spec.days.length < 7 ? list.format(spec.days.map((d) => weekday.format(new Date(Date.UTC(2024, 0, 7 + d))))) : "";
      const text = a.atTime(days, spec.at);
      return text.charAt(0).toUpperCase() + text.slice(1);
    }
    if (spec.everyMinutes) {
      if (spec.everyMinutes === 1440) return a.everyDay;
      if (spec.everyMinutes % 60 === 0) return a.everyHours(spec.everyMinutes / 60);
      return a.everyMinutes(spec.everyMinutes);
    }
    return a.automatic;
  };

  // The task waiting for a yes: cancelling removes it for good, repeats included.
  let doomed = $state<Schedule | null>(null);
  const title = (s: Schedule) => `${moduleName(s.moduleId)}: ${summary(s)}`;

  async function cancel(s: Schedule) {
    if (!app.guildId) return;
    try {
      await app.api.cancelSchedule(app.guildId, s.id);
      schedules = schedules?.filter((x) => x.id !== s.id) ?? null;
      toast.success(a.cancelled);
    } catch (e) {
      toast.error(messageOf(e));
    }
  }
</script>

<svelte:head><title>{t.nav.activity} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{a.title}</h1>
  </div>
  <ToggleGroup
    label={a.range}
    value={days}
    onchange={(v: string) => (days = v)}
    options={["7", "30", "90"].map((d) => ({ value: d, label: a.days(Number(d)) }))}
  />
</header>

{#if !data}
  <Skeleton height="20rem" />
{:else if !data.totals.messages && !data.totals.voiceMinutes}
  <p class="note">{a.noActivity}</p>
{:else}
  <dl class="totals">
    <div class="k-cut ta-cut">
      <dt>{a.messages}</dt>
      <dd class="k-readout"><RollingCounter value={data.totals.messages} locale={app.locale} format={figure} size="inherit" rollIn /></dd>
      {@render instrument("messages", a.messages, "rgb(var(--ta-accent))")}
    </div>
    <div class="k-cut ta-cut">
      <dt>{a.voice}</dt>
      <dd class="k-readout hot"><RollingCounter value={data.totals.voiceMinutes} locale={app.locale} format={figure} size="inherit" rollIn /><span class="k-unit">{a.minutes}</span></dd>
      {@render instrument("voiceMinutes", a.voice, "rgb(var(--ta-accent-2))")}
    </div>
    <div class="k-cut ta-cut"><dt>{a.members}</dt><dd class="k-readout"><RollingCounter value={data.totals.members} locale={app.locale} format={figure} size="inherit" rollIn /></dd></div>
  </dl>

  <section class="chart k-cut ta-cut">
    <LineChart
      data={rows}
      x="day"
      series={[
        { key: "messages", label: a.messages },
        { key: "voice", label: a.voice },
      ]}
      title={a.perDay}
      area
      height={260}
      locale={app.locale}
    />
  </section>

  <div class="tops">
    <section class="k-cut ta-cut panel k-reveal">
      <BarList segmented title={a.topMessages} data={data.topMessages.map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ranked limit={8} locale={app.locale} />
    </section>
    <section class="k-cut ta-cut panel k-reveal">
      <BarList segmented title={a.topVoice} data={data.topVoice.map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ranked limit={8} locale={app.locale} color="rgb(var(--ta-accent-2))" />
    </section>
  </div>
{/if}

{#snippet instrument(k: Metric, what: string, color: string)}
  {@const at = scrubbed[k]}
  <dd class="instrument">
    <DotMatrix
      data={series(k)}
      label={dotsLabel(what, k)}
      {color}
      rows={5}
      scrub
      {columns}
      format={(v: number) => num.format(v)}
      onscrub={(i: number | null) => (scrubbed[k] = i)}
    />
    <span class="k-telemetry">{at !== null && columns[at] ? a.dayValue(columns[at], num.format(series(k)[at] ?? 0)) : a.perDayAvg(perDay(k))}</span>
  </dd>
{/snippet}

<section class="schedule k-reveal" aria-labelledby="sched-title">
  <h2 id="sched-title" class="k-section-title">{a.schedule}</h2>
  {#if !schedules}
    <Skeleton height="6rem" />
  {:else if !schedules.length}
    <p class="note">{a.noSchedule}</p>
  {:else}
    {#if zones.length}
      <div class="zones k-cut ta-cut">
        {#if hub}
          <!-- Decoration: the clock beside it says the same in text. It turns only while effects move. -->
          <DotGlobe class="globe" {hub} speed={fx.ambient ? 8 : 0} density={0.8} />
        {/if}
        <WorldClock zones={zones} label={a.zones} locale={app.locale} layout="list" analog />
      </div>
    {/if}
    <ul>
      {#each schedules as s (s.id)}
        <li class="k-cut ta-cut k-cut-sm ta-cut-sm">
          <span class="k-readout when">{when(s.runAt)}</span>
          <span class="what"><strong>{moduleName(s.moduleId)}</strong><span>{summary(s)}</span></span>
          {#if s.recurring}<span class="rec">{a.recurring}</span>{/if}
          <Button size="sm" variant="danger-ghost" ariaLabel={a.cancelFor(title(s), when(s.runAt))} onclick={() => (doomed = s)}>{a.cancel}</Button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<ConfirmDialog
  open={doomed !== null}
  title={doomed ? a.cancelTitle(summary(doomed)) : ""}
  description={doomed ? a.cancelBody(when(doomed.runAt), !!doomed.recurring) : ""}
  confirmLabel={a.cancelConfirm}
  cancelLabel={a.keep}
  variant="danger"
  onConfirm={async () => {
    const s = doomed;
    doomed = null;
    if (s) await cancel(s);
  }}
  onOpenChange={(open: boolean) => {
    if (!open) doomed = null;
  }}
/>

<style>
  .totals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
    margin: 0 0 1rem;
  }
  .totals div {
    padding: 0.875rem 1.125rem;
  }
  .totals dt {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .totals dd {
    margin: 0.25rem 0 0;
    font-size: 1.875rem;
    color: rgb(var(--ta-accent));
    text-shadow: var(--k-text-glow);
  }
  .totals dd.hot {
    color: rgb(var(--ta-accent-2));
  }
  .totals dd.instrument {
    display: grid;
    gap: 0.375rem;
    margin-top: 0.625rem;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
    text-shadow: none;
  }
  .chart {
    padding: 1.25rem 1.25rem 0.75rem;
    margin-bottom: 1rem;
  }
  .tops {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 2.25rem;
  }
  .panel {
    padding: 1.125rem 1.25rem;
  }
  .note {
    margin: 0 0 1rem;
    color: rgb(var(--ta-text-dim));
  }
  /* The schedule's clock: the globe with the zone as its hub, the time there in words beside it. */
  .zones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.5rem;
    margin: 0 0 0.75rem;
    padding: 0.75rem 1.25rem;
  }
  .zones :global(.globe) {
    flex: none;
    width: 9rem;
    max-width: 100%;
  }
  .zones :global(.ta-world-clock) {
    flex: 1;
    min-width: 12rem;
  }
  .schedule ul {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .schedule li {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 1rem;
    padding: 0.625rem 1rem;
  }
  .when {
    color: rgb(var(--ta-accent));
  }
  .what {
    display: grid;
    min-width: 0;
  }
  .what span {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .rec {
    font-size: 0.75rem;
    color: rgb(var(--ta-warning));
  }
  @media (max-width: 800px) {
    .totals,
    .tops {
      grid-template-columns: minmax(0, 1fr);
    }
    .schedule li {
      grid-template-columns: minmax(0, 1fr) auto;
    }
  }
</style>
