<!--
  The body of a docs or legal page: its sections, each a heading and blocks (paragraphs, numbered
  steps, lists, a command to copy, a note).
-->
<script lang="ts">
  import type { DocSection } from "./docs.ts";
  import Inline from "./Inline.svelte";

  let { sections }: { sections: DocSection[] } = $props();
</script>

{#each sections as section (section.heading)}
  <section class="section">
    <h2>{section.heading}</h2>
    {#each section.blocks as block, i (i)}
      {#if "p" in block}
        <p><Inline text={block.p} /></p>
      {:else if "steps" in block}
        <ol>
          {#each block.steps as step, n (n)}<li><Inline text={step} /></li>{/each}
        </ol>
      {:else if "list" in block}
        <ul>
          {#each block.list as item, n (n)}<li><Inline text={item} /></li>{/each}
        </ul>
      {:else if "code" in block}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex: a long command scrolls sideways, also with the keyboard -->
        <pre tabindex="0"><code>{block.code}</code></pre>
      {:else}
        <p class="note"><Inline text={block.note} /></p>
      {/if}
    {/each}
  </section>
{/each}

<style>
  .section {
    display: grid;
    gap: 0.875rem;
    margin-top: 2.25rem;
  }
  h2 {
    font-size: 1.25rem;
    line-height: 1.3;
  }
  p,
  ol,
  ul {
    margin: 0;
    line-height: 1.65;
    color: rgb(var(--ta-text-dim));
  }
  ol,
  ul {
    display: grid;
    gap: 0.5rem;
    padding-left: 1.35rem;
  }
  li::marker {
    color: rgb(var(--ta-accent));
    font-family: var(--k-font-display);
    font-weight: 600;
  }
  pre {
    margin: 0;
    padding: 0.875rem 1rem;
    overflow-x: auto;
    border: 1px solid rgb(var(--ta-border));
    border-radius: 0.625rem;
    background: rgb(var(--ta-bg) / 0.7);
    color: rgb(var(--ta-text));
    font-size: 0.875rem;
    line-height: 1.5;
  }
  .section :global(code) {
    color: rgb(var(--ta-text));
  }
  .section :global(p code),
  .section :global(li code) {
    padding: 0.1em 0.35em;
    border-radius: 0.3rem;
    background: rgb(var(--ta-elevated));
    overflow-wrap: anywhere;
  }
  .section :global(a) {
    color: rgb(var(--ta-accent));
    text-underline-offset: 3px;
    overflow-wrap: anywhere;
  }
  .note {
    padding: 0.75rem 1rem;
    border-left: 3px solid rgb(var(--ta-accent-2));
    border-radius: 0 0.5rem 0.5rem 0;
    background: rgb(var(--ta-accent-2) / 0.08);
    color: rgb(var(--ta-text));
  }
</style>
