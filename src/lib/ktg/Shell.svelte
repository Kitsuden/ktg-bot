<!--
  KTG Bot's frame around every server page, built on tallao's AppShell and Sidebar.

    ┌ nav ─────────────┬ top: server ▾ (status)             commands notice · demo · theme ┐
    │ KTG Bot          ├ main ───────────────────────────────────────────────────────────────┤
    │ Inicio           │                                                                     │
    │ Módulos     8/43 │   the section, on a faint grid                                      │
    │ Comandos propios │                                                                     │
    │ …                │                                                                     │
    │ ── plan ──       │                                                                     │
    └──────────────────┴─────────────────────────────────────────────────────────────────────┘

  AppShell gives the landmarks, the skip link and the phone behaviour (under 768px the nav opens
  in a sheet from a menu button). In the command editor (`full`) the nav folds to icons and the
  main area is flush, so the editor gets the whole width and height.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import {
    AppShell,
    Badge,
    Button,
    DropdownMenu,
    Icon,
    MenuItem,
    MenuLabel,
    MenuSeparator,
    Sidebar,
    ThemeToggle,
    Tooltip,
    toast,
    type IconName,
    type SidebarItem,
  } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";

  import { useKtg } from "./app.svelte.ts";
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
    { path: "store", key: "store", icon: "coin" },
    { path: "members", key: "members", icon: "user" },
    { path: "activity", key: "activity", icon: "branch" },
    { path: "settings", key: "settings", icon: "settings" },
  ];

  const current = $derived.by(() => {
    const rest = page.url.pathname.slice(app.href("").length).replace(/^\//, "");
    return rest.split("/")[0] ?? "";
  });

  const items = (close?: () => void): SidebarItem[] =>
    NAV.map((n) => ({
      id: n.path || "home",
      label: t.nav[n.key],
      href: app.href(n.path),
      icon: n.icon,
      ...(n.key === "modules" && app.builtIn.length ? { badge: `${app.onCount}/${app.builtIn.length}`, badgeVariant: "accent" as const } : {}),
      ...(close ? { onclick: close } : {}),
    }));

  const ready = $derived(!!app.status && Object.values(app.status.configured).slice(0, 3).every(Boolean));
  const initials = (name: string) =>
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  async function sync() {
    try {
      toast.success(t.synced(await app.sync()));
    } catch (e) {
      toast.error(messageOf(e));
    }
  }
</script>

<AppShell breakpoint="md" flush={full} menuLabel={t.navLabel} navLabel={t.navLabel} closeLabel={t.close} class="ktg">
  {#snippet sidebar({ mobile, close })}
    <Sidebar groups={[{ items: items(mobile ? close : undefined) }]} current={current || "home"} collapsible={false} collapsed={full && !mobile} ariaLabel={t.navLabel}>
      {#snippet header()}
        <a class="brand" href={app.href("")}>
          <Logo size={32} />
          <span class="word">KTG<span>Bot</span></span>
        </a>
      {/snippet}
      {#snippet footer(collapsed)}
        {#if app.plan && !collapsed}
          <a class="plan k-cut" class:premium={app.plan.active} href={app.href("settings")}>
            <span class="plan-name k-readout">{app.plan.active ? t.premium : t.free}</span>
            <span class="plan-note">{t.settings.freeBlueprints(app.plan.freeBlueprints)}</span>
          </a>
        {/if}
      {/snippet}
    </Sidebar>
  {/snippet}

  {#snippet breadcrumb()}
    <div class="where">
      <DropdownMenu label={t.switchServer} placement="bottom-start">
        {#snippet trigger(props)}
          <button {...props} type="button" class="server">
            <span class="avatar k-cut k-cut-sm" aria-hidden="true">{initials(app.guild?.name ?? "?")}</span>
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
      <span class="state" class:ok={ready}>
        <span class="dot" aria-hidden="true"></span>
        {ready ? t.online : t.setupNeeded}
      </span>
    </div>
  {/snippet}

  {#snippet topbar()}
    {#if app.unsynced}
      <div class="notice" role="status">
        <Icon name="alert" size={16} />
        <span class="notice-text">{t.unsynced}</span>
        <Button size="sm" variant="secondary" loading={app.syncing} onclick={sync}>{app.syncing ? t.syncing : t.syncNow}</Button>
      </div>
    {/if}
    {#if app.api.mode === "demo"}
      <Tooltip text={t.demoHint}>
        {#snippet trigger(props)}<button {...props} type="button" class="demo"><Badge tone="solid" variant="accent-2" size="sm">{t.demo}</Badge></button>{/snippet}
      </Tooltip>
    {/if}
  {/snippet}

  {#snippet user()}
    <ThemeToggle storageKey="ktg-theme" />
  {/snippet}

  <div class="page" class:full>
    {@render children()}
  </div>
</AppShell>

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
    font-size: 0.6875rem;
    color: rgb(var(--ta-text-dim));
  }
  .server-name {
    font-weight: 600;
    max-width: 14rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8125rem;
    white-space: nowrap;
    color: rgb(var(--ta-warning));
  }
  .state.ok {
    color: rgb(var(--ta-success));
  }
  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 8px currentColor;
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
  /* The badge is small; the button around it is a 44 px target and speaks the page's font. */
  .demo {
    display: inline-grid;
    place-items: center;
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0;
    font: inherit;
    background: none;
    border: 0;
    cursor: help;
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

  /* The page: a faint grid under the section; the editor (full) draws its own. */
  .page {
    min-height: 100%;
    padding: 0.5rem clamp(0rem, 1.5vw, 1.25rem) 3rem;
    background-image:
      linear-gradient(rgb(var(--k-grid)) 1px, transparent 1px),
      linear-gradient(90deg, rgb(var(--k-grid)) 1px, transparent 1px);
    background-size: 48px 48px;
  }
  .page.full {
    height: 100%;
    padding: 0;
    background-image: none;
  }

  @media (max-width: 1100px) {
    .state,
    .notice-text {
      display: none;
    }
  }
  @media (max-width: 640px) {
    .server-label {
      display: none;
    }
  }
</style>
