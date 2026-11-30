<!--
  Home of a server: whether the bot is ready, what it does here, and the next useful thing.

    ┌ Arena Lab ───────────────────────────────────────────────────────────────────────────────────┐
    ├ readouts (counting up) ─┬ the robot, live labels on its body ─┬ messages per day (calendar) ─┤
    ├ get ready (only while a step is left) ──────────────────────────────────────────────────────┤
    ├ to start with: starter modules not on yet ──────────────┬ most active · coming up ──────────┤
-->
<script lang="ts">
  import { BarList, Button, CalendarHeatmap, Gauge, Icon, RollingCounter, Skeleton, Sparkline, Steps, type StepStatus } from "tallao";

  import type { Activity, BlueprintSummary, Schedule, SlashCommand } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import ModuleCard from "#lib/ktg/ModuleCard.svelte";
  import { moduleText, STARTERS } from "#lib/ktg/modules.ts";
  import RobotStage, { type StageSpot } from "#lib/ktg/three/RobotStage.svelte";

  const app = useKtg();
  const t = app.t;
  const num = new Intl.NumberFormat(app.locale);

  let activity = $state<Activity | null>(null);
  let commands = $state<SlashCommand[] | null>(null);
  let blueprints = $state<BlueprintSummary[]>([]);
  let schedules = $state<Schedule[]>([]);

  $effect(() => {
    const g = app.guildId;
    if (!g) return;
    activity = null;
    commands = null;
    app.api.activity(g, 30).then((a) => (activity = a), () => (activity = null));
    app.api.commands(g).then((c) => (commands = c), () => (commands = []));
    app.api.blueprints().then((b) => (blueprints = b), () => (blueprints = []));
    app.api.schedules(g).then((s) => (schedules = s.slice(0, 4)), () => (schedules = []));
  });

  const connected = $derived(!!app.status && app.status.configured.publicKey && app.status.configured.applicationId && app.status.configured.botToken);
  const setup = $derived.by(() => {
    const s = t.home.steps;
    const st = (done: boolean): StepStatus => (done ? "done" : "pending");
    const steps = [
      { title: s.connect[0], description: s.connect[1], status: st(connected), href: app.href("settings") },
      { title: s.invite[0], description: s.invite[1], status: st(!!app.guild), href: app.status?.inviteUrl ?? "" },
      { title: s.module[0], description: s.module[1], status: st(app.onCount > 0), href: app.href("modules") },
      { title: s.sync[0], description: s.sync[1], status: st(app.onCount > 0 && !app.unsynced), href: "" },
      { title: s.custom[0], description: s.custom[1], status: st(blueprints.length > 0), href: app.href("commands") },
    ];
    const next = steps.find((x) => x.status !== "done");
    if (next) next.status = "running";
    return { steps, next, done: !next };
  });

  const starters = $derived(STARTERS.map((id) => app.module(id)).filter((m) => m && !m.enabled).slice(0, 4) as NonNullable<ReturnType<typeof app.module>>[]);
  const sum = (k: "messages" | "voiceMinutes") => activity?.days.reduce((a, d) => a + d[k], 0) ?? 0;
  const when = (iso: string) => new Intl.DateTimeFormat(app.locale, { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const moduleName = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : id;
  };

  // ── The monitor: what the robot's labels say, and the server's pace ──
  const perHour = $derived(activity && activity.days.length ? Math.round(sum("messages") / (activity.days.length * 24)) : 0);
  /** One flash of the robot's light per message, on average, between a beat a second and one every 6 s. */
  const beat = $derived(perHour ? Math.min(6000, Math.max(1000, 3_600_000 / perHour)) : 0);
  const spots = $derived.by((): StageSpot[] => {
    const h = t.home.spots;
    const agentReady = app.api.mode === "demo" || !!app.status?.configured.builderAgent;
    return [
      { id: "agent", bone: "Head", label: h.agent, value: app.api.mode === "demo" ? t.demo : agentReady ? h.ready : h.notSet, tone: agentReady ? "ai" : "off", href: app.href("agent") },
      { id: "discord", bone: "Spine2", label: h.discord, value: connected ? t.online : t.setupNeeded, tone: connected ? "ok" : "warn", href: app.href("settings"), side: "left" },
      { id: "modules", bone: "LeftHand", label: h.modules, value: `${app.onCount}/${app.builtIn.length}`, tone: app.onCount ? "ok" : "off", href: app.href("modules") },
      { id: "commands", bone: "RightHand", label: h.commands, value: commands ? String(commands.length) : "—", tone: commands?.length ? "ok" : "off", href: app.href("commands"), side: "left" },
      ...(schedules[0]
        ? [{ id: "next", bone: "LeftLeg", label: h.next, value: `${when(schedules[0].runAt)} · ${moduleName(schedules[0].moduleId)}`, tone: "ok" as const, href: app.href("activity") }]
        : []),
    ];
  });
  const calendar = $derived(activity ? activity.days.map((d) => ({ date: d.date, value: d.messages })) : []);

  async function sync() {
    await app.sync().catch(() => {});
  }
</script>

<svelte:head><title>{app.guild?.name ?? t.nav.home} · KTG Bot</title></svelte:head>

<header class="hero k-hatch">
  <div>
    <h1>{app.guild ? t.home.title(app.guild.name) : ""}</h1>
    <p>{t.home.lead}</p>
  </div>
</header>

<section class="monitor" aria-label={t.home.monitor}>
  <dl class="readouts">
    <div class="readout k-cut gauge">
      <dt>{t.home.modulesOn}</dt>
      <dd>
        <Gauge value={app.onCount} max={Math.max(app.builtIn.length, 1)} label={t.home.modulesOn} variant="ring" size={84} locale={app.locale} format={(n) => String(Math.round(n))} />
        <span class="k-readout of">/{app.builtIn.length}</span>
      </dd>
    </div>
    <div class="readout k-cut">
      <dt>{t.home.commands}</dt>
      <dd class="k-readout">{#if commands}<RollingCounter value={commands.length} label={t.home.commands} locale={app.locale} size="lg" />{:else}—{/if}</dd>
    </div>
    <div class="readout k-cut">
      <dt>{t.home.messages30}</dt>
      <dd class="k-readout">{#if activity}<RollingCounter value={sum("messages")} label={t.home.messages30} locale={app.locale} size="lg" />{:else}—{/if}</dd>
      {#if activity}<Sparkline data={activity.days.map((d) => d.messages)} label={t.home.messages30} area height={30} width={180} />{/if}
    </div>
    <div class="readout k-cut">
      <dt>{t.home.voice30}</dt>
      <dd class="k-readout">{#if activity}<RollingCounter value={sum("voiceMinutes")} label={t.home.voice30} locale={app.locale} size="lg" />{:else}—{/if}</dd>
      {#if activity}<Sparkline data={activity.days.map((d) => d.voiceMinutes)} label={t.home.voice30} area height={30} width={180} color="rgb(var(--ta-accent-2))" />{/if}
    </div>
  </dl>

  <div class="core k-cut">
    <RobotStage variant="monitor" {spots} {beat} label={t.home.robotLabel} />
    {#if perHour}<p class="pace k-readout">{t.home.pace(num.format(perHour))}</p>{/if}
  </div>

  <section class="pulse k-cut" aria-labelledby="pulse-title">
    <h2 id="pulse-title" class="k-section-title">{t.home.pulseTitle}</h2>
    {#if activity}
      <CalendarHeatmap data={calendar} title={t.home.pulseTitle} hideTitle unit={t.home.messagesUnit} locale={app.locale} color="rgb(var(--ta-accent))" />
      <p class="pulse-note">{t.home.pulseNote(num.format(Math.max(...activity.days.map((d) => d.messages), 0)))}</p>
    {:else}
      <Skeleton height="10rem" />
    {/if}
  </section>
</section>

{#if !setup.done}
  <section class="setup k-cut" aria-labelledby="setup-title">
    <div class="setup-head">
      <h2 id="setup-title" class="k-section-title">{t.home.setupTitle}</h2>
      {#if setup.next}
        {#if setup.next === setup.steps[3]}
          <Button variant="primary" loading={app.syncing} onclick={sync}>{t.syncNow}</Button>
        {:else if setup.next.href}
          <Button variant="primary" href={setup.next.href}>{setup.next.title}<Icon name="arrow-right" size={16} /></Button>
        {/if}
      {/if}
    </div>
    <Steps steps={setup.steps} orientation="horizontal" label={t.home.setupTitle} />
  </section>
{/if}

<div class="cols">
  <section aria-labelledby="starters-title">
    <h2 id="starters-title" class="k-section-title">{t.home.starters}</h2>
    <p class="hint">{t.home.startersHint}</p>
    {#if app.modulesLoading}
      <div class="grid">{#each [0, 1, 2, 3] as i (i)}<Skeleton height="8rem" />{/each}</div>
    {:else if starters.length}
      <div class="grid">
        {#each starters as m (m.id)}<ModuleCard module={m} />{/each}
      </div>
    {:else}
      <p class="done k-cut"><Icon name="check" size={18} /> {t.home.setupDone}</p>
    {/if}
  </section>

  <aside>
    <section class="panel k-cut" aria-labelledby="top-title">
      <h2 id="top-title" class="k-section-title">{t.home.topMembers}</h2>
      {#if activity}
        <BarList data={activity.topMessages.slice(0, 5).map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ariaLabel={t.home.topMembers} ranked locale={app.locale} />
      {:else}
        <Skeleton height="9rem" />
      {/if}
      <a class="more" href={app.href("activity")}>{t.home.allActivity} <Icon name="arrow-right" size={14} /></a>
    </section>
    <section class="panel k-cut" aria-labelledby="up-title">
      <h2 id="up-title" class="k-section-title">{t.home.upcoming}</h2>
      {#if schedules.length}
        <ul class="agenda">
          {#each schedules as s (s.id)}
            <li><span class="k-readout when">{when(s.runAt)}</span><span>{moduleName(s.moduleId)}</span></li>
          {/each}
        </ul>
      {:else}
        <p class="hint">{t.home.nothingUpcoming}</p>
      {/if}
    </section>
  </aside>
</div>

<style>
  .hero {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.5rem;
    margin-bottom: 1.75rem;
  }
  h1 {
    font-size: clamp(1.875rem, 3vw, 2.625rem);
    line-height: 1.05;
    text-shadow: var(--k-text-glow);
  }
  .hero p {
    margin: 0.5rem 0 0;
    color: rgb(var(--ta-text-dim));
  }
  /* The monitor: readouts, the robot, the month's pulse. */
  .monitor {
    display: grid;
    grid-template-columns: minmax(13rem, 0.9fr) minmax(20rem, 1.5fr) minmax(15rem, 1fr);
    gap: 1rem;
    margin-bottom: 2rem;
  }
  .readouts {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    align-content: start;
  }
  .readout {
    display: grid;
    align-content: start;
    gap: 0.375rem;
    padding: 0.875rem 1.125rem 1rem;
    background: linear-gradient(160deg, rgb(var(--ta-elevated) / 0.7), rgb(var(--ta-surface) / 0.85));
  }
  .readout.gauge dd {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .of {
    font-size: 1rem;
    color: rgb(var(--ta-text-dim));
  }
  .core {
    --k-edge: var(--ta-accent-2);
    position: relative;
    min-height: 30rem;
    background:
      radial-gradient(60% 40% at 50% 85%, rgb(97 137 232 / 0.2), transparent 70%),
      linear-gradient(180deg, rgb(var(--k-violet) / 0.1), rgb(var(--ta-surface) / 0.6) 55%, rgb(18 110 105 / 0.14));
  }
  .core :global(.stage) {
    position: absolute;
    inset: 0;
  }
  .pace {
    position: absolute;
    left: 1rem;
    bottom: 0.75rem;
    margin: 0;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .pulse {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    padding: 1rem 1.125rem;
  }
  .pulse h2 {
    margin: 0;
  }
  .pulse-note {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  @media (max-width: 1200px) {
    .monitor {
      grid-template-columns: minmax(13rem, 1fr) minmax(18rem, 1.4fr);
    }
    .pulse {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 700px) {
    .monitor {
      grid-template-columns: 1fr;
    }
    /* On a phone the robot comes first, the readouts under it. */
    .core {
      order: -1;
      min-height: 24rem;
    }
    .readouts {
      grid-template-columns: 1fr 1fr;
    }
    /* Two columns on a phone: the sparklines shrink with their card. */
    .readout {
      min-width: 0;
    }
    .readout :global(svg) {
      max-width: 100%;
    }
  }
  .readout dt {
    grid-column: 1 / -1;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .readout dd {
    margin: 0.25rem 0 0;
    font-size: 1.75rem;
    line-height: 1;
    color: rgb(var(--ta-accent));
    text-shadow: var(--k-text-glow);
  }
  .readout dd span {
    font-size: 1rem;
    color: rgb(var(--ta-text-dim));
    text-shadow: none;
  }

  .setup {
    display: grid;
    gap: 1rem;
    padding: 1.25rem 1.5rem 1.5rem;
    margin-bottom: 2rem;
    --k-edge: var(--ta-warning);
    background: linear-gradient(120deg, rgb(var(--ta-warning) / 0.06), rgb(var(--ta-surface)) 40%);
  }
  .setup-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .setup-head h2 {
    margin: 0;
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 20rem;
    gap: 2rem;
    align-items: start;
  }
  .hint {
    margin: -0.25rem 0 1rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.875rem;
  }
  .done {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    margin: 0;
    padding: 1rem 1.25rem;
    color: rgb(var(--ta-success));
  }

  aside {
    display: grid;
    gap: 1rem;
  }
  .panel {
    padding: 1.125rem 1.25rem;
  }
  .more {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    margin-top: 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-accent));
    text-decoration: none;
  }
  .more:hover {
    text-decoration: underline;
  }
  .agenda {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
  }
  .agenda li {
    display: flex;
    gap: 0.75rem;
  }
  .when {
    min-width: 6.5rem;
    color: rgb(var(--ta-accent));
  }

  @media (max-width: 1100px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
