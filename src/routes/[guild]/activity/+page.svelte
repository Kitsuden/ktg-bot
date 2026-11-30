<!--
  Activity: messages and voice minutes per day, the members who keep the server going, and the
  bot's own schedule (what it will do later), which can be cancelled item by item.
-->
<script lang="ts">
  import { BarList, Button, LineChart, Skeleton, ToggleGroup, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { Activity, Schedule } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;
  const a = t.activity;
  const num = new Intl.NumberFormat(app.locale);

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

  const fmtDay = new Intl.DateTimeFormat(app.locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const rows = $derived(data?.days.map((d) => ({ day: fmtDay.format(new Date(d.date)), messages: d.messages, voice: d.voiceMinutes })) ?? []);
  const when = (iso: string) => new Intl.DateTimeFormat(app.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const moduleName = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : id;
  };
  const summary = (s: Schedule) => {
    const p = s.payload as { prize?: string; content?: string };
    return p.prize ?? p.content ?? s.key;
  };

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
    <p>{a.lead}</p>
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
    <div class="k-cut"><dt>{a.messages}</dt><dd class="k-readout">{num.format(data.totals.messages)}</dd></div>
    <div class="k-cut"><dt>{a.voice}</dt><dd class="k-readout hot">{num.format(data.totals.voiceMinutes)}</dd></div>
    <div class="k-cut"><dt>{a.members}</dt><dd class="k-readout">{num.format(data.totals.members)}</dd></div>
  </dl>

  <section class="chart k-cut">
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
    <section class="k-cut panel">
      <BarList title={a.topMessages} data={data.topMessages.map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ranked limit={8} locale={app.locale} />
    </section>
    <section class="k-cut panel">
      <BarList title={a.topVoice} data={data.topVoice.map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ranked limit={8} locale={app.locale} color="rgb(var(--ta-accent-2))" />
    </section>
  </div>
{/if}

<section class="schedule" aria-labelledby="sched-title">
  <h2 id="sched-title" class="k-section-title">{a.schedule}</h2>
  <p class="note">{a.scheduleLead}</p>
  {#if !schedules}
    <Skeleton height="6rem" />
  {:else if !schedules.length}
    <p class="note">{a.noSchedule}</p>
  {:else}
    <ul>
      {#each schedules as s (s.id)}
        <li class="k-cut k-cut-sm">
          <span class="k-readout when">{when(s.runAt)}</span>
          <span class="what"><strong>{moduleName(s.moduleId)}</strong><span>{summary(s)}</span></span>
          {#if s.recurring}<span class="rec">{a.recurring}</span>{/if}
          <Button size="sm" variant="danger-ghost" onclick={() => cancel(s)}>{a.cancel}</Button>
        </li>
      {/each}
    </ul>
  {/if}
</section>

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
