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
  import "#lib/ktg/surface.css";

  import { onNavigate } from "$app/navigation";
  import { Button, es, setLabels, Spinner, Toaster } from "tallao";

  import { httpDcApi } from "#lib/dc/api.ts";
  import { authApi, demoAuthApi } from "#lib/dc/auth.ts";
  import { demoDcApi } from "#lib/dc/demo.ts";
  import { Ktg, provideKtg } from "#lib/ktg/app.svelte.ts";
  import { fx, inGuild } from "#lib/ktg/fx.svelte.ts";
  import Login from "#lib/ktg/Login.svelte";
  import Logo from "#lib/ktg/Logo.svelte";

  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  // tallao's own words (close, search, move up…) follow the app's language.
  // svelte-ignore state_referenced_locally
  if (data.locale === "es") setLabels(es);

  // The mode and language are fixed for the page's life.
  // svelte-ignore state_referenced_locally
  const { mode, locale } = data;
  const live = mode === "live";
  // A 401 while working brings the sign-in back over the page (Ktg.expired).
  const app: Ktg = new Ktg(
    live ? httpDcApi(`${__KTG_BASE__}/api/dc`, fetch, () => app.expired()) : demoDcApi(),
    live ? authApi(__KTG_BASE__) : demoAuthApi(),
    locale,
    __KTG_BASE__,
  );
  provideKtg(app);
  app.start();
  const t = app.t;

  // Between pages, a same-document View Transition: the page cross-fades while the frame stays
  // (surface.css names the page `k-page`). Skipped without support, with reduced motion, and
  // when only the query changes.
  // Between server pages with every effect on, the server layout flies the page instead.
  onNavigate((navigation) => {
    if (!document.startViewTransition || fx.level === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (navigation.from?.url.pathname === navigation.to?.url.pathname) return;
    if (fx.ambient && inGuild(navigation.from?.route.id) && inGuild(navigation.to?.route.id)) return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });
</script>

<svelte:head>
  <title>KTG Bot</title>
  <link rel="preload" href={interLatin} as="font" type="font/woff2" crossorigin="anonymous" />
  <link rel="preload" href={interTightLatin} as="font" type="font/woff2" crossorigin="anonymous" />
  <meta name="description" content={t.tagline} />
</svelte:head>

<!-- When the session ends while working, the page stays under the sign-in, so nothing typed is lost. -->
{#if app.load.kind === "ready" || app.sessionEnded}
  <div class="app" inert={app.load.kind !== "ready"}>{@render children()}</div>
{/if}
{#if app.load.kind === "signin"}
  {#if app.sessionEnded}
    <div class="reauth" role="dialog" aria-modal="true" aria-label={t.login.title}>
      <Login onSignedIn={() => app.start()} />
    </div>
  {:else}
    <Login onSignedIn={() => app.start()} />
  {/if}
{:else if app.load.kind !== "ready" && !app.sessionEnded}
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
  .app {
    display: contents;
  }
  .reauth {
    position: fixed;
    inset: 0;
    z-index: 100;
    overflow: auto;
  }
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
