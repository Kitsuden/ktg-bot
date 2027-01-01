<!--
  KTG Bot's sign-in. The form is the page's subject, so its pane of glass is the largest thing on
  screen: the full height, about half the width, with the mark at its top and the line at its foot.
  Behind it, a fixed portrait of KTG's robot (a still, not a 3D scene: the sign-in loads no WebGL)
  fills the window, the robot on the side the pane leaves free.

    ┌ page ──────────────────────────────────────────────────────────────────────────┐
    │ ┌ glass, full height ──────────────────┐                     ╭─────╮           │
    │ │ (mark) KTG Bot                       │                    ( ◯ eye )          │
    │ │                                      │                     ╰──┬──╯           │
    │ │ Bienvenido de vuelta                 │                      ╱    ╲           │
    │ │ Entra para manejar tus bots…         │                    shoulders          │
    │ │ [ Entrar con Discord             ]   │                                       │
    │ │ ┌ Usuario o correo ──────────────┐   │                                       │
    │ │ └────────────────────────────────┘   │                                       │
    │ │ Tu bot de Discord, sin código.       │                                       │
    │ └──────────────────────────────────────┘                                       │
    └────────────────────────────────────────────────────────────────────────────────┘

  On a tall screen the robot's head stands in a band above (the other portrait, facing the other
  way) and the glass takes the rest, edge to edge.

  The robot still answers the form, by its eye: a light laid exactly over the ring in the picture
  breathes slowly, beats once per key, turns crimson on a mistake and flares on the way in.

  Two doors. Discord is the owners' identity and the main one: the hosted KTG Bot's sign-in
  (kon-dc-ee) when it answers, or the demo's stand-in. Under it, folded until asked for, a Kitsuden
  username or email and password for the staff who run the deployment (shown open when there is
  no Discord door), with the second factor when the account has one (the authenticator's code, or
  a backup code when the phone is not at hand). The password leaves memory as soon as the first
  step is done. In the demo anything gets in.

  The first run: while the deployment has no administrator, the screen asks for one instead (name,
  email, password and the one-time setup code from the API's log, which install.sh prints as a link:
  `<origin>/login#setup-token=…`). The code comes in the address's fragment, which no server or log
  ever sees, and leaves the address bar as soon as it is read.

  Motion follows one rule: 150–300 ms, and only to answer the person (focus, hover, a mistake, the
  fold opening). The only idle motion is the eye's slow breath, and none of it under reduced motion.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { page } from "$app/state";
  import { fade, slide } from "svelte/transition";
  import { Alert, Button, Checkbox, Field, GlassPanel, Input, InputOTP, PasswordInput } from "tallao";
  import { tilt } from "tallao/motion";

  import { LANGUAGE_WORD, LOCALE_NAMES, LOCALES, type Locale } from "#lib/i18n.ts";

  import { useKtg } from "./app.svelte.ts";
  import { fx } from "./fx.svelte.ts";
  import Logo from "./Logo.svelte";

  let { onSignedIn }: { onSignedIn: () => void } = $props();

  const app = useKtg();

  /** This same address in another language: the server keeps the choice and renders the page in it. */
  const languageHref = (code: Locale) => {
    const query = new URLSearchParams(page.url.search);
    query.set("lang", code);
    return `${page.url.pathname}?${query}`;
  };
  const t = app.t.login;
  const auth = app.auth;
  const demo = auth.mode === "demo";
  const words = { refused: t.refused, noUsername: t.noUsername, tooMany: t.tooMany };
  const firstWords = { ...words, badToken: t.firstBadToken, taken: t.firstTaken, badEmail: t.firstBadEmail, badPassword: t.firstBadPassword, emailTaken: t.firstEmailTaken };
  /** Where the setup code is, for whoever lost the installer's link. */
  const TOKEN_COMMAND = 'docker compose logs kitsuden_api | grep -A4 "No administrator"';

  let step = $state<"account" | "second-factor" | "first-admin">("account");
  /** The first run: the administrator's name, and the setup code (from the link, or pasted). */
  let adminName = $state("");
  let setupToken = $state("");
  let tokenRequired = $state(true);
  /** On the second step: a backup code instead of the authenticator's. */
  let backup = $state(false);
  let email = $state("");
  let password = $state("");
  let remember = $state(true);
  let code = $state("");
  let trust = $state(false);
  let busy = $state(false);
  let error = $state("");
  let discordUrl = $state<string | null>(null);
  /** Whether Discord is offered here: the hosted service, or the demo's stand-in. */
  const hasDiscord = $derived(!!discordUrl || (demo && !!auth.demoDiscord));
  /** The staff's username-and-password form, folded under Discord until asked for. */
  let staffOpen = $state(false);
  /** On the way to Discord: the link waits for Discord to answer, and a second press does nothing. */
  let leaving = $state(false);
  function toDiscord(e: MouseEvent) {
    if (leaving) e.preventDefault();
    else leaving = true;
  }
  /** The deployment's terms and privacy pages (KTG_TERMS_URL, KTG_PRIVACY_URL); none, no links. */
  const legal = $derived((page.data as { legal?: { terms: string | null; privacy: string | null } }).legal ?? { terms: null, privacy: null });
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** Transitions: short, and none at all for whoever asked for less motion. */
  const quick = (ms: number) => (still ? 0 : ms);

  // ── The eye: what the robot says back ──
  /** "beat" for a key, "error" for a mistake, "in" on the way in; "" at rest. */
  let mood = $state<"" | "beat" | "error" | "in">("");
  let moodTimer: ReturnType<typeof setTimeout> | undefined;
  function react(next: "beat" | "error" | "in", ms: number) {
    clearTimeout(moodTimer);
    // Off for one frame so the same mood twice in a row plays again.
    mood = "";
    requestAnimationFrame(() => {
      mood = next;
      if (next !== "in") moodTimer = setTimeout(() => (mood = ""), ms);
    });
  }
  /** The form shakes once on a mistake (the class comes off when the animation ends). */
  let shaking = $state(false);
  function refuse(message: string) {
    error = message;
    react("error", 600);
    shaking = false;
    requestAnimationFrame(() => (shaking = true));
  }

  // ── Depth: the glass leans toward the pointer ──
  /** tallao's tilt() over the whole page sets --ta-tilt-x/y (-1…1) and `ta-tilting`; mouse or pen
   *  only, still under reduced motion. Only with full effects: "calm" keeps the page still. */
  const lean = tilt({ area: "window" });

  /** A success flares the robot's eye before the panel opens. */
  function enter() {
    react("in", 0);
    if (still) onSignedIn();
    else setTimeout(onSignedIn, 300);
  }

  onMount(() => {
    // The installer's link carries the setup code in the fragment: read it, then drop it from the
    // address bar (and from history) so it is not left on screen or in a bookmark.
    const fromLink = /^#setup-token=([A-Za-z0-9_-]{20,})$/.exec(location.hash)?.[1];
    if (location.hash.startsWith("#setup-token=")) history.replaceState(history.state, "", location.pathname + location.search);
    if (!demo) {
      void auth.firstRun().then((run) => {
        if (!run.needed) return;
        tokenRequired = run.tokenRequired;
        setupToken = fromLink ?? "";
        step = "first-admin";
      });
      void auth.hostedSignIn().then((url) => (discordUrl = url));
    }
    // Back from Discord with the browser's back button: the page returns from the cache, waiting.
    const back = (e: PageTransitionEvent) => e.persisted && (leaving = false);
    addEventListener("pageshow", back);
    return () => {
      clearTimeout(moodTimer);
      removeEventListener("pageshow", back);
    };
  });

  let formEl = $state<HTMLFormElement>();
  /** Unfolds the staff's form and puts the cursor in its first field. */
  async function openStaff() {
    staffOpen = true;
    await tick();
    formEl?.querySelector<HTMLInputElement>(".staff-fields input")?.focus();
  }

  async function demoDiscord() {
    if (busy || !auth.demoDiscord) return;
    busy = true;
    try {
      const r = await auth.demoDiscord();
      if (r.kind === "done") enter();
    } finally {
      busy = false;
    }
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    // The kit's own message, not the browser's bubble: the form is novalidate.
    const missing =
      step === "first-admin" ? !adminName.trim() || !email.trim() || !password || (tokenRequired && !setupToken.trim()) : step === "account" ? !email.trim() || !password : !code.trim();
    if (missing) {
      refuse(step === "first-admin" ? t.firstMissing : step === "account" ? t.missing : t.missingCode);
      return;
    }
    error = "";
    busy = true;
    try {
      const r =
        step === "first-admin"
          ? await auth.createAdmin({ name: adminName.trim(), email: email.trim(), password, setupToken: setupToken.trim() }, firstWords)
          : step === "account"
            ? await auth.signIn(email.trim(), password, remember, words)
            : await auth.secondFactor(code.trim(), trust, backup, words);
      if (r.kind === "done") {
        password = "";
        setupToken = "";
        enter();
      } else if (r.kind === "second-factor") {
        // The password did its part: it does not wait in memory for the code.
        password = "";
        step = "second-factor";
      } else {
        refuse(r.message);
        // Someone else created the administrator meanwhile: back to the plain sign-in.
        if (step === "first-admin" && r.message === t.firstTaken) {
          step = "account";
          setupToken = "";
        }
      }
    } catch {
      refuse(app.t.loadFailed);
    } finally {
      busy = false;
    }
  }
</script>

{#snippet discordMark()}
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.4C.6 9 0 13.6.3 18.1a19.8 19.8 0 0 0 6 3l1.3-2a12.7 12.7 0 0 1-2-1l.5-.4a14 14 0 0 0 11.8 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.4-13.7ZM8.5 15.4c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Z" /></svg>
{/snippet}

<!-- The page's main landmark; inside the re-sign-in dialog, over the panel's own <main>, a plain block. -->
<svelte:element
  this={app.sessionEnded ? "div" : "main"}
  class="login"
  class:opened={staffOpen || step !== "account"}
  {@attach fx.ambient ? lean : undefined}
>
  <!-- The portrait: the robot facing left on a wide screen (the pane is on the left), facing right
       on a tall one. Decoration: the form says it all in words. -->
  <div class="stage" data-mood={mood} aria-hidden="true">
    <picture>
      <source media="(max-aspect-ratio: 21/20)" type="image/avif" srcset="/posters/login-robot-left-800.avif 800w, /posters/login-robot-left-1280.avif 1280w, /posters/login-robot-left-2000.avif 2000w" sizes="300vw" />
      <source media="(max-aspect-ratio: 21/20)" type="image/webp" srcset="/posters/login-robot-left-800.webp 800w, /posters/login-robot-left-1280.webp 1280w, /posters/login-robot-left-2000.webp 2000w" sizes="300vw" />
      <source type="image/avif" srcset="/posters/login-robot-right-800.avif 800w, /posters/login-robot-right-1280.avif 1280w, /posters/login-robot-right-2000.avif 2000w" sizes="100vw" />
      <img src="/posters/login-robot-right-1280.webp" srcset="/posters/login-robot-right-800.webp 800w, /posters/login-robot-right-1280.webp 1280w, /posters/login-robot-right-2000.webp 2000w" sizes="100vw" alt="" width="2000" height="1125" fetchpriority="high" decoding="async" />
    </picture>
    <span class="eye"></span>
  </div>
  <div class="spot" aria-hidden="true"></div>

  <GlassPanel as="section" liquid follow strength={22} tint="rgb(10 11 18 / 0.72)" class="pane">
    <span class="rim" aria-hidden="true"></span>
    <!-- The home, where the deployment serves one; otherwise it comes straight back here. -->
    <a class="brand" href={`${app.base}/`}>
      <Logo size={38} />
      <span class="word">KTG<span>Bot</span></span>
    </a>

    <!-- Each key the person types makes the robot's eye beat once. -->
    <form
      class="form"
      class:shaking
      novalidate
      bind:this={formEl}
      onsubmit={submit}
      oninput={() => react("beat", 220)}
      onanimationend={(e) => {
        if (e.animationName.endsWith("shake")) shaking = false;
      }}
    >
      {#key step}
        <div class="step" in:fade={{ duration: quick(220) }}>
          {#if step === "account"}
            <header>
              <h1>{t.title}</h1>
              <p>{t.lead}</p>
            </header>
            {#if app.sessionEnded}<Alert variant="warning">{t.sessionEnded}</Alert>{/if}

            <!-- Discord is the identity: owners sign in with it. The password door is for staff. -->
            {#if discordUrl}
              <a class="discord" class:leaving href={discordUrl} onclick={toDiscord} aria-busy={leaving} aria-disabled={leaving}>
                {#if leaving}<span class="spin" aria-hidden="true"></span>{:else}{@render discordMark()}{/if}{t.discord}
              </a>
            {:else if demo}
              <button type="button" class="discord" onclick={demoDiscord} disabled={busy} aria-busy={busy}>
                {#if busy}<span class="spin" aria-hidden="true"></span>{:else}{@render discordMark()}{/if}{t.discord}
              </button>
            {/if}

            {#if hasDiscord && !staffOpen}
              <div class="staff">
                <button type="button" class="back" aria-expanded="false" onclick={openStaff}>{t.staff}</button>
              </div>
            {:else}
              <div class="staff-fields" transition:slide={{ duration: quick(240) }}>
                {#if hasDiscord}<p class="or"><span>{t.orAccount}</span></p>{/if}
                <!-- Floating labels: the label sits in the well and rises when it has focus or text.
                     The placeholder is a space only so CSS can tell an empty field. -->
                <Field label={t.email} class="float-field">
                  <!-- A username or an email: an @ decides which sign-in route is asked. -->
                  <Input type="text" bind:value={email} placeholder=" " autocomplete="username" autocapitalize="none" spellcheck="false" maxlength={254} required />
                </Field>
                <Field label={t.password} class="float-field">
                  <PasswordInput bind:value={password} placeholder=" " toggleLabel={t.show} autocomplete="current-password" maxlength={256} required />
                </Field>
                <Checkbox bind:checked={remember} label={t.remember} />
                <p class="first">{t.forgot}</p>
              </div>
            {/if}
          {:else if step === "first-admin"}
            <header>
              <h1>{t.firstTitle}</h1>
              <p>{t.firstLead}</p>
            </header>
            <div class="staff-fields">
              <Field label={t.firstName} class="float-field">
                <Input type="text" bind:value={adminName} placeholder=" " autocomplete="name" maxlength={120} required />
              </Field>
              <Field label={t.firstEmail} class="float-field">
                <Input type="email" bind:value={email} placeholder=" " autocomplete="email" autocapitalize="none" spellcheck="false" maxlength={254} required />
              </Field>
              <Field label={t.firstPassword} class="float-field">
                <PasswordInput bind:value={password} placeholder=" " toggleLabel={t.show} autocomplete="new-password" minlength={8} maxlength={256} required />
              </Field>
              {#if tokenRequired}
                <Field label={t.firstToken} class="float-field">
                  <Input type="text" bind:value={setupToken} placeholder=" " autocomplete="off" autocapitalize="none" spellcheck="false" maxlength={128} required />
                </Field>
                {#if !setupToken}
                  <p class="first">{t.firstTokenHint} <code>{TOKEN_COMMAND}</code></p>
                {/if}
              {/if}
            </div>
          {:else}
            <header>
              <h1>{t.secondFactorTitle}</h1>
              <p>{backup ? t.backupLead : t.secondFactorLead}</p>
            </header>
            {#if backup}
              <Field label={t.backupCode} class="float-field">
                <Input type="text" bind:value={code} placeholder=" " autocomplete="off" autocapitalize="none" spellcheck="false" maxlength={64} required />
              </Field>
            {:else}
              <InputOTP bind:value={code} length={6} label={t.code} autocomplete="one-time-code" oncomplete={() => undefined} />
            {/if}
            <Checkbox bind:checked={trust} label={t.trust} />
          {/if}
        </div>
      {/key}

      {#if error}<div transition:slide={{ duration: quick(180) }}><Alert variant="error">{error}</Alert></div>{/if}

      {#if step !== "account" || !hasDiscord || staffOpen}
        <Button type="submit" variant="primary" size="lg" loading={busy} class="submit">
          {#if step === "first-admin"}{busy ? t.firstCreating : t.firstSubmit}{:else}{busy ? t.signingIn : step === "account" ? t.submit : t.verify}{/if}
        </Button>
      {/if}
      {#if step === "second-factor"}
        <button type="button" class="back" onclick={() => ((backup = !backup), (code = ""), (error = ""))}>{backup ? t.useApp : t.useBackup}</button>
        <button type="button" class="back" onclick={() => ((step = "account"), (backup = false), (code = ""), (error = ""))}>{t.back}</button>
      {/if}
    </form>

    <footer class="foot">
      <p class="tagline">{t.headline}</p>
      {#if legal.terms || legal.privacy}
        <nav class="legal" aria-label={t.legal}>
          {#if legal.terms}<a href={legal.terms} rel="noopener">{t.terms}</a>{/if}
          {#if legal.privacy}<a href={legal.privacy} rel="noopener">{t.privacy}</a>{/if}
        </nav>
      {/if}
      <nav class="legal" aria-label={LANGUAGE_WORD[app.locale]}>
        {#each LOCALES as code (code)}
          <a href={languageHref(code)} hreflang={code} lang={code} aria-current={code === app.locale ? "true" : undefined} data-sveltekit-reload>{LOCALE_NAMES[code]}</a>
        {/each}
      </nav>
    </footer>
  </GlassPanel>
</svelte:element>

<style>
  /* The page: the portrait's own near black (sampled from its corners), so where the picture ends
     nothing shows. It is dark in either theme, so the kit's tokens are the dark ones here, with the
     dim text brighter than the panel's: the labels sit on glass over a picture. */
  .login {
    color-scheme: dark;
    --ta-bg: 7 8 14;
    --ta-surface: 17 19 31;
    --ta-elevated: 26 29 46;
    --ta-border: 70 76 112;
    --ta-muted: 62 66 104;
    --ta-subtle: 140 146 196;
    --ta-text: 244 245 255;
    --ta-text-dim: 208 212 240;
    --ta-accent: 61 193 234;
    --ta-accent-hover: 128 216 242;
    --ta-on-accent: 4 18 28;
    /* The robot's light: the violet of its eye ring, for focus and hover glows. */
    --glow: 168 102 255;
    /* The gap around the pane, and the room inside it. */
    --edge: clamp(0.75rem, 1.6vw, 1.5rem);
    --room: clamp(2rem, 5vw, 5rem);
    /* Field wells and buttons share one height. */
    --well: clamp(3.5rem, 7.4vh, 4rem);
    position: relative;
    min-height: 100dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--edge);
    overflow: hidden;
    isolation: isolate;
    color: #eef0fb;
    background: #020309;
  }

  /* ── The portrait ──
     Pinned to the window, not the page (on a phone the form scrolls; the robot stays). Sized like
     object-fit: cover anchored top right, but as a real box, so the eye's light can be placed in
     the picture's own percentages and stay on the ring at any size. */
  .stage {
    --s: max(calc(100vw / 2000), calc(100dvh / 1125));
    position: fixed;
    top: 0;
    right: 0;
    z-index: -2;
    width: calc(var(--s) * 2000);
    height: calc(var(--s) * 1125);
    /* The ring's centre and size, in the picture's percentages. */
    --eye-x: 76.75%;
    --eye-y: 28.9%;
    --eye-d: 15%;
    animation: stage-in 0.3s ease-out both;
  }
  @keyframes stage-in {
    from {
      opacity: 0;
    }
  }
  .stage picture,
  .stage img {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* Parallax: the picture drifts a few pixels against the pointer (the eye's light with it, so it
     stays on the ring), grown 2% so its edges never show. Only while tilt() is on: a mouse or pen,
     full effects, no wish for less motion. */
  .stage {
    transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .login:global(.ta-tilting) .stage {
    transform: translate(calc(var(--ta-tilt-x, 0) * -6px), calc(var(--ta-tilt-y, 0) * -5px)) scale(1.02);
  }
  /* A vignette over the picture: the corners sink into the page. */
  .stage::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(110% 95% at 70% 35%, transparent 55%, rgb(2 3 9 / 0.7));
  }

  /* The eye: a ring of light laid over the painted one and added to it (screen). */
  .eye {
    --eye: var(--glow);
    position: absolute;
    left: var(--eye-x);
    top: var(--eye-y);
    width: var(--eye-d);
    aspect-ratio: 1;
    translate: -50% -50%;
    border-radius: 50%;
    pointer-events: none;
    mix-blend-mode: screen;
    background: radial-gradient(circle, transparent 38%, rgb(var(--eye) / 0.55) 50%, rgb(var(--eye) / 0.18) 60%, transparent 71%);
    opacity: 0.4;
    transition:
      opacity 0.2s ease-out,
      scale 0.2s ease-out;
  }
  .stage[data-mood="beat"] .eye {
    opacity: 0.85;
    scale: 1.04;
    transition-duration: 0.08s;
  }
  .stage[data-mood="error"] .eye {
    --eye: 255 70 110;
    opacity: 1;
    animation: eye-flicker 0.3s steps(2) 2;
  }
  .stage[data-mood="in"] .eye {
    opacity: 1;
    scale: 1.2;
    transition-duration: 0.3s;
  }
  @keyframes eye-flicker {
    50% {
      opacity: 0.45;
    }
  }

  /* A soft light that follows the pointer across the picture. */
  .spot {
    position: fixed;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    background: radial-gradient(34rem 28rem at calc(70% + var(--ta-tilt-x, 0) * 26%) calc(38% + var(--ta-tilt-y, 0) * 26%), rgb(var(--glow) / 0.1), transparent 70%);
    mix-blend-mode: screen;
  }

  /* ── The pane: full height, about half the width ── */
  .login :global(.pane) {
    position: relative;
    z-index: 1;
    width: clamp(30rem, 46vw, 46rem);
    min-height: calc(100dvh - 2 * var(--edge));
    display: grid;
    grid-template-rows: auto 1fr auto;
    gap: 2rem;
    padding: clamp(1.75rem, 3.2vw, 3rem) var(--room);
    border-radius: 2rem;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.12),
      0 30px 80px rgb(0 0 0 / 0.45);
    animation: pane-in 0.3s 0.08s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  @keyframes pane-in {
    from {
      opacity: 0;
      translate: -14px 0;
    }
  }

  /* ── Depth: the pane leans a little toward the pointer (transform; its entrance uses translate,
     so the two never fight). ── */
  .login {
    perspective: 1600px;
  }
  .login:global(.ta-tilting) :global(.pane) {
    transform: rotateY(calc(var(--ta-tilt-x, 0) * 2.5deg)) rotateX(calc(var(--ta-tilt-y, 0) * -1.8deg));
  }

  /* An iridescent edge around the glass: KTG's cyan, the eye's violet and a touch of crimson. */
  @property --rim-angle {
    syntax: "<angle>";
    inherits: false;
    initial-value: 0deg;
  }
  .rim {
    position: absolute;
    inset: 0;
    z-index: 0;
    padding: 1.5px;
    border-radius: inherit;
    pointer-events: none;
    background: conic-gradient(
      from var(--rim-angle),
      rgb(61 193 234 / 0) 0deg,
      rgb(61 193 234 / 0.8) 50deg,
      rgb(var(--glow) / 0.85) 110deg,
      rgb(240 82 122 / 0.5) 150deg,
      rgb(61 193 234 / 0) 200deg,
      rgb(97 137 232 / 0.55) 290deg,
      rgb(61 193 234 / 0) 360deg
    );
    -webkit-mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    opacity: 0.7;
  }

  /* The only idle motion: the eye breathes and the rim turns. Full effects, no wish for less. */
  @media (prefers-reduced-motion: no-preference) {
    :global(:root:not([data-ktg-fx="reduced"]):not([data-ktg-fx="off"])) .stage:not([data-mood]) .eye,
    :global(:root:not([data-ktg-fx="reduced"]):not([data-ktg-fx="off"])) .stage[data-mood=""] .eye {
      animation: eye-breathe 4.5s ease-in-out infinite alternate;
    }
    :global(:root:not([data-ktg-fx="reduced"]):not([data-ktg-fx="off"])) .rim {
      animation: rim-turn 14s linear infinite;
    }
  }
  @keyframes eye-breathe {
    from {
      opacity: 0.25;
    }
    to {
      opacity: 0.6;
    }
  }
  @keyframes rim-turn {
    to {
      --rim-angle: 360deg;
    }
  }

  .brand {
    justify-self: start;
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    color: inherit;
    text-decoration: none;
  }
  .brand:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 4px;
    border-radius: 0.5rem;
  }
  .word {
    font-family: var(--k-font-display);
    font-size: 1.5rem;
    font-weight: 800;
    letter-spacing: -0.01em;
  }
  .word span {
    margin-left: 0.3em;
    font-weight: 700;
    background: var(--k-brand);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .foot {
    display: grid;
    gap: 0.375rem;
  }
  .tagline {
    margin: 0;
    font-size: 0.875rem;
    color: rgb(214 218 245 / 0.72);
  }
  .legal {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
  }
  .legal a {
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    text-underline-offset: 3px;
  }
  .legal a:hover,
  .legal a[aria-current] {
    color: #fff;
  }
  .legal a:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
    border-radius: 2px;
  }

  /* The form, centred in the pane's height, as wide as reads well. */
  .form {
    align-self: center;
    display: grid;
    gap: clamp(1rem, 2.4vh, 1.375rem);
    width: 100%;
    max-width: 34rem;
  }
  .step,
  .staff-fields {
    display: grid;
    gap: clamp(1rem, 2.4vh, 1.375rem);
  }
  .form header {
    margin-bottom: 0.25rem;
  }
  h1 {
    margin: 0;
    font-family: var(--k-font-display);
    font-size: clamp(2.5rem, 4vw, 3.75rem);
    font-weight: 600;
    line-height: 1.04;
    letter-spacing: -0.03em;
  }
  .form header p {
    margin: 0.875rem 0 0;
    font-size: clamp(1.0625rem, 1.3vw, 1.25rem);
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .form :global(.ta-checkbox) {
    font-size: 1rem;
  }

  /* A mistake: the form shakes once, small and quick. */
  .form.shaking {
    animation: form-shake 0.28s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  }
  @keyframes form-shake {
    20%,
    60% {
      translate: -6px 0;
    }
    40%,
    80% {
      translate: 6px 0;
    }
  }

  /* ── Wells: a shade lighter than the glass, a clear edge, and the eye's glow on focus ── */
  .form :global(.ta-input),
  .form :global(.ta-password input) {
    min-height: var(--well);
    padding-inline: 1.125rem;
    font-size: 1.125rem;
    color: #fff;
    background: rgb(22 24 38 / 0.9);
    border-color: rgb(255 255 255 / 0.2);
    border-radius: 1rem;
    transition:
      border-color 0.15s,
      box-shadow 0.2s,
      background-color 0.2s;
  }
  .form :global(.ta-input:hover),
  .form :global(.ta-password input:hover) {
    border-color: rgb(255 255 255 / 0.36);
  }
  /* A white edge and a violet halo: the field being typed in must be plain to see. */
  .form :global(.ta-input:focus),
  .form :global(.ta-password input:focus) {
    background: rgb(26 28 46 / 0.96);
    border-color: #fff;
    outline: 2px solid #fff;
    outline-offset: 2px;
    box-shadow: 0 0 0 6px rgb(var(--glow) / 0.28), 0 0 28px rgb(var(--glow) / 0.35);
  }
  .form :global(.ta-field--error input),
  .form:global(.shaking) :global(input[aria-invalid="true"]) {
    border-color: rgb(255 110 140);
  }

  /* ── Floating labels: the label rests in the well like a placeholder and rises to its top edge
     once the field has focus or text. It stays the field's real <label>. ── */
  .form :global(.float-field) {
    position: relative;
    gap: 0;
  }
  .form :global(.float-field .ta-field-label) {
    position: absolute;
    z-index: 1;
    left: 1.1875rem;
    top: calc(var(--well) / 2);
    translate: 0 -50%;
    font-size: 1.0625rem;
    font-weight: 500;
    line-height: 1;
    color: rgb(var(--ta-text-dim));
    pointer-events: none;
    transition:
      top 0.18s ease-out,
      font-size 0.18s ease-out,
      color 0.18s;
  }
  .form :global(.float-field:has(input:focus) .ta-field-label),
  .form :global(.float-field:has(input:not(:placeholder-shown)) .ta-field-label) {
    top: 0.8125rem;
    translate: 0 0;
    font-size: 0.875rem;
  }
  .form :global(.float-field:has(input:focus) .ta-field-label) {
    color: #fff;
  }
  /* The text sits low in the well, under the risen label. */
  .form :global(.float-field .ta-input),
  .form :global(.float-field .ta-password input) {
    padding-top: 1.375rem;
    padding-bottom: 0.375rem;
  }
  .form :global(.float-field input::placeholder) {
    color: transparent;
  }

  /* ── Buttons: a lift of one pixel and a glow on hover, a press on click ── */
  .discord,
  .form :global(.submit) {
    transition:
      background-color 0.15s,
      box-shadow 0.2s,
      translate 0.15s;
  }
  .discord {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    min-height: var(--well);
    font-size: 1.125rem;
    font-weight: 600;
    color: #fff;
    text-decoration: none;
    background: #5865f2;
    border-radius: 1rem;
    box-shadow: 0 10px 30px rgb(88 101 242 / 0.3);
  }
  /* The demo's stand-in is a button: same look as the hosted link. */
  button.discord {
    border: 0;
    cursor: pointer;
    font-family: inherit;
  }
  button.discord:disabled,
  .discord.leaving {
    cursor: progress;
  }
  .discord:hover {
    background: #4f5bea;
    box-shadow: 0 14px 36px rgb(88 101 242 / 0.48);
    translate: 0 -1px;
  }
  .discord:active {
    translate: 0 1px;
  }
  .discord:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
  /* The Discord button's wait: a ring in place of the mark. */
  .spin {
    width: 1.25rem;
    height: 1.25rem;
    border: 2.5px solid rgb(255 255 255 / 0.35);
    border-top-color: #fff;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      rotate: 1turn;
    }
  }
  .or {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0.125rem 0;
    font-size: 0.9375rem;
    color: rgb(var(--ta-text-dim));
  }
  .or::before,
  .or::after {
    content: "";
    flex: 1;
    height: 1px;
    background: rgb(255 255 255 / 0.14);
  }

  /* One plain, bright action: white on the dark glass. */
  .form :global(.submit) {
    width: 100%;
    min-height: var(--well);
    margin-top: 0.25rem;
    font-size: 1.125rem;
    font-weight: 600;
    color: #0a0b12;
    background: #f4f5fb;
    border: 0;
    border-radius: 1rem;
  }
  .form :global(.submit:hover:not(:disabled)) {
    background: #fff;
    box-shadow: 0 0 32px rgb(var(--glow) / 0.45);
    translate: 0 -1px;
  }
  .form :global(.submit:active:not(:disabled)) {
    translate: 0 1px;
  }
  .form :global(.submit:focus-visible) {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }
  .back {
    justify-self: start;
    min-height: 2.75rem;
    padding: 0;
    font: inherit;
    font-size: 1rem;
    color: #f3f4fb;
    background: none;
    border: 0;
    text-decoration: underline;
    text-decoration-color: rgb(255 255 255 / 0.4);
    text-underline-offset: 4px;
    cursor: pointer;
    transition: text-decoration-color 0.15s;
  }
  .back:hover {
    text-decoration-color: #fff;
  }
  .back:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
    border-radius: 0.25rem;
  }
  .first {
    margin: -0.25rem 0 0;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .first code {
    display: block;
    margin-top: 0.375rem;
    padding: 0.5rem 0.75rem;
    font-family: var(--k-font-mono, ui-monospace, monospace);
    font-size: 0.8125rem;
    overflow-wrap: anywhere;
    color: #fff;
    background: rgb(0 0 0 / 0.35);
    border-radius: 0.5rem;
    user-select: all;
  }
  /* The staff's door, folded: a quiet link and who it is for. */
  .staff {
    display: grid;
    justify-items: start;
    gap: 0.125rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .login :global(.pane),
    .stage,
    .form.shaking {
      animation: none;
      transition: none;
    }
  }

  /* A short window: the pane stays full height, its gaps shrink, the line at its foot goes. */
  @media (min-aspect-ratio: 21/20) and (max-height: 720px) {
    .login :global(.pane) {
      gap: 1rem;
      padding-block: 1.5rem;
    }
    h1 {
      font-size: clamp(2.25rem, 3.4vw, 3rem);
    }
    .tagline {
      display: none;
    }
  }

  /* A tall screen: the other portrait (the robot facing right), its head and shoulders in a band
     above, the glass edge to edge below it. The picture is sized from the band's height so the
     head fits whatever the width, and centred on the robot, not on the picture. */
  @media (max-aspect-ratio: 21/20) {
    .login:global(.ta-tilting) :global(.pane),
    .login:global(.ta-tilting) .stage {
      transform: none;
    }
    .login {
      --band: max(34dvh, 14rem);
      --room: clamp(1.5rem, 6vw, 3rem);
      align-items: end;
      padding: 0;
    }
    /* The form open (staff fields, second factor): the robot's band gives the glass its room, so
       "Entrar" stays on screen above the keyboard. */
    .login.opened {
      --band: max(14dvh, 6.5rem);
    }
    .stage {
      --h: calc(var(--band) * 1.75);
      right: auto;
      height: var(--h);
      width: calc(var(--h) * 16 / 9);
      /* The robot's centre is at 26% of the picture's width. */
      left: calc(50vw - var(--h) * 16 / 9 * 0.26);
      --eye-x: 27%;
      --eye-y: 17.8%;
      --eye-d: 13%;
      -webkit-mask: radial-gradient(60% 75% at 27% 30%, #000 55%, transparent 100%);
      mask: radial-gradient(60% 75% at 27% 30%, #000 55%, transparent 100%);
    }
    .stage::after {
      display: none;
    }
    .login :global(.pane) {
      width: 100%;
      min-height: 0;
      margin-top: var(--band);
      gap: 1.5rem;
      padding-block: 1.75rem 2rem;
      border-radius: 2rem 2rem 0 0;
      animation-name: pane-up;
      transition: margin-top 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
    }
    .form {
      align-self: start;
      max-width: none;
    }
    h1 {
      font-size: clamp(2.25rem, 9vw, 3rem);
    }
    .tagline {
      display: none;
    }
  }
  @keyframes pane-up {
    from {
      opacity: 0;
      translate: 0 16px;
    }
  }
</style>
