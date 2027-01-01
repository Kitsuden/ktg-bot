<!--
  The frame of the public pages (home, plans, docs, legal): a bar with the mark and the way in, the
  page, and a foot with the legal pages and the language.

    ┌ (mark) KTG Bot        Plans · Docs                    [ Sign in ] ┐
    │ the page                                                          │
    ├ Product · Help · Legal                     Español English Port.  ┤
    └ not affiliated with Discord · runs on Kitsuden                    ┘

  Rendered on the server: these are the pages a search engine and a link preview read.
-->
<script lang="ts">
  import { page } from "$app/state";
  import { Button } from "tallao";

  import { LOCALES } from "#lib/i18n.ts";
  import Logo from "#lib/ktg/Logo.svelte";
  import { SITE_COPY } from "#lib/site/copy.ts";
  import { SOURCE_URL } from "#lib/site/docs.ts";
  import LanguageSwitch from "#lib/site/LanguageSwitch.svelte";

  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  const t = $derived(SITE_COPY[data.locale]);
  const base = __KTG_BASE__;
  const demo = $derived(data.mode === "demo");
  const path = $derived(page.url.pathname.slice(base.length) || "/");
  const current = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`)) ? ("page" as const) : undefined;

  // One address per language for search engines: the page itself is chosen by cookie or browser.
  const canonical = $derived(`${page.url.origin}${page.url.pathname}${page.url.searchParams.has("lang") ? `?lang=${data.locale}` : ""}`);
</script>

<svelte:head>
  <link rel="canonical" href={canonical} />
  {#each LOCALES as code (code)}
    <link rel="alternate" hreflang={code} href={`${page.url.origin}${page.url.pathname}?lang=${code}`} />
  {/each}
  <link rel="alternate" hreflang="x-default" href={`${page.url.origin}${page.url.pathname}`} />
  <meta property="og:site_name" content="KTG Bot" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content={canonical} />
  <meta property="og:image" content={`${page.url.origin}${base}/posters/login-robot-right-1280.webp`} />
  <meta name="twitter:card" content="summary_large_image" />
</svelte:head>

<div class="site">
  <a class="skip" href="#content">{t.skip}</a>
  <header class="top">
    <a class="brand" href={data.site ? `${base}/` : `${base}/docs`} aria-label="KTG Bot">
      <Logo size={30} />
      <span class="word">KTG <b>Bot</b></span>
    </a>
    <nav class="nav" aria-label={t.nav.label}>
      {#if data.site}
        <a href={`${base}/pricing`} aria-current={current("/pricing")}>{t.nav.pricing}</a>
      {/if}
      <a href={`${base}/docs`} aria-current={current("/docs")}>{t.nav.docs}</a>
    </nav>
    <Button variant="primary" size="sm" href={`${base}/login`}>{demo ? t.nav.demo : t.nav.signIn}</Button>
  </header>

  <main id="content" tabindex="-1">
    {@render children()}
  </main>

  <footer class="foot" aria-label={t.footer.label}>
    <div class="cols">
      <div>
        <h2>{t.footer.product}</h2>
        <ul>
          {#if data.site}
            <li><a href={`${base}/`}>{t.nav.home}</a></li>
            <li><a href={`${base}/pricing`}>{t.nav.pricing}</a></li>
          {/if}
          <li><a href={`${base}/login`}>{demo ? t.nav.demo : t.nav.signIn}</a></li>
        </ul>
      </div>
      <div>
        <h2>{t.footer.help}</h2>
        <ul>
          <li><a href={`${base}/docs`}>{t.nav.docs}</a></li>
          <li><a href={SOURCE_URL} rel="noopener noreferrer">{t.footer.source}</a></li>
        </ul>
      </div>
      <div>
        <h2>{t.footer.legal}</h2>
        <ul>
          <li><a href={data.legal.terms}>{t.footer.terms}</a></li>
          <li><a href={data.legal.privacy}>{t.footer.privacy}</a></li>
        </ul>
      </div>
      <div class="lang">
        <h2>{t.footer.language}</h2>
        <LanguageSwitch locale={data.locale} label={t.footer.language} />
      </div>
    </div>
    <p class="small">{t.footer.note} {t.footer.runs}</p>
  </footer>
</div>

<style>
  .site {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr auto;
  }
  .skip {
    position: absolute;
    left: 0.75rem;
    top: -4rem;
    z-index: 20;
    padding: 0.625rem 0.875rem;
    border-radius: 0.5rem;
    background: rgb(var(--ta-accent));
    color: rgb(var(--ta-on-accent));
    font-weight: 600;
  }
  .skip:focus {
    top: 0.75rem;
  }

  .top {
    position: sticky;
    top: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 0.5rem 1.25rem;
    min-height: var(--k-top);
    padding: 0.5rem clamp(1rem, 4vw, 2.5rem);
    border-bottom: 1px solid rgb(var(--ta-border) / 0.7);
    background: rgb(var(--ta-bg) / 0.82);
    -webkit-backdrop-filter: blur(16px) saturate(1.3);
    backdrop-filter: blur(16px) saturate(1.3);
  }
  /* The banner's rule, as under the app's top bar. */
  .top::after {
    content: "";
    position: absolute;
    left: 0;
    right: 0;
    bottom: -1px;
    height: 1px;
    background: var(--k-rule);
    opacity: 0.55;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    min-height: 2.75rem;
    color: rgb(var(--ta-text));
    text-decoration: none;
  }
  .word {
    font-family: var(--k-font-display);
    font-size: 1.125rem;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .word b {
    font-weight: 600;
    color: rgb(var(--ta-accent));
  }
  .nav {
    display: flex;
    gap: 0.25rem;
    margin-left: auto;
  }
  .nav a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.75rem;
    border-radius: 0.5rem;
    color: rgb(var(--ta-text-dim));
    font-size: 0.9375rem;
    text-decoration: none;
  }
  .nav a:hover,
  .nav a[aria-current] {
    color: rgb(var(--ta-text));
  }
  .nav a[aria-current] {
    box-shadow: inset 0 -2px 0 rgb(var(--ta-accent));
    border-radius: 0;
  }

  main {
    min-width: 0;
  }
  main:focus {
    outline: none;
  }

  .foot {
    margin-top: 4rem;
    padding: 2.5rem clamp(1rem, 4vw, 2.5rem) 2rem;
    border-top: 1px solid rgb(var(--ta-border) / 0.7);
    background: rgb(var(--ta-bg) / 0.6);
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 11rem)) 1fr;
    gap: 2rem 1.5rem;
    max-width: 72rem;
    margin: 0 auto;
  }
  .lang {
    justify-self: end;
  }
  .foot h2 {
    margin-bottom: 0.5rem;
    font-family: var(--ta-font-sans);
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: rgb(var(--ta-subtle));
  }
  .foot ul {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .foot li a {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    color: rgb(var(--ta-text-dim));
    font-size: 0.9375rem;
    text-decoration: none;
  }
  .foot li a:hover {
    color: rgb(var(--ta-text));
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .small {
    max-width: 72rem;
    margin: 2rem auto 0;
    color: rgb(var(--ta-subtle));
    font-size: 0.8125rem;
    line-height: 1.5;
  }

  @media (max-width: 720px) {
    .cols {
      grid-template-columns: 1fr 1fr;
    }
    .lang {
      grid-column: 1 / -1;
      justify-self: start;
    }
  }
  @media (max-width: 420px) {
    .top {
      flex-wrap: wrap;
    }
    .nav {
      order: 3;
      width: 100%;
      margin-left: 0;
    }
    .brand {
      margin-right: auto;
    }
  }
</style>
