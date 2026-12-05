<!--
  Home of a server: whether the bot is ready, what it does here, and the next useful thing. Like a
  control room: glass panels around the robot, one bar to ask the agent, its advice on the right.

    ┌ Arena Lab ───────────────────────────────────────────────────────────────────────────────────┐
    ├ (✦ Pídele algo a tu agente…                                                           (→)) ──┤
    ├ readouts (counting up) ─┬ the robot, live labels on its body ─┬ recommendations ↗ ──────────┤
    ├ get ready (only while a step is left) ──────────────────────────────────────────────────────┤
    ├ to start with: starter modules not on yet ──────────────┬ messages per day · most active ───┤
    │                                                         │ coming up                         │
-->
<script lang="ts">
  import { goto } from "$app/navigation";
  import {
    AvatarGroup,
    BarList,
    Button,
    CalendarHeatmap,
    DotMatrix,
    EdgeLight,
    Gauge,
    HubDiagram,
    Icon,
    RollingCounter,
    SegmentCountdown,
    Skeleton,
    StatusLight,
    Steps,
    type IconName,
    type StepStatus,
  } from "tallao";

  import type { Activity, BlueprintSummary, Schedule, SlashCommand, Watchtower } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { fx } from "#lib/ktg/fx.svelte.ts";
  import ModuleCard from "#lib/ktg/ModuleCard.svelte";
  import { iconOf, moduleText, STARTERS } from "#lib/ktg/modules.ts";
  import RobotStage, { type StageSpot } from "#lib/ktg/three/RobotStage.svelte";

  const app = useKtg();
  const t = app.t;
  // Spanish groups only from 10 000 by default (CLDR): "8420" beside "15.900" in one column.
  const num = new Intl.NumberFormat(app.locale, { useGrouping: "always" });

  let activity = $state<Activity | null>(null);
  let commands = $state<SlashCommand[] | null>(null);
  let blueprints = $state<BlueprintSummary[]>([]);
  let schedules = $state<Schedule[]>([]);
  let watch = $state<Watchtower | null>(null);
  /** When the figures were read: the panel says how fresh its telemetry is. */
  let loadedAt = $state<Date | null>(null);

  $effect(() => {
    const g = app.guildId;
    if (!g) return;
    activity = null;
    commands = null;
    app.api.activity(g, 30).then(
      (a) => {
        activity = a;
        loadedAt = new Date();
      },
      () => (activity = null)
    );
    app.api.commands(g).then((c) => (commands = c), () => (commands = []));
    app.api.blueprints().then((b) => (blueprints = b), () => (blueprints = []));
    app.api.schedules(g).then((s) => (schedules = s.slice(0, 4)), () => (schedules = []));
    app.api.watchtower(g).then((w) => (watch = w), () => (watch = null));
  });

  const connected = $derived(!!app.status && app.status.configured.publicKey && app.status.configured.applicationId && app.status.configured.botToken);
  /** The master light: calm when all is well, amber or red only when something needs a look. */
  const systems = $derived.by(() => {
    const s = t.home.systems;
    if (app.status && !connected) return { tone: "down" as const, text: s.alert };
    // Watchtower has the last word when this Kitsuden runs it: the bot offline, or what is failing.
    if (watch && !watch.gateway.live) return { tone: "down" as const, text: t.watch.worker(false) };
    if (watch?.activeProblems) return { tone: watch.status === "critical" ? ("down" as const) : ("warn" as const), text: t.watch.pill(watch.activeProblems) };
    if (app.unsynced) return { tone: "warn" as const, text: s.warn };
    return { tone: "ok" as const, text: s.ok };
  });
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
    // The next step stays "pending": a spinner would say the bot is doing it.
    return { steps, next, done: !next };
  });

  const starters = $derived(STARTERS.map((id) => app.module(id)).filter((m) => m && !m.enabled).slice(0, 4) as NonNullable<ReturnType<typeof app.module>>[]);
  type Metric = "messages" | "voiceMinutes";
  const sum = (k: Metric) => activity?.days.reduce((a, d) => a + d[k], 0) ?? 0;
  const series = (k: Metric) => activity?.days.map((d) => d[k]) ?? [];
  const perDay = (k: Metric) => (activity?.days.length ? Math.round(sum(k) / activity.days.length) : 0);
  /** The last 7 days against the 7 before, in %; null without two full weeks or a quiet first one. */
  const trend = (k: Metric): number | null => {
    const d = series(k);
    if (d.length < 14) return null;
    const last = d.slice(-7).reduce((a, v) => a + v, 0);
    const before = d.slice(-14, -7).reduce((a, v) => a + v, 0);
    return before ? Math.round(((last - before) / before) * 100) : null;
  };
  const dotsLabel = (what: string, k: Metric) => {
    const d = series(k);
    return t.home.dots(what, num.format(Math.max(0, ...d)), num.format(d[d.length - 1] ?? 0));
  };
  const clock = (d: Date) => new Intl.DateTimeFormat(app.locale, { hour: "2-digit", minute: "2-digit" }).format(d);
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
      // Modules and commands are not labelled here: the readouts beside the robot already show them.
      ...(schedules[0]
        ? [{ id: "next", bone: "LeftLeg", label: h.next, value: `${when(schedules[0].runAt)} · ${moduleName(schedules[0].moduleId)}`, tone: "ok" as const, href: app.href("activity"), needs: 26 as const }]
        : []),
    ];
  });
  const calendar = $derived(activity ? activity.days.map((d) => ({ date: d.date, value: d.messages })) : []);

  // ── The ask bar: the question goes to the agent's page, which sends it ──
  let question = $state("");
  function askAgent(e: SubmitEvent) {
    e.preventDefault();
    const q = question.trim();
    // The question rides in history state, not in the URL: a link someone else wrote can only
    // prefill the box (`?q=`), never make the page send a request on its own.
    void goto(app.href("agent"), q ? { state: { ask: q } } : undefined);
  }

  // ── Recommendations: the next useful things, most urgent first, three at most ──
  interface Insight {
    id: string;
    title: string;
    note: string;
    icon: IconName;
    tone: "warn" | "ai" | "ok";
    href: string;
  }
  const insights = $derived.by((): Insight[] => {
    const i = t.home.insights;
    const list: Insight[] = [];
    if (app.status && !connected) list.push({ id: "connect", title: i.connect[0], note: i.connect[1], icon: "link", tone: "warn", href: app.href("settings") });
    if (watch?.activeProblems) list.push({ id: "watch", title: t.watch.pill(watch.activeProblems), note: t.watch.insightNote, icon: "eye", tone: "warn", href: app.href("watchtower") });
    // Unsynced commands are the shell's notice, with its button: one place, not four.
    if (!blueprints.length) list.push({ id: "first", title: i.firstCommand[0], note: i.firstCommand[1], icon: "sparkle", tone: "ai", href: app.href("agent") });
    // Starter modules are not repeated here: "Para empezar" below turns them on in place.
    // The next scheduled task is not one: "Coming up" lists them under the recommendations.
    return list.slice(0, 3);
  });

  // ── Connections: the bot in the middle, the modules that are on, and Discord ──
  const HUB_MODULES = 7;
  const onModules = $derived(app.modules.filter((m) => m.enabled));
  const hubNodes = $derived.by(() => {
    const shown = onModules.slice(0, HUB_MODULES).map((m) => ({ id: m.id, label: moduleText(m, app.locale).name, icon: iconOf(m.id), status: "ok" as const }));
    const rest = onModules.length - shown.length;
    return [
      { id: "discord", label: "Discord", icon: "hash" as IconName, status: !app.status ? ("unknown" as const) : connected ? ("ok" as const) : ("down" as const) },
      ...shown,
      ...(rest > 0 ? [{ id: "more", label: t.home.hubMore(rest), icon: "more" as IconName }] : []),
    ];
  });
  /** Messages on the last day count as traffic: Discord sends the bot a packet when the figures arrive. */
  const busy = $derived(!!activity?.days.length && (activity.days[activity.days.length - 1].messages > 0 || activity.days[activity.days.length - 1].voiceMinutes > 0));
  const packets = $derived(busy && loadedAt ? [{ id: loadedAt.getTime(), node: "discord", direction: "in" as const }] : []);
  function openNode(node: { id: string }) {
    if (node.id === "discord") void goto(app.href("settings"));
    else if (node.id === "more") void goto(app.href("modules"));
    else void goto(app.href(`modules/${node.id}`));
  }

  // ── What runs next, counted down: days only when it is a day or more away ──
  const next = $derived(schedules[0]);
  const nextUnits = $derived<("days" | "hours" | "minutes")[]>(next && new Date(next.runAt).getTime() - Date.now() >= 86_400_000 ? ["days", "hours", "minutes"] : ["hours", "minutes"]);
  function nextDone() {
    const g = app.guildId;
    if (g) app.api.schedules(g).then((s) => (schedules = s.slice(0, 4)), () => {});
  }

  const topFaces = $derived(activity ? activity.topMessages.slice(0, 5).map((r) => ({ name: r.name ?? r.userId })) : []);
</script>

<svelte:head><title>{app.guild?.name ?? t.nav.home} · KTG Bot</title></svelte:head>

<!-- One row above the monitor, on its three tracks: the server's name with the master light under
     it, and the ask bar over the robot and the side column. No lead line: the cards say what the
     page is, and every pixel above them was the monitor's. -->
<header class="top">
  <div class="title">
    <h1>{app.guild ? t.home.title(app.guild.name) : ""}</h1>
    <p class="systems k-telemetry">
      <a class="systems-link" href={app.href("watchtower")} title={t.watch.open}><StatusLight status={systems.tone} size="sm">{systems.text}</StatusLight></a>
      {#if loadedAt}<span>{t.home.dataAt(clock(loadedAt))}</span>{/if}
    </p>
  </div>
  <form class="ask k-live-border k-live-focus" onsubmit={askAgent} role="search" aria-label={t.home.askLabel}>
    <span class="ask-mark" aria-hidden="true"><Icon name="sparkle" size={18} /></span>
    <label class="k-sr" for="ask-agent">{t.home.askLabel}</label>
    <input id="ask-agent" bind:value={question} placeholder={t.home.askPlaceholder} autocomplete="off" enterkeyhint="send" />
    <button type="submit" class="ask-go" aria-label={t.home.askSend}><Icon name="arrow-right" size={18} /></button>
  </form>
</header>

<section class="monitor" aria-label={t.home.monitor}>
  <dl class="readouts">
    <div class="readout k-cut ta-cut gauge">
      <dt>{@render edge()}{t.home.modulesOn}</dt>
      <dd>
        <Gauge value={app.onCount} max={Math.max(app.builtIn.length, 1)} label={t.home.modulesOn} variant="ring" size={112} locale={app.locale} format={(n) => String(Math.round(n))} />
        <span class="k-readout of">/{app.builtIn.length}</span>
      </dd>
    </div>
    <div class="readout k-cut ta-cut">
      <dt>{@render edge()}{t.home.commands}</dt>
      <dd class="k-readout">{#if commands}<RollingCounter value={commands.length} label={t.home.commands} locale={app.locale} size="lg" /><span class="k-unit">{t.home.units.commands}</span>{:else}—{/if}</dd>
    </div>
    <div class="readout k-cut ta-cut">
      <dt>{@render edge()}{t.home.messages30}</dt>
      <dd class="k-readout">{#if activity}<RollingCounter value={sum("messages")} label={t.home.messages30} locale={app.locale} size="lg" />{:else}—{/if}</dd>
      {#if activity}{@render telemetry("messages", t.home.messages30, "rgb(var(--ta-accent))")}{/if}
    </div>
    <div class="readout k-cut ta-cut">
      <dt>{@render edge()}{t.home.voice30}</dt>
      <dd class="k-readout">{#if activity}<RollingCounter value={sum("voiceMinutes")} label={t.home.voice30} locale={app.locale} size="lg" />{:else}—{/if}</dd>
      {#if activity}{@render telemetry("voiceMinutes", t.home.voice30, "rgb(var(--ta-accent-2))")}{/if}
    </div>
  </dl>

  <div class="core k-cut ta-cut">
    <RobotStage variant="monitor" {spots} {beat} label={t.home.robotLabel} />
    {#if perHour}<p class="pace k-readout">{t.home.pace(num.format(perHour))}</p>{/if}
  </div>

  <div class="side">
    <section class="insights k-cut ta-cut" aria-labelledby="insights-title">
      <h2 id="insights-title" class="insights-title"><Icon name="sparkle" size={16} />{t.home.insightsTitle}</h2>
      {#if insights.length}
        <ul>
          {#each insights as it (it.id)}
            <li class="insight {it.tone}">
              <a href={it.href}>{@render insightBody(it)}</a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="insights-done"><Icon name="check" size={16} /> {t.home.insights.allGood}</p>
      {/if}
      <div class="upcoming">
        <h3 class="upcoming-title"><Icon name="clock" size={16} />{t.home.upcoming}</h3>
        {#if next}
          {#key next.id}
            <SegmentCountdown class="countdown" until={next.runAt} units={nextUnits} label={moduleName(next.moduleId)} endedLabel={t.home.nextEnded} locale={app.locale} size="sm" onend={nextDone} />
          {/key}
        {/if}
        {#if schedules.length}
          <ul class="agenda">
            {#each schedules as s (s.id)}
              <li><span class="k-readout when">{when(s.runAt)}</span><span>{moduleName(s.moduleId)}</span></li>
            {/each}
          </ul>
        {:else}
          <p class="upcoming-none">{t.home.nothingUpcoming}</p>
        {/if}
      </div>
    </section>
      <section class="panel k-cut ta-cut" aria-labelledby="pulse-title">
        <h2 id="pulse-title" class="k-section-title">{t.home.pulseTitle}</h2>
        {#if activity}
          <CalendarHeatmap data={calendar} title={t.home.pulseTitle} hideTitle unit={t.home.messagesUnit} locale={app.locale} color="rgb(var(--ta-accent))" />
          <p class="pulse-note">{t.home.pulseNote(num.format(Math.max(...activity.days.map((d) => d.messages), 0)))}</p>
        {:else}
          <Skeleton height="10rem" />
        {/if}
      </section>
  </div>
</section>

{#snippet telemetry(k: Metric, what: string, color: string)}
  {@const tr = trend(k)}
  <dd class="instrument">
    <DotMatrix data={series(k)} label={dotsLabel(what, k)} {color} />
    <span class="k-telemetry">
      <span>{t.home.perDay(num.format(perDay(k)))}</span>
      {#if tr !== null && tr !== 0}<span class:up={tr > 0}>{t.home.trend(tr)}</span>{/if}
    </span>
  </dd>
{/snippet}

{#snippet edge()}
  <!-- The card's edge leans toward the pointer: decoration only, under the label. -->
  <EdgeLight as="span" class="edge" aria-hidden="true" />
{/snippet}

{#snippet insightBody(it: Insight)}
  <span class="insight-icon" aria-hidden="true"><Icon name={it.icon} size={18} /></span>
  <span class="insight-text">
    <strong>{it.title}</strong>
    <span>{it.note}</span>
  </span>
  <span class="insight-go" aria-hidden="true"><Icon name="arrow-right" size={16} /></span>
{/snippet}

{#if !setup.done}
  <section class="setup k-cut ta-cut" aria-labelledby="setup-title">
    <div class="setup-head">
      <h2 id="setup-title" class="k-section-title">{t.home.setupTitle}</h2>
      {#if setup.next}
        <!-- The sync step has no button here: the notice at the top of the panel is the one. -->
        {#if setup.next !== setup.steps[3] && setup.next.href}
          <Button variant="primary" href={setup.next.href}>{setup.next.title}<Icon name="arrow-right" size={16} /></Button>
        {/if}
      {/if}
    </div>
    <Steps steps={setup.steps} orientation="horizontal" label={t.home.setupTitle} labels={t.home.stepLabels} />
  </section>
{/if}

<div class="cols">
  <section class="starters" aria-labelledby="starters-title">
    <h2 id="starters-title" class="k-section-title">{t.home.starters}</h2>
    {#if app.modulesLoading}
      <div class="grid">{#each [0, 1, 2, 3] as i (i)}<Skeleton height="8rem" />{/each}</div>
    {:else if starters.length}
      <div class="grid">
        {#each starters as m (m.id)}<ModuleCard module={m} />{/each}
      </div>
    {:else}
      <p class="done k-cut ta-cut"><Icon name="check" size={18} /> {t.home.setupDone}</p>
    {/if}
  </section>

  <aside>
    {#if onModules.length}
      <section class="panel hub k-cut ta-cut" aria-labelledby="hub-title">
        <h2 id="hub-title" class="k-section-title">{t.home.hubTitle}</h2>
        <HubDiagram nodes={hubNodes} hubLabel={t.home.hubBot} hubIcon="bot" label={t.home.hubTitle} {packets} ambient={fx.ambient && busy} onselect={openNode} size="20rem" />
      </section>
    {/if}
    <section class="panel k-cut ta-cut" aria-labelledby="top-title">
      <div class="panel-head">
        <h2 id="top-title" class="k-section-title">{t.home.topMembers}</h2>
        {#if topFaces.length}<AvatarGroup avatars={topFaces} max={5} size="sm" ariaLabel={t.home.topMembers} />{/if}
      </div>
      {#if activity}
        <BarList segmented data={activity.topMessages.slice(0, 8).map((r) => ({ label: r.name ?? r.userId, value: r.value }))} ariaLabel={t.home.topMembers} ranked locale={app.locale} />
      {:else}
        <Skeleton height="9rem" />
      {/if}
      <a class="more" href={app.href("activity")}>{t.home.allActivity} <Icon name="arrow-right" size={14} /></a>
    </section>
  </aside>
</div>

<style>
  /* The top row on the monitor's three tracks: the name over the readouts, the ask bar over the
     robot and the side column, both resting on the same line. */
  .top {
    display: grid;
    grid-template-columns: minmax(13rem, 1fr) minmax(18rem, 1.1fr) minmax(15rem, 1fr);
    align-items: end;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }
  .title {
    min-width: 0;
  }

  /* The ask bar: one glass pill, a glowing mark, a round send button. */
  .ask {
    grid-column: 2 / 4;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.375rem 0.375rem 0.5rem;
    background: var(--k-matte, var(--k-glass));
    border: 1px solid rgb(var(--k-glass-edge));
    border-radius: 999px;
    box-shadow: var(--k-matte-shadow, var(--k-glass-shine));
    transition:
      border-color 0.15s,
      box-shadow 0.2s;
  }
  .ask:focus-within {
    border-color: rgb(var(--k-cyan) / 0.6);
    box-shadow:
      var(--k-glass-shine),
      0 0 0 3px rgb(var(--k-cyan) / 0.12),
      0 0 24px -6px rgb(var(--k-cyan) / 0.5);
  }
  .ask-mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    color: rgb(var(--ta-accent));
    border-radius: 999px;
    background: rgb(var(--k-cyan) / 0.12);
    box-shadow:
      inset 0 0 0 1px rgb(var(--k-cyan) / 0.45),
      0 0 16px -4px rgb(var(--k-cyan) / 0.7);
  }
  .ask input {
    flex: 1;
    min-width: 0;
    min-height: 2.75rem;
    padding: 0 0.25rem;
    font: inherit;
    font-size: 0.9375rem;
    color: rgb(var(--ta-text));
    background: none;
    border: 0;
    outline: none;
  }
  .ask input::placeholder {
    color: rgb(var(--ta-text-dim));
  }
  .ask-go {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    color: rgb(var(--ta-on-accent));
    background: rgb(var(--ta-accent));
    border: 0;
    border-radius: 999px;
    cursor: pointer;
    transition:
      background-color 0.15s,
      box-shadow 0.2s;
  }
  .ask-go:hover {
    background: rgb(var(--ta-accent-hover));
    box-shadow: 0 0 18px -2px rgb(var(--k-cyan) / 0.7);
  }
  .ask-go:focus-visible {
    outline: 2px solid rgb(var(--ta-text));
    outline-offset: 2px;
  }
  h1 {
    font-size: clamp(1.875rem, 3vw, 2.625rem);
    line-height: 1.05;
    text-shadow: var(--k-text-glow);
  }
  /* The master light and how fresh the figures are, under the name. */
  .top .systems {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.625rem;
    gap: 0.375rem 1rem;
    margin-bottom: 0;
    padding: 0.4375rem 0.875rem;
    font-size: 0.8125rem;
    background: rgb(var(--ta-surface) / 0.7);
    border: 1px solid rgb(var(--k-glass-edge));
    border-radius: 999px;
  }
  .systems-link {
    color: inherit;
    text-decoration: none;
  }
  .systems-link:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .instrument {
    display: grid;
    gap: 0.5rem;
    margin: 0.5rem 0 0;
  }
  .instrument :global(.ta-dot-matrix) {
    max-width: 16rem;
  }
  /* The monitor: readouts, the robot, the month's pulse. */
  .monitor {
    display: grid;
    grid-template-columns: minmax(13rem, 1fr) minmax(18rem, 1.1fr) minmax(15rem, 1fr);
    gap: 1rem;
    margin-bottom: 2rem;
  }
  .readouts {
    display: grid;
    gap: 0.75rem;
    margin: 0;
  }
  /* Recommendations and the month's pulse share the third column; it ends with the robot. */
  .side {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  .side .insights {
    flex: 1;
  }
  .readout {
    display: grid;
    align-content: start;
    gap: 0.375rem;
    padding: 0.875rem 1.125rem 1rem;
    background: linear-gradient(160deg, rgb(var(--ta-elevated) / 0.7), rgb(var(--ta-surface) / 0.85));
  }
  /* The card's title already names the ring: its own caption ("Módulos activos" twice) goes. */
  .readout.gauge :global(.ta-gauge-label) {
    display: none;
  }
  .readout.gauge dd {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }
  /* In a half-width phone card the ring gives way (down to 72px) so the total stays inside. */
  .readout.gauge :global(.ta-gauge) {
    flex: 0 1 auto;
    min-width: 4.5rem;
  }
  .readout.gauge .of {
    flex: none;
  }
  /* The figure in the ring reads at the size of its neighbours' (21, 28.228), not as a caption:
     84 of the ring's 200 units is ~47px at 112px. Moved down to sit centred (the kit's baseline
     is set for its own 34). The total beside it stays smaller and dim: it is the context. */
  .readout.gauge :global(.ta-gauge-value) {
    font-family: var(--k-font-display);
    font-size: 84px;
    font-weight: 600;
    transform: translateY(18px);
  }
  .readout dd .of {
    font-size: 1.5rem;
    color: rgb(var(--ta-text-dim));
  }
  .core {
    position: relative;
    min-height: 24rem;
    overflow: hidden;
    background:
      radial-gradient(60% 40% at 50% 88%, rgb(97 137 232 / 0.22), transparent 70%),
      radial-gradient(50% 45% at 50% 30%, rgb(var(--k-cyan) / 0.08), transparent 70%),
      var(--k-matte, var(--k-glass));
  }
  /* In the light theme the robot's card stays a dark screen set into the page: the scene is lit
     for the night and its podium, motes and orbit are added light, which vanishes on white. The
     card takes the dark tokens itself, so its callouts and the pace line read on it. */
  :global(:root[data-tallao-theme="light"]) .core {
    color-scheme: dark;
    --ta-bg: 7 8 14;
    --ta-surface: 17 19 31;
    --ta-elevated: 26 29 46;
    --ta-border: 70 76 112;
    --ta-muted: 62 66 104;
    --ta-subtle: 140 146 196;
    --ta-text: 244 245 255;
    --ta-text-dim: 208 212 240;
    --ta-accent: 61 193 234;
    --ta-accent-2: 166 112 242;
    --ta-success: 61 219 180;
    --ta-warning: 242 208 75;
    --ta-danger: 240 82 122;
    --k-violet: 144 69 228;
    --k-blue: 97 137 232;
    --k-cyan: 61 193 234;
    --k-glass-edge: 255 255 255 / 0.1;
    color: rgb(var(--ta-text));
    background:
      radial-gradient(60% 40% at 50% 88%, rgb(97 137 232 / 0.28), transparent 70%),
      radial-gradient(50% 45% at 50% 30%, rgb(61 193 234 / 0.1), transparent 70%),
      linear-gradient(180deg, #121426, #090a14);
    box-shadow: 0 18px 40px -22px rgb(16 17 33 / 0.55);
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
  .pulse-note {
    margin: 0.75rem 0 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  /* Recommendations: a column of teal-lit glass, like a co-pilot's notes. */
  .insights {
    --k-edge: var(--k-cyan) / 0.22;
    display: grid;
    align-content: start;
    gap: 0.875rem;
    padding: 1rem;
    background:
      linear-gradient(180deg, rgb(var(--k-cyan) / 0.14), rgb(18 110 105 / 0.08) 45%, transparent),
      var(--k-matte, var(--k-glass));
  }
  .insights-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.25rem 0 0;
    font-size: 1.125rem;
    color: rgb(var(--ta-text));
  }
  .insights-title :global(svg) {
    color: rgb(var(--ta-accent));
  }
  .insights ul {
    display: grid;
    gap: 0.625rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .insight a {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    min-height: 4.25rem;
    padding: 0.75rem 0.875rem;
    font: inherit;
    text-align: left;
    color: inherit;
    text-decoration: none;
    background: rgb(var(--ta-bg) / 0.45);
    border: 1px solid rgb(var(--k-glass-edge));
    border-radius: 1rem;
    cursor: pointer;
    transition:
      border-color 0.15s,
      background-color 0.15s;
  }
  .insight a:hover {
    border-color: rgb(var(--tone) / 0.55);
    background: rgb(var(--ta-bg) / 0.65);
  }
  .insight {
    --tone: var(--ta-success);
  }
  .insight.warn {
    --tone: var(--ta-warning);
  }
  .insight.ai {
    --tone: var(--ta-accent-2);
  }
  .insight-icon {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--tone));
    background: rgb(var(--tone) / 0.12);
    border-radius: 999px;
    box-shadow: inset 0 0 0 1px rgb(var(--tone) / 0.4);
  }
  .insight-text {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }
  .insight-text strong {
    font-size: 0.9rem;
    font-weight: 600;
  }
  .insight-text span {
    font-size: 0.78rem;
    color: rgb(var(--ta-text-dim));
  }
  .insight-go {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    color: rgb(var(--ta-text-dim));
    border: 1px solid rgb(var(--k-glass-edge));
    border-radius: 999px;
    transform: rotate(-45deg);
  }
  .insights-done {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 0.875rem;
    color: rgb(var(--ta-success));
  }
  /* What runs next, under the recommendations: the column ends with the robot instead of in air. */
  .upcoming {
    display: grid;
    gap: 0.75rem;
    margin-top: 0.25rem;
    padding: 0.875rem 0.875rem 0.25rem;
    border-top: 1px solid rgb(var(--k-glass-edge));
  }
  .upcoming-title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 0.9375rem;
    font-weight: 600;
    color: rgb(var(--ta-text));
  }
  .upcoming-title :global(svg) {
    color: rgb(var(--ta-accent));
  }
  .upcoming-none {
    margin: 0;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }

  @media (max-width: 1200px) {
    .top {
      grid-template-columns: minmax(0, 1fr);
    }
    .ask {
      grid-column: 1;
    }
    .monitor {
      grid-template-columns: minmax(13rem, 1fr) minmax(18rem, 1.4fr);
    }
    .side {
      grid-column: 1 / -1;
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(16rem, 1fr);
      align-items: start;
    }
    .insights ul {
      grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr));
    }
  }
  @media (max-width: 700px) {
    .monitor {
      grid-template-columns: 1fr;
    }
    /* On a phone the figures come first; the robot follows, short, so it never fills the screen. */
    .core {
      min-height: 15rem;
    }
    .side {
      grid-template-columns: minmax(0, 1fr);
    }
    /* Half a phone is ~150px inside: a five-digit figure at 3rem ran out of its card. */
    .readout :global(.ta-roll--lg) {
      font-size: 2rem;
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
  /* What each figure is: body-sized and near white, not small print. */
  .readout dt {
    grid-column: 1 / -1;
    font-size: 0.875rem;
    font-weight: 500;
    color: rgb(var(--ta-text) / 0.86);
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
  /* The instrument under a figure: its dot columns and the telemetry line, at reading size. */
  .readout dd.instrument {
    margin: 0.375rem 0 0;
    font-size: 0.75rem;
    line-height: 1.3;
    color: rgb(var(--ta-text-dim));
  }
  .readout .instrument span {
    font-size: 0.75rem;
  }
  .readout .instrument .up {
    color: rgb(var(--ta-success));
  }

  .setup :global(.ta-steps-status) { text-transform: none; letter-spacing: 0; font-size: 0.8125rem; }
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

  /* The same three tracks as the monitor, so the edges line up: starters under the readouts and the
     robot, the pulse under the recommendations. */
  .cols {
    display: grid;
    grid-template-columns: minmax(13rem, 1fr) minmax(18rem, 1.1fr) minmax(15rem, 1fr);
    gap: 1rem;
  }
  /* The cards share the row's height with the side column, so both end on one line (each card's
     footer chip already sits at its bottom). */
  .starters {
    grid-column: 1 / 3;
    display: flex;
    flex-direction: column;
  }
  .starters .grid {
    flex: 1;
    grid-auto-rows: 1fr;
  }
  .hint {
    margin: -0.25rem 0 1rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  /* Two by two: four starters never leave one alone on a row. */
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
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
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  aside .panel {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  aside .more {
    align-self: flex-start;
    margin-top: auto;
    padding-top: 0.5rem;
  }
  .panel {
    padding: 1.125rem 1.25rem;
  }
  /* 24 px tall at least (WCAG 2.5.8): the text alone was 21. */
  .more {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 1.75rem;
    margin-top: 0.5rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-accent));
    text-decoration: none;
  }
  .more:hover {
    text-decoration: underline;
  }
  /* The stat cards' edge light: a layer over the whole card (the cut's ::before holds its marks). */
  .readouts .readout :global(.ta-edge.edge) {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    corner-shape: inherit;
    pointer-events: none;
  }
  .readouts .readout :global(.ta-edge.edge)::before {
    corner-shape: inherit;
  }
  .upcoming :global(.countdown) {
    justify-self: start;
  }
  .hub :global(.ta-hub-diagram) {
    margin-inline: auto;
  }
  .panel-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .panel-head h2 {
    margin-bottom: 0;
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

  @media (max-width: 1200px) {
    .cols {
      grid-template-columns: minmax(0, 1fr) minmax(15rem, 20rem);
      gap: 1.5rem;
    }
    .starters {
      grid-column: 1;
    }
  }
  @media (max-width: 1100px) {
    .cols {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (max-width: 560px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
