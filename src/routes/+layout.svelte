<script lang="ts">
  // Kitsuden's fonts.md, product panels opened to users: Inter Tight, Inter, JetBrains Mono.
  // Self-hosted, variable, normal style only; the first screen's two latin files are preloaded.
  import "@fontsource-variable/inter";
  import "@fontsource-variable/inter-tight";
  import "@fontsource-variable/jetbrains-mono";
  import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
  import interTightLatin from "@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2?url";
  import "tallao/tokens.css";
  import "tallao/base.css";
  import "#lib/ktg/neon.css";

  import { Button, es, setLabels, Spinner, Toaster } from "tallao";

  import { httpDcApi } from "#lib/dc/api.ts";
  import { demoDcApi } from "#lib/dc/demo.ts";
  import { Ktg, provideKtg } from "#lib/ktg/app.svelte.ts";
  import Login from "#lib/ktg/Login.svelte";
  import Logo from "#lib/ktg/Logo.svelte";

  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  // tallao's own words (close, search, move up…) follow the app's language.
  // svelte-ignore state_referenced_locally
  if (data.locale === "es") setLabels(es);

  // svelte-ignore state_referenced_locally
  const app = new Ktg(data.mode === "live" ? httpDcApi(`${__KTG_BASE__}/api/dc`) : demoDcApi(), data.locale, __KTG_BASE__);
  provideKtg(app);
  app.start();
  const t = app.t;
</script>

<svelte:head>
  <title>KTG Bot</title>
  <link rel="preload" href={interLatin} as="font" type="font/woff2" crossorigin="anonymous" />
  <link rel="preload" href={interTightLatin} as="font" type="font/woff2" crossorigin="anonymous" />
  <meta name="description" content={t.tagline} />
</svelte:head>

{#if app.load.kind === "ready"}
  {@render children()}
{:else if app.load.kind === "signin"}
  <Login onSignedIn={() => app.start()} />
{:else}
  <main class="gate">
    <Logo size={64} glow />
    {#if app.load.kind === "loading"}
      <p class="k-readout"><Spinner size="sm" /> {t.loading}</p>
    {:else}
      <h1>{t.loadFailed}</h1>
      <p>{app.load.message}</p>
      <Button variant="primary" onclick={() => app.start()}>{t.retry}</Button>
    {/if}
  </main>
{/if}
<Toaster />

<style>
  .gate {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 2rem;
    text-align: center;
  }
  .gate h1 {
    font-size: 1.375rem;
    max-width: 32ch;
  }
  .gate p {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
</style>
