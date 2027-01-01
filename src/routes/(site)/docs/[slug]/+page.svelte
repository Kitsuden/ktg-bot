<!--
  One page of the docs: the index of pages on the left (above, on a phone), the page on the right.

    ┌ In these docs ┐  Getting started
    │ ▸ Start       │  lead …
    │   Discord app │  1. Sign in
    │   Self-host   │  …
    │   Modules     │
    │   Commands    │  ‹ Previous            Next ›
    └ FAQ ──────────┘
-->
<script lang="ts">
  import { Icon } from "tallao";

  import Blocks from "#lib/site/Blocks.svelte";
  import { SITE_COPY } from "#lib/site/copy.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const t = $derived(SITE_COPY[data.locale]);
  const base = __KTG_BASE__;
  const title = $derived(`${data.doc.title} · ${t.docs.title} · KTG Bot`);
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" content={data.doc.lead} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={data.doc.lead} />
</svelte:head>

<div class="wrap">
  <nav class="index" aria-label={t.docs.index}>
    <p>{t.docs.index}</p>
    <ul>
      {#each data.index as item (item.slug)}
        <li><a href={`${base}/docs/${item.slug}`} aria-current={item.slug === data.slug ? "page" : undefined}>{item.title}</a></li>
      {/each}
    </ul>
  </nav>

  <article>
    <header>
      <h1>{data.doc.title}</h1>
      <p class="lead">{data.doc.lead}</p>
    </header>

    <Blocks sections={data.doc.sections} />

    {#if data.groups}
      {#each data.groups as group (group.id)}
        <section class="group">
          <h2><Icon name={group.icon} size={18} />{t.home.groups[group.id].title}<span>{t.docs.modulesIn(group.modules.length)}</span></h2>
          <dl>
            {#each group.modules as m (m.id)}
              <div>
                <dt>{m.name}</dt>
                <dd>{m.description}</dd>
              </div>
            {/each}
          </dl>
        </section>
      {/each}
    {/if}

    <nav class="pager" aria-label={t.docs.title}>
      {#if data.previous}
        <a class="prev" href={`${base}/docs/${data.previous.slug}`}><span>{t.docs.previous}</span>{data.previous.title}</a>
      {/if}
      {#if data.next}
        <a class="next" href={`${base}/docs/${data.next.slug}`}><span>{t.docs.next}</span>{data.next.title}</a>
      {/if}
    </nav>
  </article>
</div>

<style>
  .wrap {
    display: grid;
    grid-template-columns: 14rem minmax(0, 46rem);
    gap: 2rem clamp(2rem, 5vw, 4rem);
    max-width: 72rem;
    margin: 0 auto;
    padding: clamp(2rem, 5vw, 3.5rem) clamp(1rem, 4vw, 2.5rem) 0;
  }
  .index {
    position: sticky;
    top: calc(var(--k-top) + 1.5rem);
    align-self: start;
  }
  .index p {
    margin: 0 0 0.5rem;
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: rgb(var(--ta-subtle));
  }
  .index ul {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .index a {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0.25rem 0.75rem;
    border-left: 2px solid rgb(var(--ta-border));
    color: rgb(var(--ta-text-dim));
    font-size: 0.9375rem;
    line-height: 1.3;
    text-decoration: none;
  }
  .index a:hover {
    color: rgb(var(--ta-text));
  }
  .index a[aria-current] {
    border-left-color: rgb(var(--ta-accent));
    color: rgb(var(--ta-text));
    font-weight: 500;
  }

  article {
    min-width: 0;
  }
  h1 {
    font-size: clamp(1.875rem, 4.5vw, 2.75rem);
    line-height: 1.1;
    letter-spacing: -0.025em;
    text-wrap: balance;
  }
  .lead {
    margin: 0.75rem 0 0;
    font-size: 1.125rem;
    line-height: 1.55;
    color: rgb(var(--ta-text-dim));
  }

  .group {
    margin-top: 2.25rem;
  }
  .group h2 {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-size: 1.25rem;
  }
  .group h2 :global(svg) {
    color: rgb(var(--ta-accent));
  }
  .group h2 span {
    margin-left: auto;
    font-family: var(--ta-font-sans);
    font-size: 0.8125rem;
    font-weight: 400;
    letter-spacing: 0;
    color: rgb(var(--ta-subtle));
  }
  dl {
    display: grid;
    margin: 0.875rem 0 0;
    border-top: 1px solid rgb(var(--ta-border));
  }
  dl div {
    display: grid;
    grid-template-columns: minmax(8rem, 12rem) 1fr;
    gap: 0.25rem 1.25rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid rgb(var(--ta-border) / 0.6);
  }
  dt {
    font-weight: 600;
    color: rgb(var(--ta-text));
  }
  dd {
    margin: 0;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }

  .pager {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-top: 3rem;
  }
  .pager a {
    display: grid;
    gap: 0.25rem;
    padding: 0.875rem 1rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: 0.75rem;
    color: rgb(var(--ta-text));
    font-weight: 500;
    text-decoration: none;
  }
  .pager a:hover {
    border-color: rgb(var(--ta-accent) / 0.6);
  }
  .pager span {
    font-size: 0.8125rem;
    font-weight: 400;
    color: rgb(var(--ta-subtle));
  }
  .pager .next {
    grid-column: 2;
    text-align: right;
  }

  @media (max-width: 820px) {
    .wrap {
      grid-template-columns: minmax(0, 1fr);
    }
    .index {
      position: static;
    }
    .index ul {
      grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    }
  }
  @media (max-width: 520px) {
    dl div {
      grid-template-columns: 1fr;
    }
  }
</style>
