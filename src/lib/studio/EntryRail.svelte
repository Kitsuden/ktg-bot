<!--
  The rail: every place the bot starts doing something, grouped the way a server owner thinks of
  them (what members type, what they press, what they fill in, what happens by itself). Each row is
  a button that puts that entry on the canvas; the problem dot comes from the server's check.
-->
<script lang="ts">
  import { Icon } from "tallao";

  import type { Entry, Section } from "#lib/dc/model.ts";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);

  const SECTIONS: Section[] = ["commands", "panels", "modals", "triggers"];
  const grouped = $derived(Object.fromEntries(SECTIONS.map((s) => [s, studio.entries.filter((e) => e.section === s)])) as Record<Section, Entry[]>);
</script>

<nav class="rail" aria-label={t.blueprints}>
  {#each SECTIONS as section (section)}
    <section>
      <header>
        <h2>{t.sections[section]}</h2>
        <button type="button" class="add" aria-label={t.addTo[section]} title={t.addTo[section]} onclick={() => studio.addPart(section)}>
          <Icon name="plus" size={15} />
        </button>
      </header>
      {#if grouped[section].length}
        <ul>
          {#each grouped[section] as e (e.key)}
            <li>
              <button
                type="button"
                class="entry"
                class:current={studio.entry?.key === e.key}
                aria-current={studio.entry?.key === e.key ? "true" : undefined}
                onclick={() => studio.select(e.key)}
              >
                <span class="title" class:st-code={e.section === "commands"}>{e.title}</span>
                {#if e.section === "panels" && e.code}<span class="where st-code">{e.code}</span>{/if}
                <span class="meta">
                  {#if studio.changes?.parts.get(e.key)}
                    {@const change = studio.changes.parts.get(e.key)!}
                    <span class="change change--{change}" title={t.review[change]}><span class="st-visually-hidden">{t.review[change]}</span></span>
                  {/if}
                  {#if e.problems}<span class="bad" aria-label={t.problems(e.problems)}></span>{/if}
                  {e.steps.length}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{t.emptySection[section]}</p>
      {/if}
    </section>
  {/each}
</nav>

<style>
  .change {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: rgb(var(--ta-warning));
    box-shadow: 0 0 6px rgb(var(--ta-warning) / 0.7);
  }
  .change--added {
    background: rgb(var(--ta-success));
    box-shadow: 0 0 6px rgb(var(--ta-success) / 0.7);
  }
  .rail {
    grid-area: rail;
    overflow-y: auto;
    padding: 0.75rem 0.625rem 1.5rem;
    border-right: 1px solid rgb(var(--ta-border));
    background: rgb(var(--ta-surface) / 0.5);
  }
  section + section {
    margin-top: 1.125rem;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0.25rem 0 0.5rem;
    margin-bottom: 0.25rem;
  }
  h2 {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
  }
  .add {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: 1px solid transparent;
    border-radius: var(--ta-radius-sm);
    cursor: pointer;
  }
  .add:hover {
    color: rgb(var(--ta-text));
    border-color: rgb(var(--ta-border));
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .entry {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 0.5rem;
    width: 100%;
    min-height: 2.25rem;
    padding: 0.375rem 0.5rem 0.375rem 0.75rem;
    font: inherit;
    font-size: 0.875rem;
    text-align: left;
    color: rgb(var(--ta-text));
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .entry:hover {
    background: rgb(var(--ta-elevated) / 0.7);
  }
  .entry.current {
    background: rgb(var(--ta-accent) / 0.1);
  }
  /* The selected entry is wired to the canvas: a short live line on its left edge. */
  .entry.current::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0.5rem;
    bottom: 0.5rem;
    width: 2px;
    border-radius: 2px;
    background: rgb(var(--ta-accent));
    box-shadow: 0 0 10px rgb(var(--ta-accent) / 0.9);
  }
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .where {
    grid-column: 1;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .meta {
    grid-row: 1;
    grid-column: 2;
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    color: rgb(var(--ta-text-dim));
  }
  .bad {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: rgb(var(--ta-danger));
  }
  .empty {
    margin: 0.125rem 0 0;
    padding: 0.25rem 0.75rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
</style>
