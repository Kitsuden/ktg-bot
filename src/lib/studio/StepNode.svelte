<!--
  One step on the bus, as a tallao FlowNode. It reads as a sentence: the step's name, then what it
  does with its own settings, then the condition that may skip it. During a dry run it lights when
  the signal reaches it, dims when a condition skipped it, and turns amber where the run stopped.
-->
<script lang="ts">
  import { DropdownMenu, FlowNode, Icon, MenuItem, MenuSeparator, type FlowNodeStatus } from "tallao";

  import { GUARD_TEXT, summarize } from "#lib/dc/model.ts";
  import type { Problem, Step, StepEntry } from "#lib/dc/types.ts";

  import Glyph from "./Glyph.svelte";
  import type { Studio } from "./state.svelte";

  let {
    studio,
    step,
    index,
    entry,
    problems,
    el = $bindable(),
  }: { studio: Studio; step: Step; index: number; entry?: StepEntry; problems: Problem[]; el?: HTMLElement } = $props();

  const t = $derived(studio.t);
  const category = $derived(entry?.category ?? "Flow and data");
  const outcome = $derived(studio.outcomeOf(index));
  /** What the AI edit under review did to this step. */
  const change = $derived(studio.stepChanges?.marks[index] ?? null);

  /** The run's outcome as a FlowNode state, in the studio's own words. */
  const run = $derived.by((): { status: FlowNodeStatus; word?: string } => {
    if (studio.pulse === index) return { status: "running", word: studio.replay != null ? t.replay.here : undefined };
    if (outcome === "ran") return { status: "done", word: t.ran };
    if (outcome === "skipped") return { status: "skipped", word: t.skipped };
    if (outcome === "stopped") return { status: "stopped", word: t.stopped };
    if (outcome === "unreached") return { status: "skipped", word: t.notReached };
    return { status: "pending" };
  });

  /*
   * One colour per job: cyan is the trigger (the source above the bus), violet is every action and
   * the AI. A step's kind is told by its glyph and its name, never by colour alone; its state by
   * the FlowNode's word (and icon), not by a tint.
   */
  const ACTION = "rgb(var(--ta-accent-2))";
</script>

<FlowNode
  bind:ref={el}
  index={index + 1}
  label={entry?.label ?? step.do}
  description={summarize(step, entry, studio.words)}
  status={run.status}
  statusLabel={run.word}
  selected={studio.side === "inspect" && studio.stepIndex === index}
  change={change ?? undefined}
  changeLabel={change ? t.review[change] : undefined}
  invalid={problems.length > 0}
  color={ACTION}
  onclick={() => studio.pick(index)}
>
  {#snippet icon()}<Glyph name={category} size={16} />{/snippet}
  <span class="st-visually-hidden">{t.categories[category]}</span>
  {#if step.if}
    <span class="guard">
      {t.onlyIf}
      <code>{step.if.left}</code>
      {GUARD_TEXT[step.if.op] ?? step.if.op}
      {#if step.if.right}<code>{step.if.right}</code>{/if}
    </span>
  {/if}
  {#if problems.length}
    <span class="problem">{problems[0].path ? `${problems[0].path}: ` : ""}{problems[0].message}</span>
  {/if}
  {#snippet actions()}
    <DropdownMenu label={t.stepMenu(index + 1)} placement="bottom-end">
      {#snippet trigger(props)}
        <button {...props} type="button" class="more" aria-label={t.stepMenu(index + 1)}><Icon name="more" size={18} strokeWidth={3} /></button>
      {/snippet}
      <MenuItem onSelect={() => studio.openPalette(index)}>{t.insertAfter}</MenuItem>
      <MenuItem onSelect={() => studio.duplicateStep(index)}>{t.duplicate}</MenuItem>
      <MenuItem disabled={index === 0} onSelect={() => studio.moveStep(index, index - 1)}>{t.moveUp}</MenuItem>
      <MenuItem disabled={index === studio.steps.length - 1} onSelect={() => studio.moveStep(index, index + 1)}>{t.moveDown}</MenuItem>
      <MenuSeparator />
      <MenuItem variant="danger" onSelect={() => studio.removeStep(index)}>{t.remove}</MenuItem>
    </DropdownMenu>
  {/snippet}
</FlowNode>

<style>
  .guard {
    align-self: flex-start;
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3125rem;
    margin-top: 0.25rem;
    padding: 0.1875rem 0.5rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-warning));
    background: rgb(var(--ta-warning) / 0.1);
    border: 1px solid rgb(var(--ta-warning) / 0.35);
    border-radius: var(--ta-radius-sm);
  }
  .guard code {
    color: rgb(var(--ta-text));
  }
  .problem {
    font-size: 0.8125rem;
    color: rgb(var(--ta-danger));
  }
  .more {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .more:hover {
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .more {
      width: 2.75rem;
      height: 2.75rem;
    }
  }
</style>
