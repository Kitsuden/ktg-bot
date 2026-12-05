<!--
  The last dry run, step by step: each step with what happened (ran, skipped by its condition,
  stopped the run, not reached), the values it set, and how many messages the bot had said by
  then. Previous and Next walk the run; the circuit lights the step and the preview shows the
  messages up to it.
-->
<script lang="ts">
  import { Button, DiffView, Icon, TaskList, type TaskItem, type TaskStatus } from "tallao";

  import { summarize } from "#lib/dc/model.ts";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);
  const sim = $derived(studio.sim);
  const trace = $derived(sim?.trace ?? []);

  const STATUS: Record<string, TaskStatus> = { ran: "done", skipped: "skipped", stopped: "stopped" };

  /** Every step of the part: those the run reached, then those it never got to. */
  const tasks = $derived.by((): TaskItem[] =>
    studio.steps.map((step, i) => {
      const line = trace.find((l) => l.index === i);
      const info = studio.byDo.get(step.do);
      return {
        id: String(i),
        title: `${i + 1}. ${info?.label ?? step.do}`,
        status: line ? STATUS[line.outcome] : "pending",
        meta: line?.vars?.length ? t.replay.valueCount(line.vars.length) : undefined,
        detail: line ? (line.note || summarize(step, info, studio.words)) : t.notReached,
      };
    })
  );
  const position = $derived(studio.replay);
  const current = $derived(position == null ? undefined : String(trace[position]?.index));
  const at = $derived(position == null ? null : trace[position]);

  const show = (v: unknown) => (typeof v === "object" && v !== null ? JSON.stringify(v) : undefined);
</script>

<section class="trace" aria-label={t.replay.title}>
  {#if !sim}
    <p class="hint">{t.replay.empty}</p>
  {:else}
    <div class="controls">
      <Button size="icon" variant="outline" ariaLabel={t.replay.prev} disabled={position === 0 || !trace.length} onclick={() => studio.replayTo(position == null ? trace.length - 1 : position - 1)}>
        <Icon name="chevron-left" size={16} />
      </Button>
      <span class="where k-readout" aria-live="polite">{position == null ? t.replay.whole : t.replay.at(position + 1, trace.length)}</span>
      <Button size="icon" variant="outline" ariaLabel={t.replay.next} disabled={!trace.length || (position != null && position >= trace.length - 1)} onclick={() => studio.replayTo(position == null ? 0 : position + 1)}>
        <Icon name="chevron-right" size={16} />
      </Button>
      {#if position != null}
        <Button size="sm" variant="ghost" onclick={() => studio.replayTo(null)}>{t.replay.whole}</Button>
      {/if}
    </div>

    <TaskList {tasks} {current} label={t.replay.title} labels={{ done: t.ran, skipped: t.skipped, stopped: t.stopped, pending: t.notReached }} expanded={current ? [current] : []}>
      {#snippet details(task)}
        {@const line = trace.find((l) => String(l.index) === task.id)}
        <p class="note">{task.detail}</p>
        {#if line?.output}<blockquote class="out"><span>{t.replay.output}</span>{line.output}</blockquote>{/if}
        {#if line?.vars?.length}
          <DiffView changes={line.vars.map((v) => ({ field: v.name, label: `var.${v.name}`, before: v.before, after: v.after }))} compact format={(v) => show(v)} ariaLabel={t.replay.values} />
        {:else if line}
          <p class="quiet">{t.replay.noValues}</p>
        {/if}
        {#if line?.said != null}<p class="quiet">{t.replay.said(line.said)}</p>{/if}
        {#if line}
          <Button size="sm" variant="ghost" onclick={() => studio.replayTo(trace.indexOf(line))}>{t.replay.here}</Button>
        {/if}
      {/snippet}
    </TaskList>
    {#if at}<span class="st-visually-hidden">{at.note}</span>{/if}
  {/if}
</section>

<style>
  .trace {
    display: grid;
    gap: 0.75rem;
  }
  .hint,
  .quiet {
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
  .quiet {
    font-size: 0.75rem;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .where {
    min-width: 7.5rem;
    text-align: center;
    font-size: 0.875rem;
  }
  .out {
    margin: 0 0 0.5rem;
    padding: 0.5rem 0.75rem;
    border-left: 2px solid rgb(var(--ta-accent));
    background: rgb(var(--ta-surface) / 0.6);
    color: rgb(var(--ta-text));
    font-size: 0.875rem;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .out span {
    display: block;
    margin-bottom: 0.125rem;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .note {
    margin: 0 0 0.375rem;
    color: rgb(var(--ta-text));
  }
</style>
