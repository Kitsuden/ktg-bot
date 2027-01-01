<!--
  KTG Bot's frame around every server page, built on tallao's AppShell and Sidebar, as glass over
  the room's liquid chrome (neon.css).

    ┌ nav ─────────────┬ top: server ▾ (status)   commands notice · demo · theme · (you) ▾ ┐
    │ KTG Bot        ‹ ├ main ───────────────────────────────────────────────────────────────┤
    │ (( Inicio ))     │                                                                     │
    │ Módulos     8/43 │   the section                                                       │
    │ Comandos propios │                                                                     │
    │ …                │                                                                     │
    │ ── plan ──       │                                                                     │
    └──────────────────┴─────────────────────────────────────────────────────────────────────┘

  - The island in the top bar says what runs now: work in progress first (`app.work`, publishing
    commands), then the bot itself: online, setup needed, or the demo.

  - The nav folds to icons with its ‹ button and remembers it (`ktg-nav`); where you are is a pill
    of cyan light. In the command editor (`full`) it is always folded and the main area is flush.
  - (you) ▾ is the account menu: who is signed in, their account page, and signing out.
  - AppShell gives the landmarks, the skip link and the phone behaviour: under 768px the whole nav
    opens in a sheet from a menu button, and a floating pill at the bottom keeps the five places
    used most within a thumb's reach, the agent raised in the middle.
-->
<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import {
    AppShell,
    Button,
    DropdownMenu,
    DynamicIsland,
    Icon,
    Avatar,
    MenuItem,
    MenuLabel,
    MenuSeparator,
    Sidebar,
    ThemeToggle,
    toast,
    type IconName,
    type IslandActivity,
    type SidebarItem,
  } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { LANGUAGE_WORD, LOCALE_NAMES, LOCALES, type Locale } from "#lib/i18n.ts";

  import { useKtg } from "./app.svelte.ts";
  import Backdrop from "./Backdrop.svelte";
  import { fx, play, sound, THEME_SPEED_MS, type FxLevel, type ThemeSpeed } from "./fx.svelte.ts";
  import Logo from "./Logo.svelte";

  let { full = false, children }: { full?: boolean; children: Snippet } = $props();

  const app = useKtg();
  const t = app.t;

  const NAV: { path: string; key: keyof typeof t.nav; icon: IconName }[] = [
    { path: "", key: "home", icon: "home" },
    { path: "agent", key: "agent", icon: "sparkle" },
    { path: "modules", key: "modules", icon: "chip" },
    { path: "commands", key: "commands", icon: "slash" },
    { path: "panels", key: "panels", icon: "pill" },
    { path: "emojis", key: "emojis", icon: "image" },
    { path: "store", key: "store", icon: "coin" },
    { path: "members", key: "members", icon: "user" },
    { path: "activity", key: "activity", icon: "branch" },
    { path: "watchtower", key: "watch", icon: "eye" },
    { path: "settings", key: "settings", icon: "settings" },
  ];

  const current = $derived.by(() => {
    const rest = page.url.pathname.slice(app.href("").length).replace(/^\//, "");
    return rest.split("/")[0] ?? "";
  });

  // Folded, the modules count is only a dot: its label (and tooltip) says what the dot counts.
  const items = (close?: () => void, folded = false): SidebarItem[] =>
    NAV.map((n) => ({
      id: n.path || "home",
      label: folded && n.key === "modules" && app.builtIn.length ? t.navModulesOn(app.onCount, app.builtIn.length) : t.nav[n.key],
      href: app.href(n.path),
      icon: n.icon,
      ...(n.key === "modules" && app.builtIn.length ? { badge: `${app.onCount}/${app.builtIn.length}`, badgeVariant: "accent" as const } : {}),
      ...(close ? { onclick: close } : {}),
    }));

  /** The phone's floating pill: the places used most, the agent in the middle. */
  const DOCK = ["", "modules", "agent", "commands", "activity"] as const;
  const dock = $derived(DOCK.map((path) => NAV.find((n) => n.path === path)!));
  let navCollapsed = $state(false);

  const ready = $derived(!!app.status && Object.values(app.status.configured).slice(0, 3).every(Boolean));
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  // ── How much moves and glows (fx.svelte.ts): full, reduced or off, in the account menu ──
  const FX_LEVELS: FxLevel[] = ["full", "reduced", "off"];
  const THEME_SPEEDS: ThemeSpeed[] = ["quick", "normal", "slow"];

  /**
   * The language is chosen on the server, once, when the page is rendered: the address asks for
   * it, the server keeps it in a cookie, and the page loads again in it.
   */
  function setLanguage(code: Locale) {
    if (code === app.locale) return;
    const url = new URL(location.href);
    url.searchParams.set("lang", code);
    location.assign(url);
  }

  function toggleSound() {
    fx.setSound(!fx.sound);
    play("toggleOn");
  }

  // ── The island: what runs now, then the bot's state ──
  const demo = app.api.mode === "demo";
  const activities = $derived.by(() => {
    const list: IslandActivity[] = app.work.map((w) => ({ id: `work-${w.id}`, label: w.label, tone: "accent" }));
    if (app.syncing) list.push({ id: "sync", label: t.island.publishing, tone: "accent" });
    const state = ready ? t.online : t.setupNeeded;
    list.push(demo ? { id: "bot", label: t.demo, detail: state, tone: "accent-2" } : { id: "bot", label: state, tone: ready ? "success" : "warning" });
    return list;
  });

  // ── The light on cards you can open (`.k-spot`): one listener for the page, at most once a frame ──
  onMount(() => {
    if (!matchMedia("(hover: hover)").matches) return;
    let frame = 0;
    let last: PointerEvent | null = null;
    const paint = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const card = (e.target as Element | null)?.closest?.(".k-spot") as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const move = (e: PointerEvent) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    document.addEventListener("pointermove", move, { passive: true });
    return () => {
      document.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  });

  let leaving = $state(false);
  async function signOut() {
    leaving = true;
    try {
      await app.signOut();
    } catch (e) {
      leaving = false;
      toast.error(messageOf(e));
    }
  }

  async function sync() {
    try {
      toast.success(t.synced(await app.sync()));
      play("success");
    } catch (e) {
      toast.error(messageOf(e));
      play("error");
    }
  }
</script>

<!-- A page on its way: a thin bar on top once loading takes longer than a blink. -->
{#if navigating.to}<div class="nav-progress" role="progressbar" aria-label={t.loading} aria-busy="true"></div>{/if}

<!-- The room behind the panel: the still chrome, or its shader when the device can afford it. -->
<Backdrop />
<!-- Film grain over the room, only while things may move on their own. -->
{#if fx.ambient}<div class="grain ta-grain" aria-hidden="true"></div>{/if}

<AppShell breakpoint="md" flush={full} menuLabel={t.navLabel} navLabel={t.navLabel} closeLabel={t.close} class="ktg">
  {#snippet sidebar({ mobile, close })}
    {#snippet header()}
      <a class="brand" href={app.href("")}>
        <Logo size={32} />
        <span class="word">KTG<span>Bot</span></span>
      </a>
    {/snippet}
    {#snippet footer(collapsed: boolean)}
      {#if app.plan && !collapsed}
        <a class="plan k-cut ta-cut" class:premium={app.plan.active} href={app.href("settings")}>
          <span class="plan-name k-readout">{app.plan.active ? t.premium : t.free}</span>
          <span class="plan-note">{t.settings.freeBlueprints(app.plan.freeBlueprints)}</span>
        </a>
      {:else if collapsed}
        <a class="mark" href={app.href("")} aria-label="KTG Bot"><Logo size={28} /></a>
      {/if}
    {/snippet}
    {#if mobile}
      <Sidebar groups={[{ items: items(close) }]} current={current || "home"} collapsible={false} ariaLabel={t.navLabel} {header} {footer} />
    {:else if full}
      <Sidebar groups={[{ items: items(undefined, true) }]} current={current || "home"} collapsible={false} collapsed ariaLabel={t.navLabel} {header} {footer} />
    {:else}
      <Sidebar
        groups={[{ items: items(undefined, navCollapsed) }]}
        current={current || "home"}
        bind:collapsed={navCollapsed}
        persistKey="ktg-nav"
        collapseLabel={t.navCollapse}
        expandLabel={t.navExpand}
        ariaLabel={t.navLabel}
        {header}
        {footer}
      />
    {/if}
  {/snippet}

  {#snippet breadcrumb()}
    <div class="where">
      <DropdownMenu label={t.switchServer} placement="bottom-start">
        {#snippet trigger(props)}
          <button {...props} type="button" class="server">
            <span class="avatar k-cut ta-cut k-cut-sm ta-cut-sm" aria-hidden="true">{initials(app.guild?.name ?? "?")}</span>
            <span class="server-text">
              <span class="server-label">{t.server}</span>
              <span class="server-name">{app.guild?.name ?? "…"}</span>
            </span>
            <Icon name="chevron-down" size={16} />
          </button>
        {/snippet}
        <MenuLabel>{t.switchServer}</MenuLabel>
        {#each app.guilds as g (g.id)}
          <MenuItem checked={g.id === app.guildId} checkType="radio" onSelect={() => goto(app.href(current, g.id))}>{g.name}</MenuItem>
        {/each}
        {#if app.status?.inviteUrl}
          <MenuSeparator />
          <MenuItem onSelect={() => window.open(app.status?.inviteUrl ?? "", "_blank", "noopener")}>{t.addServer}</MenuItem>
        {/if}
      </DropdownMenu>
    </div>
  {/snippet}

  {#snippet topbar()}
    {#if app.unsynced}
      <div class="notice" role="status">
        <Icon name="alert" size={16} />
        <span class="notice-text">{t.unsynced}</span>
        <Button size="sm" variant="secondary" loading={app.syncing} onclick={sync} {@attach sound("click")}>{app.syncing ? t.syncing : t.syncNow}</Button>
      </div>
    {/if}
    <!-- A fixed-height slot: the island opens downwards over the page, never taller bars. -->
    <div class="island">
      <DynamicIsland {activities} label={t.island.label}>
        {#snippet children(a)}
          <p class="island-title">{a.label}{#if a.detail}<span class="island-detail"> {a.detail}</span>{/if}</p>
          {#if a.id === "bot" && demo}<p class="island-note">{t.demoHint}</p>{/if}
        {/snippet}
      </DynamicIsland>
    </div>
  {/snippet}

  {#snippet user()}
    <ThemeToggle storageKey="ktg-theme" transition={fx.ambient ? "pour" : "circle"} duration={THEME_SPEED_MS[fx.themeSpeed]} />
    {#if app.account}
      {@const me = app.account}
      <DropdownMenu label={t.accountMenu} placement="bottom-end">
        {#snippet trigger(props)}
          <button {...props} type="button" class="me" aria-label={`${t.accountMenu}: ${me.name}`}>
            <Avatar name={me.name} src={me.image} size="sm" decorative />
            <Icon name="chevron-down" size={14} />
          </button>
        {/snippet}
        <div class="me-card" role="presentation">
          <Avatar name={me.name} src={me.image} size="md" decorative />
          <span class="me-text">
            <span class="me-name">{me.name}</span>
            <span class="me-sub">{me.email ?? (me.username ? `@${me.username}` : t.account.via[me.via])}</span>
          </span>
        </div>
        <MenuSeparator />
        <MenuItem onSelect={() => goto(app.href("account"))}><Icon name="user" size={16} />{t.account.open}</MenuItem>
        <MenuSeparator />
        <MenuLabel>{LANGUAGE_WORD[app.locale]}</MenuLabel>
        {#each LOCALES as code (code)}
          <MenuItem checked={app.locale === code} checkType="radio" onSelect={() => setLanguage(code)}><span lang={code}>{LOCALE_NAMES[code]}</span></MenuItem>
        {/each}
        <MenuSeparator />
        <MenuLabel>{t.fx.title}</MenuLabel>
        {#each FX_LEVELS as level (level)}
          <MenuItem checked={fx.level === level} checkType="radio" onSelect={() => fx.set(level)}>{t.fx[level]}</MenuItem>
        {/each}
        <MenuItem checked={fx.sound} checkType="checkbox" closeOnSelect={false} onSelect={toggleSound}>{t.sound}</MenuItem>
        <!-- Not offered with effects off: then the theme switches at once. -->
        {#if fx.level !== "off"}
          <MenuSeparator />
          <MenuLabel>{t.themeSpeed.title}</MenuLabel>
          {#each THEME_SPEEDS as speed (speed)}
            <MenuItem checked={fx.themeSpeed === speed} checkType="radio" closeOnSelect={false} onSelect={() => fx.setThemeSpeed(speed)}>{t.themeSpeed[speed]}</MenuItem>
          {/each}
        {/if}
        <MenuSeparator />
        <MenuItem variant="danger" disabled={leaving} onSelect={signOut}><svg class="out" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" /></svg>{t.account.signOut}</MenuItem>
      </DropdownMenu>
    {/if}
  {/snippet}

  <div class="page" class:full>
    {@render children()}
  </div>
</AppShell>

{#if !full}
  <!-- The phone's floating pill (under 768px, where the side nav is a sheet). -->
  <nav class="dock" aria-label={t.dockLabel}>
    {#each dock as n (n.path)}
      {@const here = (current || "") === n.path}
      <a class="dock-item" class:raised={n.path === "agent"} href={app.href(n.path)} aria-current={here ? "page" : undefined}>
        <span class="dock-icon"><Icon name={n.icon} size={n.path === "agent" ? 22 : 20} /></span>
        <span class="dock-label">{n.key === "commands" ? t.dockCommands : t.nav[n.key]}</span>
      </a>
    {/each}
  </nav>
{/if}

<style>
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    color: inherit;
    text-decoration: none;
  }
  /* As on KTG's banner: the letters heavy and plain, "Bot" in the brand gradient. */
  .word {
    font-family: var(--k-font-display);
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .word span {
    margin-left: 0.3em;
    font-weight: 700;
    background: var(--k-brand);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  .where {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 0;
  }
  .server {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    min-height: 2.75rem;
    padding: 0.25rem 0.625rem 0.25rem 0.25rem;
    font: inherit;
    color: inherit;
    background: none;
    border: 1px solid transparent;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .server:hover,
  .server[aria-expanded="true"] {
    border-color: rgb(var(--ta-border));
    background: rgb(var(--ta-surface));
  }
  .avatar {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    font-family: var(--k-font-display);
    font-weight: 600;
    font-size: 0.875rem;
    --k-edge: var(--ta-accent);
    background: rgb(var(--ta-accent) / 0.1);
    color: rgb(var(--ta-accent));
  }
  .server-text {
    display: grid;
    text-align: left;
    line-height: 1.2;
  }
  .server-label {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text) / 0.78);
  }
  .server-name {
    font-weight: 600;
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .notice {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0.25rem 0.25rem 0.75rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-warning));
    background: rgb(var(--ta-warning) / 0.08);
    border: 1px solid rgb(var(--ta-warning) / 0.4);
    border-radius: var(--ta-radius);
  }
  .notice-text {
    color: rgb(var(--ta-text));
  }
  /* The account button: the avatar and a chevron, a 44 px target. */
  .me {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2.75rem;
    padding: 0.25rem 0.5rem 0.25rem 0.25rem;
    font: inherit;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: 1px solid transparent;
    border-radius: 999px;
    cursor: pointer;
  }
  .me:hover,
  .me[aria-expanded="true"] {
    color: rgb(var(--ta-text));
    border-color: rgb(var(--k-glass-edge));
    background: rgb(var(--ta-surface) / 0.6);
  }
  .me:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .me-card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-width: 15rem;
    padding: 0.5rem 0.625rem;
  }
  .me-text {
    display: grid;
    min-width: 0;
    line-height: 1.3;
  }
  .me-name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .me-sub {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 16rem;
  }

  /* The island keeps the bar's height; opened, it hangs over the page. */
  .island {
    position: relative;
    z-index: 30;
    display: flex;
    align-items: flex-start;
    height: 2.75rem;
  }
  @media (pointer: fine) {
    .island {
      padding-top: 0.25rem;
    }
  }
  .island-title {
    margin: 0;
    font-weight: 600;
  }
  .island-detail {
    font-weight: 400;
    color: rgb(var(--ta-text-dim));
  }
  .island-note {
    margin: 0;
    max-width: 22rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  /* Grain over the room (tallao's .ta-grain), under the panel. */
  .grain {
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    --ta-grain-opacity: 0.05;
  }

  .plan {
    display: grid;
    gap: 0.25rem;
    padding: 0.875rem 1rem;
    color: inherit;
    text-decoration: none;
  }
  .plan.premium {
    --k-edge: var(--ta-accent-2);
    background: linear-gradient(160deg, rgb(var(--ta-accent-2) / 0.12), rgb(var(--ta-surface)) 60%);
  }
  .plan-name {
    font-size: 0.9375rem;
  }
  .plan.premium .plan-name {
    color: rgb(var(--ta-accent-2));
  }
  .plan-note {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }

  /* The page sits straight on the room (the liquid chrome behind the glass). */
  .page {
    min-height: 100%;
    padding: 0.5rem clamp(0rem, 1.5vw, 1.25rem) 3rem;
  }
  .page.full {
    height: 100%;
    padding: 0;
  }
  .mark {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 999px;
  }

  /* ── The phone's floating pill ── */
  .dock {
    display: none;
  }
  /* A phone: the server's name is what tells you where you are, so it gets the room. The demo
     pill steps aside (the sign-in already says it is a demo). */
  @media (max-width: 479.98px) {
    /* The pill keeps its dot; its words stay for screen readers. */
    .island :global(.ta-island-pill .ta-island-compact) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .island :global(.ta-island-pill) {
      min-width: 2.75rem;
      justify-content: center;
      padding-inline: 0.5rem;
    }
    .server-name {
      max-width: 11rem;
    }
  }
  @media (max-width: 767.98px) {
    /* The room the floating pill takes at the bottom: sticky bars (tallao's SaveBar) and pages
       that fill the screen (the agent) stop above it. */
    .page:not(.full) {
      --k-dock-space: 6.25rem;
      --ta-save-bar-gap: var(--k-dock-space);
      padding-bottom: 7rem;
    }
    .dock {
      position: fixed;
      z-index: 40;
      left: 50%;
      bottom: calc(0.75rem + env(safe-area-inset-bottom));
      transform: translateX(-50%);
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      align-items: end;
      width: min(26rem, calc(100% - 1.5rem));
      padding: 0.375rem;
      /* It floats over the page: glass, or solid when the person or the system asks (surface.css). */
      background: var(--k-float-bg);
      border: 1px solid rgb(var(--k-glass-edge));
      border-radius: 999px;
      box-shadow:
        inset 0 1px 0 rgb(255 255 255 / 0.08),
        0 18px 40px -12px rgb(0 0 0 / 0.7);
      -webkit-backdrop-filter: var(--k-float-blur);
      backdrop-filter: var(--k-float-blur);
    }
  }
  .dock-item {
    display: grid;
    justify-items: center;
    gap: 0.125rem;
    min-height: 3.25rem;
    padding: 0.375rem 0.125rem;
    font-size: 0.75rem;
    font-weight: 500;
    color: rgb(var(--ta-text-dim));
    text-decoration: none;
    border-radius: 999px;
  }
  .dock-icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 1.75rem;
    border-radius: 999px;
    transition:
      background-color 0.15s,
      box-shadow 0.2s;
  }
  .dock-label {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dock-item[aria-current="page"] {
    color: rgb(var(--ta-text));
  }
  .dock-item[aria-current="page"] .dock-icon {
    color: rgb(var(--ta-accent));
    background: rgb(var(--k-cyan) / 0.16);
    box-shadow:
      inset 0 0 0 1px rgb(var(--k-cyan) / 0.55),
      0 0 16px -3px rgb(var(--k-cyan) / 0.6);
  }
  /* The agent: raised above the pill, a disc in the brand gradient. */
  .dock-item.raised .dock-icon {
    width: 3.25rem;
    height: 3.25rem;
    margin-top: -1.5rem;
    color: #fff;
    background: var(--k-brand);
    box-shadow:
      0 0 0 4px rgb(var(--ta-bg)),
      0 10px 26px -6px rgb(var(--k-violet) / 0.8);
  }
  .dock-item.raised[aria-current="page"] .dock-icon {
    box-shadow:
      0 0 0 4px rgb(var(--ta-bg)),
      0 0 0 5px rgb(var(--k-cyan) / 0.8),
      0 10px 26px -6px rgb(var(--k-cyan) / 0.8);
  }
  .dock-item:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }

  /* Narrow: the lamp stays, its word only for screen readers (and its tooltip). */
  @media (max-width: 1100px) {
    .notice-text {
      display: none;
    }
  }

  .nav-progress {
    position: fixed;
    inset: 0 0 auto;
    z-index: 100;
    height: 2px;
    pointer-events: none;
    background: linear-gradient(90deg, transparent, rgb(var(--ta-accent)) 40%, rgb(var(--ta-accent-2)) 60%, transparent);
    background-size: 50% 100%;
    background-repeat: no-repeat;
    opacity: 0;
    animation: nav-in 0s linear 150ms forwards, nav-run 1.1s ease-in-out 150ms infinite;
  }
  @keyframes nav-in { to { opacity: 1; } }
  @keyframes nav-run { from { background-position: -50% 0; } to { background-position: 150% 0; } }
  @media (prefers-reduced-motion: reduce) {
    .nav-progress { animation: nav-in 0s linear 150ms forwards; background: rgb(var(--ta-accent)); }
  }
  @media (max-width: 640px) {
    .server-label {
      display: none;
    }
  }
</style>
