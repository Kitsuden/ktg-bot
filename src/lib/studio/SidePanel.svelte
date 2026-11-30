<!--
  The right side: what members will see (Preview), or the settings of what is selected (Inspect).
  Picking a step on the canvas opens Inspect; a run opens Preview.
-->
<script lang="ts">
  import { Tabs } from "tallao";

  import DiscordPreview from "./DiscordPreview.svelte";
  import EntryInspector from "./EntryInspector.svelte";
  import StepInspector from "./StepInspector.svelte";
  import TracePanel from "./TracePanel.svelte";
  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);
</script>

<aside class="side" aria-label={`${t.preview} / ${t.inspector}`}>
  <Tabs
    items={[
      { id: "preview", label: t.preview },
      { id: "inspect", label: t.inspector },
      { id: "trace", label: t.replay.tab },
    ]}
    bind:value={studio.side}
    ariaLabel={`${t.preview} / ${t.inspector}`}
  >
    {#snippet children(id)}
      <div class="pane">
        {#if id === "preview"}
          <DiscordPreview {studio} />
        {:else if id === "trace"}
          <TracePanel {studio} />
        {:else if studio.entry && studio.stepIndex != null && studio.step}
          {#key `${studio.entry.key}:${studio.stepIndex}:${studio.rev}`}
            <StepInspector {studio} index={studio.stepIndex} step={studio.step} entry={studio.byDo.get(studio.step.do)} />
          {/key}
        {:else if studio.entry}
          <EntryInspector {studio} />
        {:else}
          <p class="hint">{t.noSelection}</p>
        {/if}
      </div>
    {/snippet}
  </Tabs>
</aside>

<style>
  .side {
    grid-area: side;
    min-width: 0;
    overflow-y: auto;
    padding: 0.5rem 1rem 1.5rem;
    border-left: 1px solid rgb(var(--ta-border));
    background: rgb(var(--ta-surface) / 0.5);
  }
  .pane {
    padding-top: 1rem;
  }
  .hint {
    color: rgb(var(--ta-text-dim));
  }
</style>
