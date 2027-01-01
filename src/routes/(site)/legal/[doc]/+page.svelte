<!--
  The terms of service or the privacy policy: one column of text, its date, and a notice on top
  when the deployment has not said who runs it.
-->
<script lang="ts">
  import Blocks from "#lib/site/Blocks.svelte";
  import { longDate, SITE_COPY } from "#lib/site/copy.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const t = $derived(SITE_COPY[data.locale]);
  const title = $derived(`${data.doc.title} · KTG Bot`);
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={data.doc.lead} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={data.doc.lead} />
</svelte:head>

<article>
  <header>
    <h1>{data.doc.title}</h1>
    <p class="lead">{data.doc.lead}</p>
    <p class="date">{t.legal.updated(longDate(data.updated, data.locale))}</p>
  </header>

  {#if data.incomplete}
    <p class="missing" role="note">{t.legal.operatorMissing}</p>
  {/if}

  <Blocks sections={data.doc.sections} />
</article>

<style>
  article {
    max-width: 46rem;
    margin: 0 auto;
    padding: clamp(2rem, 5vw, 3.5rem) clamp(1rem, 4vw, 2.5rem) 0;
  }
  h1 {
    font-size: clamp(1.875rem, 4.5vw, 2.75rem);
    line-height: 1.1;
    letter-spacing: -0.025em;
    text-wrap: balance;
  }
  p {
    margin: 0;
  }
  .lead {
    margin-top: 0.75rem;
    font-size: 1.125rem;
    line-height: 1.55;
    color: rgb(var(--ta-text-dim));
  }
  .date {
    margin-top: 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-subtle));
  }
  .missing {
    margin-top: 1.5rem;
    padding: 0.875rem 1rem;
    border: 1px solid rgb(var(--ta-warning) / 0.5);
    border-radius: 0.625rem;
    background: rgb(var(--ta-warning) / 0.08);
    color: rgb(var(--ta-text));
    line-height: 1.5;
  }
</style>
