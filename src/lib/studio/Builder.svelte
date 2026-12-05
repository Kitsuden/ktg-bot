<!--
  The command editor (KTG Studio): one custom command bot, as a circuit of steps.

    ┌ bar: bot · draft/published · check · unsaved           simulate · save · publish ┐
    ├ rail ───────────┬ canvas ─────────────────────────────┬ side ────────────────────┤
    │ Commands        │  When someone uses /daily            │ Preview | Inspect        │
    │ Buttons, panels │     │                                │  the message members get │
    │ Forms           │  1  Cooldown                         │  or the selected part's  │
    │ Automations     │  2  Give coins            ·· beam    │  settings                │
    │                 │  +  Add a step  (Ctrl K)             │                          │
    │                 ├ dock: describe the bot → AI draft ───┤                          │
    └─────────────────┴──────────────────────────────────────┴──────────────────────────┘

  Under 1100px the side becomes a sheet (opened by picking a step or by a run); under 760px the
  rail becomes a picker above the canvas. Keys: Ctrl/⌘ K adds a step, Ctrl/⌘ S saves,
  Ctrl/⌘ Enter simulates.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { Button, Command, Sheet, Skeleton, toast, type CommandItem } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";

  import Circuit from "./Circuit.svelte";
  import EntryRail from "./EntryRail.svelte";
  import PromptDock from "./PromptDock.svelte";
  import PublishDialog from "./PublishDialog.svelte";
  import SidePanel from "./SidePanel.svelte";
  import TopBar from "./TopBar.svelte";
  import LeaveGuard from "#lib/ktg/LeaveGuard.svelte";
  import type { Studio } from "./state.svelte";

  let { studio, signInUrl = null, backHref, backLabel }: { studio: Studio; signInUrl?: string | null; backHref: string; backLabel: string } = $props();
  const t = $derived(studio.t);

  let publishing = $state(false);
  let guard = $state<LeaveGuard>();
  let wide = $state(true);
  let sheetOpen = $state(false);

  onMount(() => {
    const mq = matchMedia("(min-width: 1100px)");
    const update = () => (wide = mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  });

  // The server checks the definition a moment after each change.
  $effect(() => {
    void JSON.stringify(studio.def);
    if (studio.load.kind !== "ready") return;
    const timer = setTimeout(() => studio.check(), 350);
    return () => clearTimeout(timer);
  });

  // On a narrow screen the side opens as a sheet when there is something to show in it.
  $effect(() => {
    if (wide) return;
    if (studio.side === "inspect" || (studio.sim && studio.pulse != null && studio.pulse >= studio.steps.length)) sheetOpen = true;
  });

  const paletteItems: CommandItem[] = $derived(
    studio.catalog.map((s) => ({
      id: s.do,
      label: s.label,
      group: t.categories[s.category],
      description: s.description,
      keywords: [s.do, s.category],
      onSelect: () => studio.addStep(s.do),
    }))
  );

  function onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (studio.dirty)
        studio.save().then(
          () => toast.success(t.saved),
          (err) => toast.error(messageOf(err))
        );
    }
  }
</script>

<svelte:window onkeydown={onKey} />
<LeaveGuard bind:this={guard} dirty={studio.dirty} />

<!-- The tab says which bot is open; the bar shows its name, so the page heading is for screen readers. -->
<svelte:head><title>{studio.bot?.name ?? "…"} · {backLabel}</title></svelte:head>

{#if studio.load.kind === "loading"}
  <div class="studio" aria-busy="true">
    <div class="bar-skel"><Skeleton width="14rem" height="1.25rem" /></div>
    <div class="rail-skel">{#each [0, 1, 2, 3, 4] as i (i)}<Skeleton height="2rem" />{/each}</div>
    <div class="canvas-skel"><Skeleton height="7rem" /><Skeleton height="4.5rem" /><Skeleton height="4.5rem" /></div>
  </div>
{:else if studio.load.kind === "signin"}
  <div class="gate">
    <h1>{t.signIn}</h1>
    {#if signInUrl}<Button variant="primary" href={signInUrl}>{t.signInAction}</Button>{/if}
  </div>
{:else if studio.load.kind === "error"}
  <div class="gate">
    <h1>{t.loadFailed}</h1>
    <p>{studio.load.message}</p>
    <Button variant="primary" onclick={() => studio.start()}>{t.retry}</Button>
  </div>
{:else}
  <div class="studio" class:narrow={!wide}>
    <h1 class="k-sr">{studio.bot?.name ?? backLabel}</h1>
    <TopBar {studio} onPublish={() => (publishing = true)} {backHref} {backLabel} canLeave={() => guard?.ask() ?? Promise.resolve(true)} />
    <EntryRail {studio} />
    <Circuit {studio} />
    <PromptDock {studio} />
    {#if wide}
      <SidePanel {studio} />
    {:else}
      <Sheet bind:open={sheetOpen} side="right" title={studio.side === "inspect" ? t.inspector : t.preview} closeLabel={t.close}>
        <SidePanel {studio} />
      </Sheet>
      <button type="button" class="peek" onclick={() => (sheetOpen = true)}>{t.preview}</button>
    {/if}
  </div>

  <Command
    bind:open={studio.paletteOpen}
    items={paletteItems}
    label={t.palette}
    placeholder={t.palettePlaceholder}
    emptyText={t.paletteEmpty}
  />
  <PublishDialog {studio} bind:open={publishing} />
{/if}

<style>
  .studio {
    display: grid;
    position: relative;
    height: 100%;
    grid-template-rows: var(--st-bar) minmax(0, 1fr) auto;
    grid-template-columns: var(--st-rail) minmax(0, 1fr) var(--st-side);
    grid-template-areas:
      "bar bar bar"
      "rail canvas side"
      "rail dock side";
    overflow: hidden;
  }
  .studio.narrow {
    grid-template-columns: var(--st-rail) minmax(0, 1fr);
    grid-template-areas:
      "bar bar"
      "rail canvas"
      "rail dock";
  }
  .studio.narrow :global(.side) {
    border: 0;
    padding: 0;
    background: none;
  }
  .peek {
    position: absolute;
    right: 1rem;
    top: calc(var(--st-bar) + 0.75rem);
    z-index: 5;
    min-height: 2.25rem;
    padding: 0 0.875rem;
    font: inherit;
    font-size: 0.875rem;
    font-weight: 560;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
    cursor: pointer;
  }
  .bar-skel {
    grid-area: bar;
    display: flex;
    align-items: center;
    padding: 0 1rem;
    border-bottom: 1px solid rgb(var(--ta-border));
  }
  .rail-skel {
    grid-area: rail;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1rem 0.75rem;
    border-right: 1px solid rgb(var(--ta-border));
  }
  .canvas-skel {
    grid-area: canvas;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    width: min(42rem, 100% - 3rem);
    margin: 2.25rem auto;
  }
  .gate {
    display: grid;
    place-content: center;
    justify-items: start;
    gap: 0.75rem;
    min-height: 60vh;
    padding: 1.5rem;
  }
  .gate h1 {
    margin: 0;
    font-size: 1.5rem;
    letter-spacing: -0.02em;
  }
  .gate p {
    margin: 0;
    max-width: 36rem;
    color: rgb(var(--ta-text-dim));
  }
  @media (max-width: 760px) {
    .studio,
    .studio.narrow {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        "bar"
        "canvas"
        "dock";
    }
    .studio :global(.rail) {
      display: none;
    }
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .peek {
      min-height: 2.75rem;
    }
  }
</style>
