<!--
  The canvas: one entry as a signal. At the top is the source, what starts it ("When someone uses
  /daily"). Below it is the bus: the steps in the order they run, each joined to the next by a
  tallao Beam. A dry run sends a pulse down the bus, node by node; that is the screen's one moving
  moment, and it happens only when you ask for it.

  Order is real here (steps run top to bottom), so the steps are numbered and can be reordered by
  drag, by keyboard (the handle, then the arrow keys) or from each step's menu.
-->
<script lang="ts">
  import { Beam, Button, DropdownMenu, Field, FlowNode, Icon, Kbd, MenuItem, Select, SortableList } from "tallao";

  import { getAt, problemsAt, scheduleText, summarize, type Section } from "#lib/dc/model.ts";
  import type { Command, Component, Modal, Step, Trigger } from "#lib/dc/types.ts";

  import Glyph from "./Glyph.svelte";
  import StepNode from "./StepNode.svelte";
  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);
  const entry = $derived(studio.entry);

  let board = $state<HTMLElement>();
  let source = $state<HTMLElement>();
  let addButton = $state<HTMLElement>();
  let nodes = $state<HTMLElement[]>([]);

  /** Content keys: stable while steps move, so a row keeps its handle's focus when reordered. */
  const keys = $derived.by(() => {
    const seen = new Map<string, number>();
    return studio.steps.map((s) => {
      const k = JSON.stringify(s);
      const n = (seen.get(k) ?? 0) + 1;
      seen.set(k, n);
      return `${k}#${n}`;
    });
  });

  const part = $derived(entry ? getAt(studio.def, entry.key) : undefined);
  const panelId = $derived(entry?.kind === "component" ? entry.code : undefined);
  const command = $derived(entry?.kind === "command" || entry?.kind === "subcommand" ? (getAt(studio.def, entry.key.split(".").slice(0, 2).join(".")) as Command) : undefined);

  const SECTIONS: Section[] = ["commands", "panels", "modals", "triggers"];

  function onKey(e: KeyboardEvent) {
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable]")) return;
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      studio.simulate();
    }
  }
</script>

<svelte:window onkeydown={onKey} />

<section class="canvas" aria-label={entry ? `${t.when[entry.kind]} ${entry.title}` : t.nothingYet}>
  {#if !entry}
    <div class="empty">
      <h2>{t.nothingYet}</h2>
      <p>{t.nothingYetHint}</p>
      <div class="empty-actions">
        {#each SECTIONS as s (s)}
          <Button variant="outline" onclick={() => studio.addPart(s)}><Icon name="plus" size={15} />{t.addTo[s]}</Button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="picker">
      <Field label={t.blueprints}>
        <Select
          value={entry.key}
          options={studio.entries.map((e) => ({ value: e.key, label: `${t.sections[e.section]}: ${e.title}` }))}
          onchange={(e: Event) => studio.select((e.currentTarget as HTMLSelectElement).value)}
        />
      </Field>
    </div>

    <div class="board" bind:this={board}>
      <header class="source" bind:this={source} class:live={studio.pulse === -1} class:picked={studio.side === "inspect" && studio.stepIndex == null}>
        <span class="emitter" aria-hidden="true"><Glyph name={entry.kind} size={22} /></span>
        <button type="button" class="source-body" onclick={() => studio.inspectEntry()}>
          <span class="when">{t.when[entry.kind]}</span>
          <span class="what" class:st-code={entry.section === "commands"}>{entry.title}</span>
          {#if entry.kind === "command" || entry.kind === "subcommand"}
            {#if (part as Command)?.description}<span class="detail">{(part as Command).description}</span>{/if}
            {#if command?.options?.length}
              <span class="chips">
                {#each command.options as o (o.name)}<code class="chip">{String(o.name)}: {String(o.type)}</code>{/each}
              </span>
            {/if}
          {:else if entry.kind === "component"}
            <span class="detail">{t.inPanel(panelId ?? "")} · {(part as Component)?.type}</span>
          {:else if entry.kind === "modal"}
            <span class="chips">
              {#each (part as Modal)?.inputs ?? [] as i (i.id)}<code class="chip">{i.id}</code>{/each}
            </span>
          {:else if (part as Trigger)?.on === "schedule"}
            <span class="detail">{scheduleText(part as Trigger)}</span>
          {/if}
        </button>
        <DropdownMenu label={t.entryProps} placement="bottom-end">
          {#snippet trigger(props)}
            <button {...props} type="button" class="more" aria-label={t.entryProps}>
              <Icon name="more" size={18} strokeWidth={3} />
            </button>
          {/snippet}
          <MenuItem onSelect={() => studio.inspectEntry()}>{t.inspector}</MenuItem>
          <MenuItem variant="danger" onSelect={() => studio.removeEntry()}>{t.removePart}</MenuItem>
        </DropdownMenu>
      </header>

      <p class="then" aria-hidden="true">{t.then}</p>

      <div class="bus">
        <SortableList
          variant="bare"
          items={studio.steps}
          key={(_s: Step, i: number) => keys[i]}
          label={(s: Step, i: number) => `${i + 1}. ${studio.byDo.get(s.do)?.label ?? s.do}`}
          onReorder={(from, to) => studio.moveStep(from, to)}
          ariaLabel={t.reorder}
          handleLabel={`${t.handle}: {item}`}
          moveUpLabel={t.moveUp}
          moveDownLabel={t.moveDown}
        >
          {#snippet row(step: Step, i: number)}
            <StepNode {studio} {step} index={i} entry={studio.byDo.get(step.do)} problems={problemsAt(studio.problems, `${entry.key}.steps.${i}`)} bind:el={nodes[i]} />
          {/snippet}
        </SortableList>
      </div>

      {#if studio.stepChanges?.removed.length}
        <section class="gone" aria-label={t.review.removedSteps}>
          <p class="gone-title">{t.review.removedSteps}</p>
          <ol>
            {#each studio.stepChanges.removed as step, i (i)}
              {@const info = studio.byDo.get(step.do)}
              <li><FlowNode label={info?.label ?? step.do} description={summarize(step, info, studio.words)} change="removed" changeLabel={t.review.removed} /></li>
            {/each}
          </ol>
        </section>
      {/if}

      <div class="add" bind:this={addButton}>
        <button type="button" class="add-step" onclick={() => studio.openPalette(null)}>
          <Icon name="plus" size={16} />
          {t.addStep}
          <Kbd keys={["Mod", "K"]} size="sm" />
        </button>
      </div>

      {#key `${entry.key}|${keys.join("|")}`}
        {#if board}
          <Beam container={board} from={source} to={nodes[0] ?? addButton} active={studio.pulse === 0} duration={0.42} gap={4} />
          {#each studio.steps as _, i (keys[i])}
            {#if i < studio.steps.length - 1}
              <Beam container={board} from={nodes[i]} to={nodes[i + 1]} active={studio.pulse === i + 1} duration={0.42} gap={4} />
            {:else}
              <Beam container={board} from={nodes[i]} to={addButton} active={false} gap={4} />
            {/if}
          {/each}
        {/if}
      {/key}
    </div>
  {/if}
</section>

<style>
  .gone {
    margin: 0.75rem 0 0;
  }
  .gone-title {
    margin: 0 0 0.375rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-danger));
  }
  .gone ol {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .canvas {
    grid-area: canvas;
    position: relative;
    overflow-y: auto;
    min-width: 0;
    /* The graticule: a dot grid like an oscilloscope's, only behind the canvas. */
    background-color: rgb(var(--ta-bg));
    background-image: radial-gradient(rgb(var(--st-grid)) 1px, transparent 1.4px);
    background-size: 22px 22px;
    background-position: -11px -11px;
  }
  .board {
    position: relative;
    max-width: 42rem;
    margin: 0 auto;
    padding: 2.25rem 1.5rem 3rem 3.5rem;
  }
  .picker {
    display: none;
    padding: 0.75rem 1rem 0;
  }

  .source {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 0.875rem;
    padding: 1.125rem 0.5rem 1.125rem 1.125rem;
    background:
      linear-gradient(180deg, rgb(var(--ta-accent) / 0.07), transparent 70%),
      rgb(var(--ta-surface));
    border: 1px solid rgb(var(--ta-accent) / 0.45);
    border-radius: calc(var(--ta-radius-lg) + 0.25rem);
    transition: box-shadow var(--ta-duration-slow) var(--ta-ease-out);
  }
  .source.live,
  .source.picked {
    box-shadow: var(--st-glow);
  }
  .emitter {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
    color: rgb(var(--ta-accent));
    border: 1px solid rgb(var(--ta-accent) / 0.5);
    border-radius: 50%;
    background: rgb(var(--ta-accent) / 0.08);
  }
  /* The ring that says "this is where the signal starts". It breathes only during a run. */
  .emitter::after {
    content: "";
    position: absolute;
    inset: -5px;
    border-radius: 50%;
    border: 1px solid rgb(var(--ta-accent) / 0.25);
  }
  .source.live .emitter::after {
    animation: ring 0.9s var(--ta-ease-out) infinite;
  }
  @keyframes ring {
    from { transform: scale(0.9); opacity: 1; }
    to { transform: scale(1.35); opacity: 0; }
  }
  .source-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0;
    font: inherit;
    text-align: left;
    color: inherit;
    background: none;
    border: 0;
    cursor: pointer;
  }
  .when {
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  .what {
    font-size: 1.625rem;
    line-height: 1.15;
    font-weight: 640;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }
  .what.st-code {
    font-weight: 560;
    letter-spacing: -0.03em;
    color: rgb(var(--ta-accent));
  }
  .detail {
    font-size: 0.9375rem;
    color: rgb(var(--ta-text-dim));
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: 0.25rem;
  }
  .chip {
    padding: 0.125rem 0.5rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
    border-radius: 999px;
  }
  .more {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--ta-text-dim));
    fill: currentColor;
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .more:hover {
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
  }

  .then {
    position: relative;
    z-index: 1;
    width: max-content;
    margin: 0.875rem auto;
    padding: 0.125rem 0.625rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
  }

  /* The list is bare (each FlowNode is its card); the gap is where the beam runs, and the
     handles hang in the gutter to the left of the nodes. */
  .bus {
    --ta-sortable-gap: 1.625rem;
    --ta-flow-node-glow: var(--st-glow);
    position: relative;
    z-index: 1;
    margin-left: -2rem;
  }

  .add {
    position: relative;
    z-index: 1;
    display: flex;
    justify-content: center;
    margin-top: 1.625rem;
  }
  .add-step {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
    padding: 0 1rem;
    font: inherit;
    font-weight: 560;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-bg));
    border: 1px dashed rgb(var(--ta-muted));
    border-radius: 999px;
    cursor: pointer;
  }
  .add-step:hover {
    border-color: rgb(var(--ta-accent));
    color: rgb(var(--ta-accent));
  }

  .empty {
    max-width: 34rem;
    margin: 18vh auto 0;
    padding: 0 1.5rem;
  }
  .empty h2 {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
    letter-spacing: -0.02em;
  }
  .empty p {
    margin: 0 0 1.25rem;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
  }
  .empty-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  @media (max-width: 760px) {
    .picker {
      display: block;
      /* Room for the floating Preview button. */
      padding-right: 8.75rem;
    }
    .board {
      padding: 1.25rem 1rem 2rem 2.75rem;
    }
    .what {
      font-size: 1.375rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .source.live .emitter::after {
      animation: none;
    }
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .more {
      width: 2.75rem;
      height: 2.75rem;
    }
  }
</style>
