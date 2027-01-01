<!--
  An error outside the app, 404 first: the status, a short line and the way back. It needs nothing
  from the app (no session, no server list), so it also serves an address that matches no page.
-->
<script lang="ts">
  import { page } from "$app/state";
  import { Button } from "tallao";

  import { DEFAULT_LOCALE, isLocale } from "#lib/i18n.ts";

  import { SITE_COPY } from "./copy.ts";

  // The layout's data may be missing when the error is the layout's own.
  const t = $derived(SITE_COPY[isLocale(page.data.locale) ? page.data.locale : DEFAULT_LOCALE].error);
</script>

<svelte:head>
  <title>{page.status} · KTG Bot</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<div class="error">
  <p class="status k-readout">{page.status}</p>
  <h1>{page.status === 404 ? t.notFound : t.failed}</h1>
  <Button variant="primary" href={`${__KTG_BASE__}/`}>{t.home}</Button>
</div>

<style>
  .error {
    min-height: 60dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 3rem 1.5rem;
    text-align: center;
  }
  .status {
    margin: 0;
    font-size: 3.5rem;
    line-height: 1;
    color: rgb(var(--ta-accent));
  }
  h1 {
    font-size: 1.375rem;
    max-width: 32ch;
  }
</style>
