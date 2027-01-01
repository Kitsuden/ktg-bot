<!--
  The public home, where the deployment serves one (KTG_SITE): what KTG Bot is, what it does in a
  server, how it works, and the way in.

    ┌ picture of the robot, dark ──────────────────────────────────────┐
    │ DISCORD BOT BUILDER                                              │
    │ Your Discord bot, no code.                          (the robot)  │
    │ lead …                                                           │
    │ [ Sign in with Discord ]  [ See the plans ]                      │
    │ 60 free modules · 7 groups · three languages · open source       │
    ├ What it does in your server: seven groups ───────────────────────┤
    ├ How it works: 1 · 2 · 3 ─────────────────────────────────────────┤
    ├ Or ask the agent ──────────────────────┬ Yours if you want ──────┤
    └ Start on the free plan ──────────────────────────────────────────┘

  Only facts: no counts of servers or people, no quotes.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { Button, Icon } from "tallao";

  import { SITE_COPY } from "#lib/site/copy.ts";
  import { INSTALL_COMMAND } from "#lib/site/docs.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const t = $derived(SITE_COPY[data.locale]);
  const h = $derived(t.home);
  const base = __KTG_BASE__;
  const demo = $derived(data.mode === "demo");

  // The demo keeps its account in this browser, where the server cannot see it: someone who is
  // already in goes straight to their servers, as a signed-in person does on a live deployment.
  onMount(() => {
    try {
      if (demo && localStorage.getItem("ktg-demo-account")) void goto(`${base}/servers`, { replace: true });
    } catch {
      // No storage: the home stays.
    }
  });
</script>

<svelte:head>
  <title>{h.title}</title>
  <meta name="description" content={h.description} />
  <meta property="og:title" content={h.title} />
  <meta property="og:description" content={h.description} />
</svelte:head>

<section class="hero">
  <picture class="shot">
    <source type="image/avif" srcset={`${base}/posters/login-robot-right-800.avif 800w, ${base}/posters/login-robot-right-1280.avif 1280w, ${base}/posters/login-robot-right-2000.avif 2000w`} sizes="100vw" />
    <source type="image/webp" srcset={`${base}/posters/login-robot-right-800.webp 800w, ${base}/posters/login-robot-right-1280.webp 1280w, ${base}/posters/login-robot-right-2000.webp 2000w`} sizes="100vw" />
    <img src={`${base}/posters/login-robot-right-1280.webp`} alt="" width="1280" height="720" fetchpriority="high" decoding="async" />
  </picture>
  <div class="hero-in">
    <p class="eyebrow">{h.eyebrow}</p>
    <h1>{h.h1}</h1>
    <p class="lead">{h.lead}</p>
    <div class="actions">
      <Button variant="primary" size="lg" href={`${base}/login`}>{demo ? h.ctaDemo : h.cta}</Button>
      <Button variant="outline" size="lg" href={`${base}/pricing`}>{h.ctaPlans}</Button>
    </div>
    <ul class="facts" aria-label={h.facts.label}>
      <li>{h.facts.modules(data.modules)}</li>
      <li>{h.facts.groups(data.groups.length)}</li>
      <li>{h.facts.languages}</li>
      <li>{h.facts.open}</li>
    </ul>
  </div>
</section>

<div class="wrap">
  <section class="block" aria-labelledby="groups-title">
    <header class="head k-hatch">
      <h2 id="groups-title">{h.groupsTitle}</h2>
      <p>{h.groupsLead}</p>
    </header>
    <ul class="groups">
      {#each data.groups as group (group.id)}
        <li class="group k-cut">
          <span class="glyph" aria-hidden="true"><Icon name={group.icon} size={20} /></span>
          <h3>{h.groups[group.id].title}</h3>
          <p>{h.groups[group.id].body}</p>
          <p class="names">{[...group.names, ...(group.more ? [h.moreModules(group.more)] : [])].join(" · ")}</p>
        </li>
      {/each}
    </ul>
    <p class="after"><a href={`${base}/docs/modules`}>{h.allModules}<Icon name="chevron-right" size={16} /></a></p>
  </section>

  <section class="block" aria-labelledby="how-title">
    <header class="head">
      <h2 id="how-title">{h.howTitle}</h2>
    </header>
    <ol class="how">
      {#each h.how as step, i (step.title)}
        <li>
          <span class="n k-readout" aria-hidden="true">{i + 1}</span>
          <h3>{step.title}</h3>
          <p>{step.body}</p>
        </li>
      {/each}
    </ol>
  </section>

  <div class="pair">
    <section class="panel k-cut agent" aria-labelledby="agent-title">
      <h2 id="agent-title">{h.agentTitle}</h2>
      <p class="ask" aria-hidden="true"><Icon name="sparkle" size={16} />{h.agentSample}</p>
      <p>{h.agentBody}</p>
      <p class="fine">{h.agentNote}</p>
    </section>
    <section class="panel k-cut" aria-labelledby="own-title">
      <h2 id="own-title">{h.ownTitle}</h2>
      <p>{h.ownBody}</p>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex: the command is longer than a phone is wide; it scrolls, also with the keyboard -->
      <pre tabindex="0"><code>{INSTALL_COMMAND}</code></pre>
      <p class="after"><a href={`${base}/docs/self-host`}>{h.ownLink}<Icon name="chevron-right" size={16} /></a></p>
    </section>
  </div>

  <section class="final k-cut" aria-labelledby="final-title">
    <div>
      <h2 id="final-title">{h.finalTitle}</h2>
      <p>{h.finalBody}</p>
    </div>
    <Button variant="primary" size="lg" href={`${base}/login`}>{demo ? h.ctaDemo : h.cta}</Button>
  </section>
</div>

<style>
  /* The picture is dark in either theme (the robot's own near black), so the hero's words keep the
     dark theme's colours, as the sign-in does over the same picture. */
  .hero {
    --ta-text: 236 238 255;
    --ta-text-dim: 196 201 236;
    --ta-border: 70 76 116;
    position: relative;
    isolation: isolate;
    display: grid;
    align-items: center;
    min-height: min(78dvh, 44rem);
    padding: clamp(3rem, 9vh, 6rem) clamp(1rem, 4vw, 2.5rem);
    overflow: hidden;
    background: #07080e;
    color: rgb(var(--ta-text));
  }
  .shot,
  .shot img {
    position: absolute;
    inset: 0;
    z-index: -1;
    width: 100%;
    height: 100%;
  }
  .shot img {
    object-fit: cover;
    object-position: 78% 30%;
  }
  /* Words on the left read over the picture's dark side; the foot fades into the page. */
  .hero::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background: linear-gradient(90deg, rgb(7 8 14 / 0.92) 0%, rgb(7 8 14 / 0.72) 42%, rgb(7 8 14 / 0.08) 78%), linear-gradient(0deg, rgb(7 8 14 / 0.9), transparent 28%);
  }
  .hero-in {
    display: grid;
    gap: 1.25rem;
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
  }
  .hero-in > * {
    max-width: 38rem;
  }
  .eyebrow {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: rgb(128 216 242);
  }
  h1 {
    font-size: clamp(2.25rem, 6.2vw, 4.25rem);
    line-height: 1.04;
    letter-spacing: -0.03em;
    text-wrap: balance;
  }
  .lead {
    margin: 0;
    font-size: clamp(1.0625rem, 1.6vw, 1.25rem);
    line-height: 1.55;
    color: rgb(var(--ta-text-dim));
    text-wrap: pretty;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 0.5rem;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    max-width: 44rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }
  .facts li {
    padding: 0.375rem 0.75rem;
    border: 1px solid rgb(255 255 255 / 0.14);
    border-radius: 999px;
    background: rgb(12 14 26 / 0.6);
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
    -webkit-backdrop-filter: blur(10px);
    backdrop-filter: blur(10px);
  }

  .wrap {
    display: grid;
    gap: clamp(3.5rem, 8vw, 6rem);
    max-width: 72rem;
    margin: 0 auto;
    padding: clamp(3rem, 7vw, 5rem) clamp(1rem, 4vw, 2.5rem) 0;
  }
  .head {
    display: grid;
    gap: 0.625rem;
    margin-bottom: 1.75rem;
  }
  h2 {
    font-size: clamp(1.5rem, 3vw, 2.125rem);
    line-height: 1.15;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }
  h3 {
    font-size: 1.0625rem;
    line-height: 1.3;
  }
  p {
    margin: 0;
    line-height: 1.6;
    color: rgb(var(--ta-text-dim));
  }
  .head p {
    max-width: 44rem;
    font-size: 1.0625rem;
  }

  .groups {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 17.5rem), 1fr));
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .group {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    padding: 1.25rem;
    border-radius: var(--k-radius);
  }
  .glyph {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    margin-bottom: 0.25rem;
    border: 1px solid rgb(var(--ta-accent) / 0.35);
    border-radius: 0.75rem;
    background: rgb(var(--ta-accent) / 0.08);
    color: rgb(var(--ta-accent));
  }
  .names {
    margin-top: 0.25rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-subtle));
  }
  .after {
    margin-top: 1.25rem;
  }
  .after a {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 2.75rem;
    color: rgb(var(--ta-accent));
    font-weight: 500;
    text-underline-offset: 3px;
  }

  .how {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 1.5rem 2rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .how li {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    padding-top: 1rem;
    border-top: 1px solid rgb(var(--ta-border));
  }
  .n {
    font-size: 2rem;
    line-height: 1;
    background: var(--k-brand);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 1rem;
  }
  .panel {
    display: grid;
    align-content: start;
    gap: 0.875rem;
    min-width: 0;
    padding: clamp(1.25rem, 3vw, 2rem);
    border-radius: var(--k-radius);
  }
  .agent {
    --k-edge: var(--ta-accent-2) / 0.4;
  }
  .ask {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border: 1px solid rgb(var(--ta-accent-2) / 0.4);
    border-radius: 999px;
    background: rgb(var(--ta-accent-2) / 0.08);
    color: rgb(var(--ta-text));
    font-size: 0.9375rem;
  }
  .ask :global(svg) {
    flex: none;
    color: rgb(var(--ta-accent-2));
  }
  .fine {
    font-size: 0.875rem;
    color: rgb(var(--ta-subtle));
  }
  pre {
    margin: 0;
    padding: 0.875rem 1rem;
    overflow-x: auto;
    border: 1px solid rgb(var(--ta-border));
    border-radius: 0.625rem;
    background: rgb(var(--ta-bg) / 0.7);
    color: rgb(var(--ta-text));
    font-size: 0.8125rem;
    line-height: 1.5;
  }

  .final {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1.25rem 2rem;
    padding: clamp(1.5rem, 4vw, 2.5rem);
    border-radius: var(--k-radius);
    --k-edge: var(--ta-accent) / 0.35;
  }
  .final div {
    display: grid;
    gap: 0.375rem;
  }

  @media (max-width: 640px) {
    /* On a phone the words sit over the robot: the picture goes further back. */
    .hero::after {
      background: linear-gradient(0deg, rgb(7 8 14 / 0.96) 0%, rgb(7 8 14 / 0.78) 55%, rgb(7 8 14 / 0.45) 100%);
    }
    .shot img {
      object-position: 72% 20%;
    }
  }
</style>
