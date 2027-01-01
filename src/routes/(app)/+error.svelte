<!--
  Any error under the app, 404 first: the status, a short line and the way home. Behind them, with
  every effect on (fx.ambient), tallao's AsciiWake turns a cube in glyphs; otherwise a still one.
-->
<script lang="ts">
  import { page } from "$app/state";
  import { AsciiWake, Button } from "tallao";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { fx } from "#lib/ktg/fx.svelte.ts";

  const app = useKtg();
  const t = app.t;

  const notFound = $derived(page.status === 404);
</script>

<svelte:head>
  <title>{page.status} · KTG Bot</title>
</svelte:head>

<main class="error">
  {#if fx.ambient}
    <AsciiWake class="wake" shape="cube" glyphs="classic" />
  {:else}
    <pre class="still" aria-hidden="true">{`    +------+
   /|     /|
  +------+ |
  | +----|-+
  |/     |/
  +------+`}</pre>
  {/if}
  <p class="status k-readout">{page.status}</p>
  <h1>{notFound ? t.errorPage.notFound : t.errorPage.failed}</h1>
  <Button variant="primary" href={app.href("", null)}>{t.errorPage.home}</Button>
</main>

<style>
  .error {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 2rem;
    text-align: center;
  }
  .error :global(.wake) {
    width: min(28rem, 90vw);
    height: 16rem;
  }
  .still {
    margin: 0;
    font-family: var(--ta-font-mono, ui-monospace, monospace);
    font-size: 1rem;
    line-height: 1.15;
    color: rgb(var(--ta-accent));
    text-align: left;
  }
  .status {
    margin: 0;
    font-size: 3rem;
    line-height: 1;
    font-variant-numeric: tabular-nums;
    color: rgb(var(--ta-accent));
  }
  h1 {
    margin: 0;
    font-size: 1.375rem;
    max-width: 32ch;
  }
</style>
