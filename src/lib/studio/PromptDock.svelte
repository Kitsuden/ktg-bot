<!--
  The dock under the canvas: talk to the server's agent (`POST /blueprints/generate`, checked and
  corrected against the schema before it comes back).
  - With a bot open, the agent edits that bot (`base`): the canvas shows the edit marked (new,
    changed, removed) and this dock asks to keep or discard it; a kept edit can still be undone.
  - With nothing open yet, it drafts a bot to replace or add.
  Its work never lands by itself. Violet marks everything the AI wrote.
-->
<script lang="ts">
  import { Button, PromptInput, SuggestionChips, Thinking, ThinkingOrb } from "tallao";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);
  let prompt = $state("");

  const draft = $derived(studio.draft);
  const counts = $derived(draft?.definition ? t.draftCounts(draft.definition.commands?.length ?? 0, draft.definition.triggers?.length ?? 0) : "");
  const editing = $derived(studio.entries.length > 0);
  const changes = $derived(studio.changes);
</script>

<section class="dock" aria-label={editing ? t.askChange : t.describe}>
  {#if studio.generating}
    <div class="status"><ThinkingOrb state="thinking" size={40} dots={220} aria-hidden="true" /><Thinking running summary={editing ? t.editing : t.generating} /></div>
  {:else if studio.review && changes}
    <div class="draft review" role="status">
      <p>
        <strong>{t.review.title}</strong>
        <span>{t.review.summary(changes.added, changes.changed, changes.removed)}</span>
        {#if changes.removedParts.length}<span>· {t.review.removedParts(changes.removedParts.map((e) => e.title).join(", "))}</span>{/if}
      </p>
      <div class="draft-actions">
        <Button variant="primary" size="sm" onclick={() => studio.keepReview()}>{t.review.keep}</Button>
        <Button variant="ghost" size="sm" onclick={() => studio.discardReview()}>{t.review.discard}</Button>
      </div>
    </div>
  {:else if studio.kept}
    <div class="draft kept" role="status">
      <p><strong>{t.review.kept}</strong></p>
      <Button variant="ghost" size="sm" onclick={() => studio.undoKept()}>{t.review.undo}</Button>
    </div>
  {:else if draft}
    <div class="draft" class:failed={!draft.definition} role="status">
      {#if draft.definition && !draft.problems.length}
        <p><strong>{t.draftReady}</strong> <span>{counts}</span></p>
        <div class="draft-actions">
          <Button variant="primary" size="sm" onclick={() => studio.applyDraft("merge")}>{t.mergeDraft}</Button>
          <Button variant="outline" size="sm" onclick={() => studio.applyDraft("replace")}>{t.replaceDraft}</Button>
          <Button variant="ghost" size="sm" onclick={() => (studio.draft = null)}>{t.discard}</Button>
        </div>
      {:else}
        <p><strong>{t.generateFailed}</strong> <span>{draft.problems[0]?.message}</span></p>
        <Button variant="ghost" size="sm" onclick={() => (studio.draft = null)}>{t.discard}</Button>
      {/if}
    </div>
  {:else if !prompt}
    <SuggestionChips suggestions={editing ? t.askChangeSuggestions : t.suggestions} onSelect={(s) => (prompt = s)} label={editing ? t.askChange : t.describe} />
  {/if}

  <PromptInput
    bind:value={prompt}
    placeholder={editing ? t.askChangePlaceholder : t.describePlaceholder}
    ariaLabel={editing ? t.askChange : t.describe}
    sendLabel={t.generate}
    loading={studio.generating}
    disabled={studio.generating || !!studio.review}
    onSend={(text) => {
      studio.generate(text);
      prompt = "";
    }}
  />
</section>

<style>
  .dock {
    grid-area: dock;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem 1rem 0.875rem;
    border-top: 1px solid rgb(var(--ta-border));
    background: var(--k-float-bg, rgb(var(--ta-surface) / 0.85));
    -webkit-backdrop-filter: var(--k-float-blur, blur(10px));
    backdrop-filter: var(--k-float-blur, blur(10px));
  }
  /* The prompt is the AI's door: its focus ring is violet, the colour of what the AI writes. */
  .dock :global(.ta-prompt:focus-within) {
    border-color: rgb(var(--ta-accent-2));
    box-shadow: 0 0 0 3px rgb(var(--ta-accent-2) / 0.18);
  }
  .status {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    color: rgb(var(--ta-accent-2));
  }
  .draft {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    padding: 0.5rem 0.75rem;
    background: rgb(var(--ta-accent-2) / 0.1);
    border: 1px solid rgb(var(--ta-accent-2) / 0.45);
    border-radius: var(--ta-radius);
  }
  .draft p {
    margin: 0;
    font-size: 0.9375rem;
  }
  .draft strong {
    color: rgb(var(--ta-accent-2));
  }
  .draft span {
    color: rgb(var(--ta-text-dim));
  }
  .draft.kept {
    background: rgb(var(--ta-success) / 0.08);
    border-color: rgb(var(--ta-success) / 0.4);
  }
  .draft.kept strong {
    color: rgb(var(--ta-success));
  }
  .draft.failed {
    background: rgb(var(--ta-danger) / 0.08);
    border-color: rgb(var(--ta-danger) / 0.4);
  }
  .draft.failed strong {
    color: rgb(var(--ta-danger));
  }
  @media (max-width: 760px) {
    .dock :global(.ta-chips) {
      display: none;
    }
  }
  /* A short window (a 640 px laptop) keeps the canvas: the ideas show only while you type here. */
  @media (max-height: 760px) {
    .dock {
      gap: 0.375rem;
      padding: 0.5rem 1rem 0.625rem;
    }
    .dock:not(:focus-within) :global(.ta-chips) {
      display: none;
    }
  }
  .draft-actions {
    display: flex;
    gap: 0.375rem;
  }
</style>
