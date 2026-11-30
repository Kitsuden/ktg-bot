<!--
  KTG Bot's sign-in: one framed card on the night. The form on the left; on the right a panel
  where the robot fills the frame in close-up, before a giant outlined KTG, with glass chips of
  what KTG Bot does floating beside it and the headline on a band of frosted glass.

    ┌ card ───────────────────────────────────────────────────────────────────────┐
    │ (mark) KTG Bot            ┌ panel ─────────────────────────────────────────┐ │
    │                           │      K T G   (outlined, behind)  [Agente IA]  │ │
    │ Bienvenido de vuelta      │  [Módulos]        ⟨ robot, close-up ⟩          │ │
    │ [ Entrar con Discord ]    │                          [Comandos propios]    │ │
    │ ── o con tu cuenta ──     │ ░ Tu bot de Discord, sin código. ░░░░░░░░░░░░░ │ │
    │ Usuario o correo          │ ░ Módulos listos, comandos propios y un agente ░ │ │
    │ Contraseña                │ ░ Hora local 14:52 · UTC−5        cifrada ░░░░ │ │
    │ [ Entrar ]                └────────────────────────────────────────────────┘ │
    └─────────────────────────────────────────────────────────────────────────────┘

  Two doors, from what this server offers: Discord for owners on the hosted KTG Bot (kon-dc-ee),
  shown only when kon-dc-ee answers; a Kitsuden username or email and password for staff, with
  the second factor when the account has one. In the demo anything gets in.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { Alert, Button, Checkbox, Field, GlassPanel, Icon, Input, InputOTP, PasswordInput, type IconName } from "tallao";

  import { authApi } from "#lib/dc/auth.ts";

  import { useKtg } from "./app.svelte.ts";
  import Logo from "./Logo.svelte";
  import RobotStage from "./three/RobotStage.svelte";
  import type { Stage } from "./three/robot.ts";

  let { onSignedIn }: { onSignedIn: () => void } = $props();

  const app = useKtg();
  const t = app.t.login;
  const auth = authApi(app.base);
  const demo = app.api.mode === "demo";
  const CHIP_ICONS: IconName[] = ["sparkle", "chip", "slash"];

  let step = $state<"account" | "second-factor">("account");
  let email = $state("");
  let password = $state("");
  let remember = $state(true);
  let code = $state("");
  let trust = $state(false);
  let busy = $state(false);
  let error = $state("");
  let discordUrl = $state<string | null>(null);
  let now = $state(new Date());
  /** The robot's scene, once drawn: it answers the form. */
  let scene: Stage | null = null;
  const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /** A success surges the robot's light and pushes the camera in before the panel opens. */
  function enter() {
    scene?.react("success");
    if (still || !scene) onSignedIn();
    else setTimeout(onSignedIn, 750);
  }

  onMount(() => {
    if (!demo) void auth.hostedSignIn().then((url) => (discordUrl = url));
    const id = setInterval(() => (now = new Date()), 30_000);
    return () => clearInterval(id);
  });

  const time = $derived(now.toLocaleTimeString(app.locale, { hour: "2-digit", minute: "2-digit" }));
  const offset = $derived.by(() => {
    const m = -now.getTimezoneOffset();
    const h = Math.trunc(Math.abs(m) / 60);
    const r = Math.abs(m) % 60;
    return `UTC${m >= 0 ? "+" : "−"}${h}${r ? `:${String(r).padStart(2, "0")}` : ""}`;
  });
  const secure = typeof location !== "undefined" && location.protocol === "https:";

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    error = "";
    if (demo) return enter();
    busy = true;
    try {
      const r = step === "account" ? await auth.signIn(email.trim(), password, remember, t.refused, t.noUsername) : await auth.secondFactor(code, trust, t.refused);
      if (r.kind === "done") enter();
      else if (r.kind === "second-factor") step = "second-factor";
      else {
        error = r.message;
        scene?.react("error");
      }
    } catch {
      error = app.t.loadFailed;
      scene?.react("error");
    } finally {
      busy = false;
    }
  }
</script>

<div class="login">
  <div class="card">
    <section class="side">
      <a class="brand" href={app.href("")}>
        <Logo size={40} />
        <span class="word">KTG<span>Bot</span></span>
      </a>

      <!-- Each key the person types makes the robot's light beat once. -->
      <form class="form" onsubmit={submit} oninput={() => scene?.react("type")}>
        {#if step === "account"}
          <header>
            <h1>{t.title}</h1>
            <p>{t.lead}</p>
          </header>

          {#if discordUrl}
            <a class="discord" href={discordUrl}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.6 0L8.6 3a19.5 19.5 0 0 0-4.9 1.4C.6 9 0 13.6.3 18.1a19.8 19.8 0 0 0 6 3l1.3-2a12.7 12.7 0 0 1-2-1l.5-.4a14 14 0 0 0 11.8 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.2-.8-9.7-3.4-13.7ZM8.5 15.4c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Zm7 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4c1.2 0 2.2 1.1 2.1 2.4 0 1.3-.9 2.4-2.1 2.4Z" /></svg>
              {t.discord}
            </a>
            <p class="or"><span>{t.orAccount}</span></p>
          {/if}

          <Field label={t.email}>
            <!-- A username or an email: an @ decides which sign-in route is asked. -->
            <Input type="text" bind:value={email} autocomplete="username" autocapitalize="none" spellcheck="false" required={!demo} />
          </Field>
          <Field label={t.password}>
            <PasswordInput bind:value={password} toggleLabel={t.show} autocomplete="current-password" required={!demo} />
          </Field>
          <Checkbox bind:checked={remember} label={t.remember} />
        {:else}
          <header>
            <h1>{t.secondFactorTitle}</h1>
            <p>{t.secondFactorLead}</p>
          </header>
          <InputOTP bind:value={code} length={6} label={t.code} autocomplete="one-time-code" oncomplete={() => undefined} />
          <Checkbox bind:checked={trust} label={t.trust} />
        {/if}

        {#if error}<Alert variant="error">{error}</Alert>{/if}

        <div class="go">
          <Button type="submit" variant="primary" size="lg" loading={busy} class="submit">
            {busy ? t.signingIn : step === "account" ? t.submit : t.verify}
            {#if !busy}<Icon name="arrow-right" size={18} />{/if}
          </Button>
        </div>
        {#if step === "second-factor"}
          <button type="button" class="back" onclick={() => ((step = "account"), (code = ""), (error = ""))}>{t.back}</button>
        {/if}
        {#if demo}<p class="demo">{t.demo}</p>{/if}
      </form>
    </section>

    <!-- The glass panes (tallao's GlassPanel) bend what is behind them; their rim follows the pointer. -->
    <section class="scene" aria-label={t.sceneLabel}>
      <RobotStage variant="hero" label={t.sceneLabel} class="robot" onReady={(s) => (scene = s)} />

      <!-- What KTG Bot does, on glass beside the robot; they float in once it is printed. -->
      <ul class="chips" aria-label={t.chipsLabel}>
        {#each t.chips as chip, i (chip.title)}
          <GlassPanel as="li" liquid strength={26} tint="rgb(22 24 44 / 0.34)" class="chip chip-{i}" style="--delay: {1.6 + i * 0.18}s">
            <span class="chip-icon" aria-hidden="true"><Icon name={CHIP_ICONS[i]} size={16} /></span>
            <span class="chip-text"><strong>{chip.title}</strong><span>{chip.note}</span></span>
          </GlassPanel>
        {/each}
      </ul>

      <GlassPanel liquid strength={26} tint="rgb(13 14 29 / 0.55)" class="band">
        <p class="headline">{t.headline}</p>
        <p class="sub">{t.sub}</p>
        <p class="status">
          <span><span class="k-readout">{t.localTime} {time}</span> · {offset}</span>
          {#if secure}<span class="secure"><span class="dot" aria-hidden="true"></span>{t.secure}</span>{/if}
        </p>
      </GlassPanel>
    </section>
  </div>
</div>

<style>
  /* The page: KTG's night with two glows, and one card in the middle. */
  .login {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: clamp(0.75rem, 2.5vw, 2rem);
    background:
      radial-gradient(50rem 30rem at 15% 10%, rgb(144 69 228 / 0.16), transparent 70%),
      radial-gradient(46rem 28rem at 90% 95%, rgb(18 120 116 / 0.18), transparent 70%),
      #090a14;
  }
  :global([data-tallao-theme="light"]) .login {
    background:
      radial-gradient(50rem 30rem at 15% 10%, rgb(144 69 228 / 0.1), transparent 70%),
      radial-gradient(46rem 28rem at 90% 95%, rgb(18 120 116 / 0.1), transparent 70%),
      rgb(var(--ta-bg));
  }
  .card {
    width: min(78rem, 100%);
    min-height: min(48rem, calc(100dvh - 4rem));
    display: grid;
    grid-template-columns: minmax(20rem, 0.78fr) minmax(0, 1.22fr);
    gap: clamp(0.75rem, 1.5vw, 1.25rem);
    padding: clamp(0.75rem, 1.5vw, 1.25rem);
    background: rgb(var(--ta-surface) / 0.72);
    border: 1px solid rgb(var(--ta-border) / 0.8);
    border-radius: 1.75rem;
    box-shadow:
      0 40px 120px -40px rgb(97 137 232 / 0.35),
      0 0 0 1px rgb(255 255 255 / 0.02) inset;
    backdrop-filter: blur(18px);
  }

  /* ── The form ── */
  .side {
    display: flex;
    flex-direction: column;
    padding: clamp(1rem, 2.5vw, 2.25rem);
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    color: inherit;
    text-decoration: none;
  }
  .word {
    font-family: var(--k-font-display);
    font-size: 1.375rem;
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
  .form {
    display: grid;
    gap: 1.125rem;
    width: 100%;
    max-width: 24rem;
    margin: auto;
    padding: 2rem 0;
  }
  .form header {
    margin-bottom: 0.5rem;
  }
  h1 {
    margin: 0;
    font-family: var(--k-font-display);
    font-size: clamp(2.25rem, 3.4vw, 3rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
  }
  .form header p {
    margin: 0.75rem 0 0;
    color: rgb(var(--ta-text-dim));
  }
  /* Larger fields than the panel's: the sign-in is the one place to slow down. */
  .form :global(.ta-input),
  .form :global(.ta-password input) {
    min-height: 3rem;
    font-size: 0.9375rem;
  }

  .discord {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.625rem;
    min-height: 3rem;
    font-weight: 600;
    color: #fff;
    text-decoration: none;
    background: #5865f2;
    border-radius: 999px;
    transition: background-color 0.15s;
  }
  .discord:hover {
    background: #4752c4;
  }
  .discord:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .or {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0.25rem 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .or::before,
  .or::after {
    content: "";
    flex: 1;
    height: 1px;
    background: rgb(var(--ta-border));
  }

  /* The one bright thing on the form: a pill in the brand gradient with its own glow. */
  .go {
    position: relative;
    margin-top: 0.5rem;
  }
  .go::before {
    content: "";
    position: absolute;
    inset: 35% 8% -35%;
    background: var(--k-brand);
    filter: blur(24px);
    opacity: 0.55;
    pointer-events: none;
  }
  .go :global(.submit) {
    position: relative;
    width: 100%;
    min-height: 3.25rem;
    gap: 0.625rem;
    font-size: 1rem;
    font-weight: 700;
    color: #fff;
    border: 0;
    border-radius: 999px;
    background: var(--k-brand);
  }
  .go :global(.submit:hover:not(:disabled)) {
    filter: brightness(1.08);
  }
  .back {
    justify-self: start;
    padding: 0;
    font: inherit;
    font-size: 0.875rem;
    color: rgb(var(--ta-accent));
    background: none;
    border: 0;
    cursor: pointer;
  }
  .back:hover {
    text-decoration: underline;
  }
  .demo {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  /* ── The robot's panel ── */
  .scene {
    position: relative;
    min-height: 36rem;
    overflow: hidden;
    border-radius: 1.25rem;
    border: 1px solid rgb(255 255 255 / 0.07);
    background: linear-gradient(180deg, #1c1745 0%, #0d0e1d 60%, #0b2628 100%);
    isolation: isolate;
  }
  .scene :global(.robot) {
    position: absolute;
    inset: 0;
  }

  .chips {
    position: absolute;
    inset: 0;
    z-index: 1;
    margin: 0;
    padding: 0;
    list-style: none;
    pointer-events: none;
  }
  .chips :global(.chip) {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.625rem 0.875rem 0.625rem 0.625rem;
    color: #eef0ff;
    border-radius: 1rem;
    opacity: 0;
    animation:
      chip-in 0.7s var(--delay) cubic-bezier(0.2, 0.8, 0.2, 1) forwards,
      chip-float 6s calc(var(--delay) + 0.7s) ease-in-out infinite;
  }
  .chips :global(.chip-0) {
    top: 9%;
    right: 6%;
  }
  .chips :global(.chip-1) {
    top: 38%;
    left: 5%;
  }
  .chips :global(.chip-2) {
    top: 52%;
    right: 5%;
    animation-duration: 0.7s, 7s;
  }
  .chip-icon {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 0.625rem;
    color: #fff;
    background: var(--k-brand);
  }
  .chip-text {
    display: grid;
    line-height: 1.25;
  }
  .chip-text strong {
    font-family: var(--k-font-display);
    font-size: 0.9375rem;
  }
  .chip-text span {
    font-size: 0.75rem;
    color: rgb(214 218 245 / 0.75);
  }
  @keyframes chip-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes chip-float {
    50% {
      transform: translateY(-6px);
    }
  }

  /* The headline on frosted glass over the robot's chest (reference: a glass band at the foot). */
  .scene :global(.band) {
    position: absolute;
    left: 0.75rem;
    right: 0.75rem;
    bottom: 0.75rem;
    z-index: 2;
    padding: clamp(1rem, 2.2vw, 1.75rem) clamp(1.25rem, 2.6vw, 2.25rem) 1rem;
    border-radius: 1.125rem;
  }
  .headline {
    margin: 0;
    font-family: var(--k-font-display);
    font-size: clamp(2rem, 3.8vw, 3.5rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.03em;
    color: #f5f6ff;
    text-wrap: balance;
  }
  .sub {
    margin: 0.75rem 0 0;
    max-width: 46ch;
    color: rgb(214 218 245 / 0.8);
    line-height: 1.5;
  }
  .status {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    margin: 1rem 0 0;
    padding-top: 0.75rem;
    font-size: 0.75rem;
    color: rgb(214 218 245 / 0.6);
    border-top: 1px solid rgb(255 255 255 / 0.08);
  }
  .secure {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    color: #3ddbb4;
  }
  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 8px currentColor;
  }

  @media (prefers-reduced-motion: reduce) {
    .chips :global(.chip) {
      opacity: 1;
      animation: none;
    }
  }

  @media (max-width: 960px) {
    .login {
      padding: 0;
      place-items: stretch;
    }
    .card {
      grid-template-columns: 1fr;
      border-radius: 0;
      border: 0;
      min-height: 100dvh;
    }
    .scene {
      order: -1;
      min-height: 0;
      height: 52dvh;
    }
    .chips :global(.chip-1) {
      display: none;
    }
    .scene :global(.band) {
      padding: 0.875rem 1rem;
    }
    .status {
      display: none;
    }
    .sub {
      font-size: 0.875rem;
    }
    .brand {
      display: none;
    }
    .side {
      padding: 0.5rem 0.75rem 1rem;
    }
    .form {
      max-width: none;
      margin: 0;
      padding: 0.5rem 0 1.5rem;
    }
  }
</style>
