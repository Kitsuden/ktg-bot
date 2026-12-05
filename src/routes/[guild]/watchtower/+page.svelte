<!--
  Watchtower: whether the bot is online, what is failing in this server and how to fix it.
  Four readouts (health, open problems, failed commands, latency), one tile per area of the bot,
  and the list of open problems in the owner's words, each with its fix. kon-dc names the cause;
  the words, the channel and role names and the links are this page's.
-->
<script lang="ts">
  import { Button, EdgeLight, Gauge, Icon, RollingCounter, Skeleton, StatusLight, toast, type IconName } from "tallao";

  import { ApiError, messageOf } from "#lib/dc/api.ts";
  import type { DiscordRef, WatchArea, WatchProblem, Watchtower } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;
  const w = t.watch;

  let data = $state<Watchtower | null | undefined>(undefined);
  let checking = $state(false);
  let channels = $state<Map<string, string>>(new Map());
  let roles = $state<Map<string, string>>(new Map());
  /** The area whose tile was clicked: the list shows only its problems. */
  let only = $state<WatchArea | null>(null);
  let dismissing = $state<string | null>(null);

  const named = (refs: DiscordRef[] | null) => new Map((refs ?? []).map((r) => [r.id, r.name]));

  $effect(() => {
    const g = app.guildId;
    if (!g) return;
    app.api.watchtower(g).then((x) => (data = x), (e) => {
      data = null;
      toast.error(messageOf(e));
    });
    app.api.channels(g).then((c) => (channels = named(c)), () => {});
    app.api.roles(g).then((r) => (roles = named(r)), () => {});
  });

  async function check() {
    if (!app.guildId || checking) return;
    checking = true;
    try {
      const x = await app.api.watchtowerCheck(app.guildId);
      if (x) data = x;
      toast.success(w.checked);
    } catch (e) {
      // 409: the bot's token or application id is missing; 400: Discord refused to list the
      // channels or roles, and kon-dc opened a "check" problem for it, so the list is reloaded.
      const code = e instanceof ApiError ? e.status : 0;
      toast.error(code === 409 ? w.checkNoBot : code === 400 ? w.checkRefused : messageOf(e));
      if (code === 400) data = (await app.api.watchtower(app.guildId).catch(() => null)) ?? data;
    } finally {
      checking = false;
    }
  }

  async function dismiss(p: WatchProblem) {
    if (!app.guildId) return;
    dismissing = p.id;
    try {
      await app.api.resolveProblem(app.guildId, p.id);
      data = (await app.api.watchtower(app.guildId)) ?? data;
      toast.success(w.dismissed);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      dismissing = null;
    }
  }

  // ── Areas ──
  const ICONS: Record<WatchArea, IconName> = {
    connection: "bolt",
    commands: "slash",
    permissions: "shield",
    feeds: "globe",
    schedule: "calendar",
    ai: "sparkle",
    sync: "refresh",
  };
  const AREAS = Object.keys(ICONS) as WatchArea[];
  const categories = $derived(AREAS.map((id) => data?.categories.find((c) => c.id === id) ?? { id, status: "unknown" as const, problems: 0, note: null }));

  // ── Readouts ──
  const num = new Intl.NumberFormat(app.locale, { useGrouping: "always", maximumFractionDigits: 0 });
  const pct1 = new Intl.NumberFormat(app.locale, { maximumFractionDigits: 1 });
  /** 98.77 reads "98.7 %", never a rounded-up "99 %" that hides the failures. */
  const pct = (n: number) => `${pct1.format(Math.floor(n * 10) / 10)}%`;
  const healthTone = $derived.by(() => {
    const p = data?.health.percent;
    if (p == null) return "default" as const;
    return p >= 99 ? ("success" as const) : p >= 95 ? ("warning" as const) : ("error" as const);
  });

  // ── Problems, in words ──
  const rel = new Intl.RelativeTimeFormat(app.locale, { numeric: "auto" });
  const ago = (iso: string) => {
    const s = (new Date(iso).getTime() - Date.now()) / 1000;
    const a = Math.abs(s);
    if (a < 60) return rel.format(Math.round(s), "second");
    if (a < 3600) return rel.format(Math.round(s / 60), "minute");
    if (a < 86400) return rel.format(Math.round(s / 3600), "hour");
    return rel.format(Math.round(s / 86400), "day");
  };
  const and = new Intl.ListFormat(app.locale, { type: "conjunction" });
  const moduleName = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : null;
  };
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  /** A feed's source as its owner writes it ("youtube" is YouTube). */
  const BRANDS: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", x: "X", twitter: "X", instagram: "Instagram", reddit: "Reddit", bluesky: "Bluesky", rss: "RSS", steam: "Steam", twitch: "Twitch", kick: "Kick" };
  const brand = (k: string) => BRANDS[k.toLowerCase()] ?? k;
  /** The module an area's problems are fixed in when the problem names none. */
  const AREA_MODULE: Partial<Record<WatchArea, string>> = { feeds: "feeds" };

  /**
   * `source` split on its first ":" only (the rest may hold more): channel:<id>, role:<id>,
   * command:/name[ sub], feed:<id>, component|modal|schedule:<module>:<…>, module:<id>[:<event>],
   * panel:<module>:<panel>:<channel>, guild:manage-roles, membership:<tier>, bare "check" and
   * "commands". An unknown kind reads by its area.
   */
  function parse(source: string) {
    const i = source.indexOf(":");
    const kind = i < 0 ? source : source.slice(0, i);
    const rest = i < 0 ? "" : source.slice(i + 1);
    const parts = rest.split(":");
    const moduleId = ["component", "modal", "schedule", "module", "panel"].includes(kind) ? parts[0] || null : null;
    const channelId = kind === "channel" ? rest : kind === "panel" ? parts[2] || null : null;
    return { kind, rest, moduleId, channelId, roleId: kind === "role" ? rest : null };
  }
  const channelOf = (p: WatchProblem) => str(p.detail.channelId) ?? parse(p.source).channelId;
  const moduleOf = (p: WatchProblem) => str(p.detail.moduleId) ?? parse(p.source).moduleId;

  const channelText = (p: WatchProblem) => {
    const id = channelOf(p);
    const name = str(p.detail.channelName) ?? (id ? channels.get(id) : null);
    return name ? w.what.channel(name) : w.what.aChannel;
  };

  /** What failed, in words: a channel or role by its name, a command, a feed, a module. */
  function what(p: WatchProblem): string {
    const { kind, rest } = parse(p.source);
    const d = p.detail;
    const channelId = channelOf(p);
    const channel = () => channelText(p);
    const mod = () => {
      const id = moduleOf(p);
      return id ? w.what.module(moduleName(id) ?? id) : w.what.server;
    };
    switch (kind) {
      case "channel":
        return channel();
      case "role": {
        const roleId = str(d.roleId) ?? rest;
        const name = roleId ? roles.get(roleId) : null;
        return name ? w.what.role(name) : w.what.aRole;
      }
      case "command":
        return w.what.command(rest);
      case "feed":
        return w.what.feed(brand(str(d.kind) ?? ""));
      case "panel":
        return w.what.panel(channel());
      case "component":
      case "modal":
      case "schedule":
      case "module":
        return mod();
      case "membership": {
        const role = str(d.roleId) ? roles.get(d.roleId as string) : null;
        return role ? w.what.membershipRole(role) : w.what.membership;
      }
      case "commands":
        return w.what.commands;
      case "guild":
      case "check":
        return w.what.server;
      default:
        if (str(d.roleId)) return roles.get(d.roleId as string) ? w.what.role(roles.get(d.roleId as string)!) : w.what.aRole;
        if (channelId) return channel();
        return p.area === "sync" || p.area === "commands" ? w.what.commands : w.what.server;
    }
  }
  /** An area's name; "modules" (a paid membership's role) has no tile but reads as the modules. */
  const areaName = (a: string) => w.areas[a as WatchArea] ?? (a === "modules" ? t.nav.modules : a);
  const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const status = (p: WatchProblem) => (typeof p.detail.status === "number" ? String(p.detail.status) : "");
  const headline = (p: WatchProblem) => {
    const f = w.cause[p.cause];
    return f ? sentence(f(what(p), status(p))) : p.message;
  };
  const perm = (name: string) => w.perms[name] ?? name;
  const missing = (p: WatchProblem) => (Array.isArray(p.detail.missing) ? and.format((p.detail.missing as string[]).map((m) => `«${perm(m)}»`)) : "");
  const fixOf = (p: WatchProblem) => {
    const f = w.fix[p.cause];
    // A panel is fixed in its channel: "give the bot View Channel in #roles", not "in a panel".
    const where = parse(p.source).kind === "panel" && channelOf(p) ? channelText(p) : what(p);
    return f ? f(where, missing(p)) : p.hint;
  };
  const usedBy = (p: WatchProblem) => {
    const ids = Array.isArray(p.detail.usedBy) ? (p.detail.usedBy as string[]) : [];
    return ids.length ? w.usedBy(and.format(ids.map((id) => moduleName(id) ?? id))) : null;
  };
  /** Where the owner fixes it: Discord for a channel, else the module, the commands or the settings. */
  function action(p: WatchProblem): { href: string; label: string; external?: boolean } | null {
    const ch = channelOf(p);
    if (ch && app.guildId && (p.area === "permissions" || p.cause === "missing-access")) {
      return { href: `https://discord.com/channels/${app.guildId}/${ch}`, label: w.openDiscord, external: true };
    }
    // A server-wide permission ("guild:manage-roles", "check"): the fix is in the server's settings.
    if (app.guildId && p.area === "permissions") return { href: `https://discord.com/channels/${app.guildId}`, label: w.openServer, external: true };
    if (["bad-token", "kon-call-failed", "gateway-down", "gateway-blocked"].includes(p.cause)) return { href: app.href("settings"), label: w.openSettings };
    const mod = moduleOf(p);
    if (mod && app.module(mod)) return { href: app.href(`modules/${mod}`), label: w.openModule };
    if (p.area === "commands" || p.area === "sync") return { href: app.href("commands"), label: w.openCommands };
    const user = Array.isArray(p.detail.usedBy) ? (p.detail.usedBy as string[]).find((id) => app.module(id)) : undefined;
    if (user) return { href: app.href(`modules/${user}`), label: w.openModule };
    const home = AREA_MODULE[p.area as WatchArea];
    if (home && app.module(home)) return { href: app.href(`modules/${home}`), label: w.openModule };
    return null;
  }

  const problems = $derived((data?.problems ?? []).filter((p) => !only || p.area === only));
</script>

<svelte:head><title>{t.nav.watch} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head head">
  <div class="title">
    <!-- The radar: it sweeps in the verdict's colour; a blip while anything is open. Ambient, so
         it stands still at the calm and reduced motion levels. -->
    <span class="radar ta-ambient" data-status={data?.status ?? "unknown"} aria-hidden="true">
      {#if data?.activeProblems}<span class="blip"></span>{/if}
    </span>
  <div>
    <p class="crumb k-readout">{app.guild?.name ?? ""} · {w.title}</p>
    <h1>{data ? w.statusTitle[data.status] : w.title}</h1>
    <p class="line k-telemetry">
      {#if data}
        <StatusLight status={data.gateway.live ? "ok" : "down"} size="sm">{w.worker(data.gateway.live)}</StatusLight>
        {#if data.gateway.shard !== null && data.gateway.shardCount > 1}<span>{w.connection(data.gateway.shard, data.gateway.shardCount)}</span>{/if}
        {#if data.permissionsCheckedAt}<span>{w.checkedAt(ago(data.permissionsCheckedAt))}</span>{/if}
      {:else}
        <span>{w.lead}</span>
      {/if}
    </p>
  </div>
  </div>
  <Button onclick={check} loading={checking} disabled={!data}>
    <Icon name="refresh" size={16} />{checking ? w.checking : w.check}
  </Button>
</header>

{#if data === undefined}
  <div class="readouts"><Skeleton height="9rem" /><Skeleton height="9rem" /><Skeleton height="9rem" /><Skeleton height="9rem" /></div>
  <Skeleton height="14rem" />
{:else if data === null}
  <p class="none k-cut ta-cut"><Icon name="info" size={18} /> {w.notReady}</p>
{:else}
  <dl class="readouts">
    <div class="readout k-cut ta-cut gauge" data-tone={healthTone}>
      <EdgeLight as="span" class="edge" aria-hidden="true" />
      <dt>{w.health}</dt>
      <dd>
        {#if data.health.percent === null}
          <span class="k-readout big dim">{w.unavailable}</span>
        {:else}
          <Gauge value={data.health.percent} max={100} label={w.health} variant="ring" size={104} tone={healthTone} locale={app.locale} format={pct} />
        {/if}
      </dd>
      <dd class="note">{data.health.ok + data.health.failed ? w.healthNote(num.format(data.health.failed), num.format(data.health.ok + data.health.failed)) : w.noTraffic}</dd>
    </div>
    <div class="readout k-cut ta-cut" data-tone={data.activeProblems ? (data.status === "critical" ? "error" : "warning") : "success"}>
      <EdgeLight as="span" class="edge" aria-hidden="true" />
      <dt>{w.problems}</dt>
      <dd class="k-readout big"><RollingCounter value={data.activeProblems} label={w.problems} locale={app.locale} size="lg" /></dd>
      <dd class="note"><a href="#problems">{w.problemsNote}</a></dd>
    </div>
    <div class="readout k-cut ta-cut" data-tone={data.failedCommands24h ? "warning" : "success"}>
      <EdgeLight as="span" class="edge" aria-hidden="true" />
      <dt>{w.failedCommands}</dt>
      <dd class="k-readout big"><RollingCounter value={data.failedCommands24h} label={w.failedCommands} locale={app.locale} size="lg" /></dd>
      <dd class="note"><a href={app.href("activity")}>{w.failedNote}</a></dd>
    </div>
    <div class="readout k-cut ta-cut" data-tone={data.latencyMs === null ? "off" : data.latencyMs > 400 ? "warning" : "accent"}>
      <EdgeLight as="span" class="edge" aria-hidden="true" />
      <dt>{w.latency}</dt>
      <dd class="k-readout big">
        {#if data.latencyMs === null}<span class="dim">{w.offline}</span>{:else}{num.format(data.latencyMs)}<span class="unit">ms</span>{/if}
      </dd>
      <dd class="note">{w.latencyNote}</dd>
    </div>
  </dl>

  <ul class="tiles" aria-label={w.title}>
    {#each categories as c (c.id)}
      {@const name = w.areas[c.id]}
      <li>
        <button
          type="button"
          class="tile k-cut ta-cut"
          data-status={c.status}
          aria-pressed={only === c.id}
          onclick={() => (only = only === c.id ? null : c.id)}
          title={c.note ?? undefined}
        >
          <span class="tile-icon" aria-hidden="true"><Icon name={ICONS[c.id]} size={22} /></span>
          <span class="tile-name">{name}</span>
          <span class="tile-value k-readout">{c.problems ? num.format(c.problems) : w.status[c.status]}</span>
        </button>
      </li>
    {/each}
  </ul>

  <section id="problems" class="list" aria-labelledby="problems-title">
    <div class="list-head">
      <h2 id="problems-title" class="k-section-title">{w.listTitle}</h2>
      {#if only}
        <button type="button" class="filter" onclick={() => (only = null)}>
          {w.showing(w.areas[only])} <Icon name="x" size={14} /><span class="k-sr">{w.showAll}</span>
        </button>
      {/if}
    </div>
    {#if !problems.length}
      <p class="clear k-cut ta-cut"><Icon name="check" size={18} /> {only ? w.noneHere : w.allClear}</p>
    {:else}
      <ul class="problems">
        {#each problems as p (p.id)}
          {@const act = action(p)}
          {@const users = usedBy(p)}
          {@const fix = fixOf(p)}
          <li class="problem k-cut ta-cut" data-severity={p.severity}>
            <div class="problem-main">
              <span class="problem-icon" aria-hidden="true"><Icon name={ICONS[p.area as WatchArea] ?? "alert"} size={18} /></span>
              <div>
                <p class="problem-meta k-telemetry">
                  <span class="sev">{p.severity === "critical" ? w.critical : w.warning}</span>
                  <span>{areaName(p.area)}</span>
                  <span>{w.times(p.count)}</span>
                  <span>{w.since(ago(p.firstAt))}</span>
                  {#if p.count > 1}<span>{w.lastSeen(ago(p.lastAt))}</span>{/if}
                </p>
                <h3>{headline(p)}</h3>
                {#if users}<p class="used">{users}</p>{/if}
                {#if fix}<p class="fix"><strong>{w.howToFix}:</strong> {fix}</p>{/if}
              </div>
            </div>
            <div class="problem-actions">
              {#if act}
                <Button size="sm" variant="outline" href={act.href} target={act.external ? "_blank" : undefined} rel={act.external ? "noopener" : undefined}>
                  {act.label}{#if act.external} <Icon name="external" size={14} />{/if}
                </Button>
              {/if}
              <Button size="sm" variant="ghost" loading={dismissing === p.id} onclick={() => dismiss(p)}>{w.dismiss}</Button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  .head .title {
    display: flex;
    align-items: center;
    gap: 1.125rem;
    min-width: 0;
  }
  .radar {
    --tone: var(--ta-success);
    position: relative;
    flex: none;
    width: 4.5rem;
    height: 4.5rem;
    overflow: hidden;
    border: 1px solid rgb(var(--tone) / 0.55);
    border-radius: 50%;
    background:
      radial-gradient(circle, rgb(var(--tone)) 0 2.5px, transparent 3px),
      radial-gradient(circle, transparent 0 32%, rgb(var(--tone) / 0.22) 32.5% 34%, transparent 34.5% 64%, rgb(var(--tone) / 0.22) 64.5% 66%, transparent 66.5%),
      linear-gradient(rgb(var(--tone) / 0.16) 0 0) center / 1px 100% no-repeat,
      linear-gradient(rgb(var(--tone) / 0.16) 0 0) center / 100% 1px no-repeat,
      rgb(var(--ta-surface) / 0.85);
    box-shadow: 0 0 24px rgb(var(--tone) / 0.35), inset 0 0 16px rgb(var(--tone) / 0.18);
  }
  .radar[data-status="warning"] { --tone: var(--ta-warning); }
  .radar[data-status="critical"] { --tone: var(--ta-danger); }
  .radar[data-status="off"],
  .radar[data-status="unknown"] { --tone: var(--ta-text-dim); }
  /* The sweep: a bright leading edge with a fading trail behind it. */
  .radar::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: conic-gradient(transparent 0 68%, rgb(var(--tone) / 0.06) 75%, rgb(var(--tone) / 0.55) 99.6%, rgb(var(--tone)) 100%);
    animation: radar-sweep 3.6s linear infinite;
  }
  .radar .blip {
    position: absolute;
    top: 26%;
    left: 60%;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: rgb(var(--tone));
    box-shadow: 0 0 10px rgb(var(--tone));
  }
  @keyframes radar-sweep {
    to { transform: rotate(1turn); }
  }

  .head .crumb {
    margin: 0 0 0.375rem;
    font-size: 0.8125rem;
    letter-spacing: 0.08em;
    color: rgb(var(--ta-accent));
    text-shadow: var(--k-text-glow);
  }
  .head .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 1rem;
    margin-top: 0.625rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  /* Each readout glows in its own verdict: green when fine, amber or red when not. */
  .readouts {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
    margin: 0 0 1rem;
  }
  .readout {
    --tone: var(--ta-accent);
    position: relative;
    display: grid;
    align-content: start;
    gap: 0.375rem;
    min-width: 0;
    padding: 0.875rem 1.125rem 1rem;
    background: linear-gradient(160deg, rgb(var(--ta-elevated) / 0.7), rgb(var(--ta-surface) / 0.85));
  }
  /* Every card answers the pointer in its own colour: a glow and a small lift. */
  .readout,
  .tile {
    transition:
      transform var(--ta-duration-fast, 160ms) var(--ta-ease-out, ease-out),
      box-shadow var(--ta-duration-fast, 160ms) var(--ta-ease-out, ease-out),
      border-color var(--ta-duration-fast, 160ms) var(--ta-ease-out, ease-out),
      background var(--ta-duration-fast, 160ms) var(--ta-ease-out, ease-out);
  }
  .readout:hover,
  .tile:hover {
    --k-edge: var(--tone);
    border-color: rgb(var(--tone) / 0.6);
    box-shadow: 0 12px 30px -14px rgb(var(--tone) / 0.6), 0 0 22px -6px rgb(var(--tone) / 0.4);
    transform: translateY(-2px);
  }
  .readout:hover {
    background: linear-gradient(160deg, rgb(var(--tone) / 0.1), rgb(var(--ta-surface) / 0.85));
  }
  @media (prefers-reduced-motion: reduce) {
    :global(:root:not([data-tallao-motion="full"])) .readout:hover,
    :global(:root:not([data-tallao-motion="full"])) .tile:hover {
      transform: none;
    }
  }
  :global(:root[data-tallao-motion="reduce"]) .readout:hover,
  :global(:root[data-tallao-motion="reduce"]) .tile:hover {
    transform: none;
  }
  .readout[data-tone="success"] { --tone: var(--ta-success); }
  .readout[data-tone="warning"] { --tone: var(--ta-warning); }
  .readout[data-tone="error"] { --tone: var(--ta-danger); }
  .readout[data-tone="off"] { --tone: var(--ta-text-dim); }
  .readout :global(.ta-edge.edge) {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    corner-shape: inherit;
    pointer-events: none;
  }
  .readout dt {
    font-size: 0.875rem;
    font-weight: 500;
    color: rgb(var(--ta-text) / 0.86);
  }
  .readout dd {
    margin: 0;
    min-width: 0;
  }
  .readout .big {
    margin-top: 0.25rem;
    font-size: 3rem;
    line-height: 1;
    color: rgb(var(--tone));
    /* A filter, not a text-shadow: the counter's digit columns clip a shadow into boxes. */
    filter: drop-shadow(0 0 14px rgb(var(--tone) / 0.45));
  }
  .readout .big :global(.ta-roll) {
    color: inherit;
  }
  .readout .big .unit {
    margin-left: 0.25rem;
    font-size: 1.125rem;
    color: rgb(var(--ta-text-dim));
    text-shadow: none;
  }
  .readout .dim {
    font-size: 1.5rem;
    color: rgb(var(--ta-text-dim));
    text-shadow: none;
  }
  .readout .note {
    font-size: 0.8125rem;
    line-height: 1.35;
    color: rgb(var(--ta-text-dim));
  }
  .readout .note a {
    color: inherit;
    text-decoration: underline;
    text-decoration-color: rgb(var(--ta-text-dim) / 0.5);
    text-underline-offset: 3px;
  }
  .readout .note a:hover {
    color: rgb(var(--ta-text));
  }
  .readout.gauge :global(.ta-gauge-label) {
    display: none;
  }
  .readout.gauge :global(.ta-gauge) {
    min-width: 4.5rem;
  }
  .readout.gauge :global(.ta-gauge-value) {
    font-family: var(--k-font-display);
    font-size: 50px;
    font-weight: 600;
    transform: translateY(11px);
  }

  /* One tile per area of the bot: its icon, its name and its verdict or count, in its colour. */
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: 0.75rem;
    margin: 0 0 2rem;
    padding: 0;
    list-style: none;
  }
  .tile {
    --tone: var(--ta-success);
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    width: 100%;
    padding: 1.125rem 0.75rem 1rem;
    font: inherit;
    color: rgb(var(--ta-text));
    text-align: center;
    background: linear-gradient(160deg, rgb(var(--ta-elevated) / 0.7), rgb(var(--ta-surface) / 0.85));
    cursor: pointer;
  }
  .tile[data-status="warning"] { --tone: var(--ta-warning); }
  .tile[data-status="critical"] { --tone: var(--ta-danger); }
  .tile[data-status="off"],
  .tile[data-status="unknown"] { --tone: var(--ta-text-dim); }
  .tile:hover,
  .tile[aria-pressed="true"] {
    background: linear-gradient(160deg, rgb(var(--tone) / 0.16), rgb(var(--ta-surface) / 0.85));
  }
  .tile[aria-pressed="true"] {
    box-shadow: inset 0 0 0 1px rgb(var(--tone) / 0.7);
  }
  .tile:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .tile-icon {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: var(--ta-radius-sm);
    color: rgb(var(--tone));
    background: rgb(var(--tone) / 0.12);
    box-shadow: 0 0 18px rgb(var(--tone) / 0.25);
  }
  .tile-name {
    font-size: 0.9375rem;
    font-weight: 500;
  }
  .tile-value {
    font-size: 1.25rem;
    color: rgb(var(--tone));
    text-shadow: 0 0 14px rgb(var(--tone) / 0.45);
  }
  .tile[data-status="off"] .tile-value,
  .tile[data-status="unknown"] .tile-value {
    font-size: 1rem;
    text-shadow: none;
  }

  /* The problems: what, since when, how many times, and how to fix it. */
  .list-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .filter {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.25rem 0.625rem;
    font: inherit;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
    cursor: pointer;
  }
  .problems {
    display: grid;
    gap: 0.75rem;
    margin: 0 0 2.25rem;
    padding: 0;
    list-style: none;
  }
  .problem {
    --tone: var(--ta-warning);
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem 1.5rem;
    padding: 1rem 1.25rem;
    background: linear-gradient(90deg, rgb(var(--tone) / 0.1), rgb(var(--ta-surface) / 0.85) 40%);
    box-shadow: inset 3px 0 0 rgb(var(--tone));
  }
  .problem[data-severity="critical"] {
    --tone: var(--ta-danger);
  }
  .problem-main {
    display: flex;
    gap: 0.875rem;
    flex: 1 1 28rem;
    min-width: 0;
  }
  .problem-icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--ta-radius-sm);
    color: rgb(var(--tone));
    background: rgb(var(--tone) / 0.14);
  }
  .problem-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.125rem 0.75rem;
    margin: 0 0 0.25rem;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .problem-meta .sev {
    font-weight: 600;
    color: rgb(var(--tone));
  }
  .problem h3 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    line-height: 1.35;
  }
  .problem .used,
  .problem .fix {
    margin: 0.375rem 0 0;
    font-size: 0.875rem;
    line-height: 1.45;
    color: rgb(var(--ta-text) / 0.82);
  }
  .problem .used {
    color: rgb(var(--ta-text-dim));
  }
  .problem .fix strong {
    font-weight: 600;
    color: rgb(var(--ta-text));
  }
  .problem-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .clear,
  .none {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 2.25rem;
    padding: 1rem 1.25rem;
    color: rgb(var(--ta-success));
  }
  .none {
    color: rgb(var(--ta-text-dim));
  }

  @media (max-width: 900px) {
    .readouts {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .readout .big {
      font-size: 2.25rem;
    }
  }
  /* On a phone the seven tiles are seven short rows: icon, name, verdict at the end. */
  @media (max-width: 480px) {
    .radar {
      width: 3.25rem;
      height: 3.25rem;
    }
    .head .title {
      gap: 0.75rem;
    }
    .tiles {
      grid-template-columns: 1fr;
      gap: 0.5rem;
    }
    .tile {
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 0.875rem;
      justify-items: start;
      padding: 0.625rem 1rem;
      text-align: start;
    }
    .tile-value {
      justify-self: end;
    }
    .tile-icon {
      width: 2.25rem;
      height: 2.25rem;
    }
    .problem-main {
      flex-basis: 100%;
    }
  }
</style>
