<!--
  The three languages as links to this same page with `?lang=`: the server keeps the choice in a
  cookie (hooks.server.ts), so it holds on every page after. A full load, because the page's words
  are chosen once, when it is rendered.
-->
<script lang="ts">
  import { page } from "$app/state";

  import { LOCALE_NAMES, LOCALES, type Locale } from "#lib/i18n.ts";

  let { locale, label }: { locale: Locale; label: string } = $props();

  const hrefOf = (to: Locale) => {
    const query = new URLSearchParams(page.url.search);
    query.set("lang", to);
    return `${page.url.pathname}?${query}`;
  };
</script>

<nav class="langs" aria-label={label}>
  {#each LOCALES as code (code)}
    <a href={hrefOf(code)} hreflang={code} lang={code} aria-current={code === locale ? "true" : undefined} data-sveltekit-reload>{LOCALE_NAMES[code]}</a>
  {/each}
</nav>

<style>
  .langs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border: 1px solid transparent;
    border-radius: 999px;
    color: rgb(var(--ta-text-dim));
    font-size: 0.875rem;
    text-decoration: none;
  }
  a:hover {
    color: rgb(var(--ta-text));
    border-color: rgb(var(--ta-border));
  }
  a[aria-current] {
    color: rgb(var(--ta-text));
    border-color: rgb(var(--ta-accent) / 0.6);
    background: rgb(var(--ta-accent) / 0.08);
  }
</style>
