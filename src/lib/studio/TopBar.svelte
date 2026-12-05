<!--
  The bar: which bot, how far it is from going live, and the three things you do to it
  (simulate, save, publish). The status reads left to right as the bot's life: draft or
  published, then whether the server's check passes, then whether there is anything unsaved.
-->
<script lang="ts">
  import { Badge, Button, DropdownMenu, Icon, Kbd, MenuItem, MenuLabel, MenuSeparator, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";

  import type { Studio } from "./state.svelte";

  let {
    studio,
    onPublish,
    backHref,
    backLabel,
    canLeave = () => Promise.resolve(true),
  }: {
    studio: Studio;
    onPublish: () => void;
    backHref: string;
    backLabel: string;
    /** Whether unsaved changes may be dropped (another bot replaces them in place). */
    canLeave?: () => Promise<boolean>;
  } = $props();
  const t = $derived(studio.t);

  async function save() {
    try {
      await studio.save();
      toast.success(t.saved);
    } catch (e) {
      toast.error(messageOf(e));
    }
  }

  async function run(action: () => Promise<void>) {
    try {
      await action();
    } catch (e) {
      toast.error(messageOf(e));
    }
  }

  // Another bot (opened, new or from a template) replaces the open one's unsaved changes.
  async function swap(action: () => Promise<void>) {
    if (await canLeave()) await run(action);
  }

  const problems = $derived(studio.problems.length);
</script>

<header class="bar">
  <a class="back" href={backHref} aria-label={backLabel}>
    <Icon name="arrow-left" size={16} />
    <span class="name">{backLabel}</span>
  </a>

  <DropdownMenu label={t.switchBot}>
    {#snippet trigger(props)}
      <button {...props} class="bot" type="button">
        <span class="bot-name">{studio.bot?.name ?? "…"}</span>
        <Icon name="chevron-down" size={14} />
      </button>
    {/snippet}
    <MenuLabel>{t.blueprints}</MenuLabel>
    {#each studio.bots as b (b.id)}
      <MenuItem checkType="radio" checked={b.id === studio.bot?.id} onSelect={() => b.id !== studio.bot?.id && swap(() => studio.open(b.id))}>{b.name}</MenuItem>
    {/each}
    <MenuSeparator />
    <MenuItem onSelect={() => swap(() => studio.newBot(`Bot ${studio.bots.length + 1}`))}>{t.newBlank}</MenuItem>
    <MenuLabel>{t.fromTemplate}</MenuLabel>
    {#each studio.templates as tpl (tpl.id)}
      <MenuItem onSelect={() => swap(() => studio.fromTemplate(tpl.id))}>{tpl.name}</MenuItem>
    {/each}
  </DropdownMenu>

  <div class="status" aria-live="polite">
    {#if studio.bot}
      <Badge variant={studio.bot.status === "published" ? "success" : "default"} size="sm">
        {studio.bot.status === "published" ? t.published : t.draft}
        <span class="rev">{t.revision(studio.bot.revision)}</span>
      </Badge>
    {/if}
    {#if studio.checking && !studio.validation}
      <span class="check">{t.checking}</span>
    {:else if problems}
      <Badge variant="error" size="sm" dot>{t.problems(problems)}</Badge>
    {:else if studio.validation?.valid}
      <Badge variant="success" size="sm" dot>{t.ready}</Badge>
    {/if}
    {#if studio.dirty}
      <span class="check dirty">{t.unsaved}</span>
    {/if}
  </div>

  <div class="actions">
    <Button variant="outline" ariaLabel={t.simulate} onclick={() => studio.simulate()} disabled={!studio.entry || studio.running} title={`${t.keys.simulate} (Ctrl+Enter)`}>
      <Icon name="play" size={15} class="play" />
      <span class="wide-only">{studio.running ? t.simulating : t.simulate}</span>
    </Button>
    <Button variant="ghost" class={studio.dirty ? "" : "save-clean"} onclick={save} disabled={!studio.dirty} loading={studio.saving} title={`${t.keys.save} (Ctrl+S)`}>
      {t.save}
      <Kbd keys={["Mod", "S"]} size="sm" />
    </Button>
    <Button variant="primary" onclick={onPublish} disabled={!studio.bot}>{t.publish}</Button>
  </div>
</header>

<style>
  .bar {
    grid-area: bar;
    display: flex;
    align-items: center;
    gap: 0.875rem;
    padding: 0 0.875rem 0 1rem;
    min-width: 0;
    border-bottom: 1px solid rgb(var(--ta-border));
    background: var(--k-float-bg, rgb(var(--ta-surface) / 0.72));
    -webkit-backdrop-filter: var(--k-float-blur, blur(12px));
    backdrop-filter: var(--k-float-blur, blur(12px));
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    height: 2.25rem;
    padding: 0 0.875rem 0 0.25rem;
    color: rgb(var(--ta-text-dim));
    text-decoration: none;
    border-right: 1px solid rgb(var(--ta-border));
  }
  .back:hover {
    color: rgb(var(--ta-accent));
  }
  .name {
    font-weight: 620;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  .bot {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    max-width: 16rem;
    height: 2.25rem;
    padding: 0 0.625rem;
    font: inherit;
    font-weight: 560;
    color: rgb(var(--ta-text));
    background: none;
    border: 1px solid transparent;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .bot:hover {
    background: rgb(var(--ta-elevated));
  }
  .bot-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    flex: 1;
    flex-wrap: nowrap;
    overflow: hidden;
  }
  .rev {
    margin-left: 0.375rem;
    opacity: 0.75;
    font-variant-numeric: tabular-nums;
  }
  .check {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
    white-space: nowrap;
  }
  .dirty::before {
    content: "";
    display: inline-block;
    width: 0.4375rem;
    height: 0.4375rem;
    margin-right: 0.375rem;
    border-radius: 50%;
    background: rgb(var(--ta-warning));
    vertical-align: 0.05em;
  }
  .demo {
    padding: 0.125rem 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: rgb(var(--ta-accent-2));
    border: 1px dashed rgb(var(--ta-accent-2) / 0.6);
    border-radius: 999px;
    background: none;
    font-family: inherit;
    cursor: help;
  }
  .actions {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }
  .actions :global(.play) {
    fill: currentColor;
    margin-right: 0.125rem;
  }
  @media (max-width: 760px) {
    .bar {
      gap: 0.375rem;
      padding: 0 0.5rem;
    }
    /* The bot's name takes what the buttons leave: a disabled Save steps aside until there is
       something to save. */
    .bot {
      flex: 1 1 auto;
      max-width: none;
      padding: 0 0.375rem;
    }
    .actions :global(.save-clean) {
      display: none;
    }
    .wide-only,
    .status {
      display: none;
    }
    .name,
    .status :global(.ta-badge:first-child),
    .actions :global(kbd) {
      display: none;
    }
    .back {
      border: 0;
      padding: 0;
    }
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .back,
    .bot {
      min-height: 2.75rem;
    }
    .back {
      min-width: 2.75rem;
      justify-content: center;
    }
  }
</style>
