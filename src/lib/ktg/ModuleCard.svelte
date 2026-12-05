<!--
  One module as a card: what it is, whether it is on, and what it needs. The switch turns it on
  right there; a module whose required settings are empty goes to its page first. Turning one on
  sends a single neon sweep along the card's edge: the catalog's one moving moment.
-->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { Badge, EdgeLight, Icon, Switch, toast } from "tallao";
  import { play } from "tallao/sound";

  import { messageOf } from "#lib/dc/api.ts";
  import type { GuildModule } from "#lib/dc/types.ts";

  import { useKtg } from "./app.svelte.ts";
  import { EE_COPY } from "./ee-copy.ts";
  import { eePlanOf, iconOf, missingRequired, moduleText, privilegedOf } from "./modules.ts";

  let { module, compact = false }: { module: GuildModule; compact?: boolean } = $props();

  const app = useKtg();
  const t = app.t;
  const text = $derived(moduleText(module, app.locale));
  const needs = $derived(privilegedOf(module.intents));
  const premium = $derived(app.isPremiumOnly(module.id));
  /** The paid plan a server needs for this module (Plus or Pro), if any. */
  const eePlan = $derived(eePlanOf(module.id));
  const ee = EE_COPY[app.locale];
  const href = $derived(app.href(`modules/${module.id}`));

  let powered = $state(false);
  let busy = $state(false);

  async function toggle(on: boolean) {
    // A tick that goes with the switch moving (tallao/sound stays silent until sound is turned on).
    play(on ? "toggleOn" : "toggleOff");
    if (on && missingRequired(module).length) {
      toast.info(t.modules.needsSetup(text.name));
      await goto(`${href}?on=1`);
      return;
    }
    busy = true;
    try {
      await app.toggle(module.id, on);
      if (on) {
        powered = false;
        requestAnimationFrame(() => (powered = true));
      }
      toast.success(on ? t.modules.turnedOn(text.name) : t.modules.turnedOff(text.name));
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      busy = false;
    }
  }
</script>

<article class="mod" class:on={module.enabled} class:powered onanimationend={(e) => e.target === e.currentTarget && (powered = false)}>
 <EdgeLight class="edge" color="accent" intensity={module.enabled ? 0.8 : 0.55}>
 <div class="card k-cut ta-cut k-spot ta-lock" class:compact>
  <div class="head">
    <span class="chip k-cut ta-cut k-cut-sm ta-cut-sm" aria-hidden="true"><Icon name={iconOf(module.id)} size={18} /></span>
    <h3><a {href}>{text.name}</a></h3>
    <span class="switch">
      <Switch
        variant="liquid"
        checked={module.enabled}
        ariaLabel={t.modules.toggle(text.name)}
        disabled={busy || (premium && !module.enabled)}
        onchange={(on: boolean) => toggle(on)}
      />
    </span>
  </div>
  {#if !compact}<p>{text.description}</p>{/if}
  {#if eePlan || premium || needs.length || module.panels.length}
    <div class="tags">
      {#if eePlan}<Badge variant={eePlan === "pro" ? "accent-2" : "info"} size="sm" title={ee.planHint(ee.plan[eePlan])}>{ee.plan[eePlan]}</Badge>{/if}
      {#if premium}<Badge variant="accent-2" size="sm" title={t.modules.premiumHint}>{t.modules.premiumOnly}</Badge>{/if}
      {#each needs as n (n)}<Badge size="sm" title={`${t.modules.needsWhy[n]?.[0] ?? ""} ${t.modules.needsHint}`}><Icon name="shield" size={12} />{t.modules.needs[n]}</Badge>{/each}
      {#if module.panels.length}<Badge size="sm">{t.modules.panels(module.panels.length)}</Badge>{/if}
    </div>
  {/if}
 </div>
 </EdgeLight>
</article>

<style>
  /* A module that is on keeps its cyan edge, with no halo: neon is for focus, the light under the
     pointer, and the power-on sweep (surface.css). The glow of that sweep lives on the wrapper. */
  .mod {
    display: flex;
    transition: filter var(--ta-duration-base) var(--ta-ease-out);
  }
  /* The border that leans toward the pointer (tallao's EdgeLight) follows the card's cut corners. */
  .mod :global(.edge) {
    flex: 1;
    display: flex;
    --ta-edge-radius: var(--ta-cut-bevel, 0.875rem) var(--ta-cut-round, 0.25rem);
    corner-shape: bevel round;
  }
  .mod :global(.edge::before),
  .mod :global(.edge::after) {
    corner-shape: inherit;
  }
  .card {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 1rem 1.125rem 1.125rem;
    transition:
      border-color var(--ta-duration-base) var(--ta-ease-out),
      box-shadow var(--ta-duration-base) var(--ta-ease-out),
      background var(--ta-duration-base) var(--ta-ease-out);
  }
  .card:hover {
    --k-edge: var(--ta-muted);
  }
  .card:focus-within {
    --k-edge: var(--ta-accent);
  }
  .on .card {
    --k-edge: var(--ta-accent);
    background: linear-gradient(160deg, rgb(var(--ta-accent) / 0.07), rgb(var(--ta-surface)) 45%);
  }

  .head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .chip {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-elevated));
  }
  .on .chip {
    --k-edge: var(--ta-accent);
    color: rgb(var(--ta-accent));
    background: rgb(var(--ta-accent) / 0.1);
  }
  h3 {
    flex: 1;
    min-width: 0;
    font-size: 1rem;
    line-height: 1.25;
  }
  h3 a {
    color: inherit;
    text-decoration: none;
  }
  /* The whole card is the link's target (the title alone was 19 px tall); the switch and the
     badges sit above it. The focus ring goes on the article: the card's cut corners clip it. */
  h3 a::after {
    content: "";
    position: absolute;
    inset: 0;
  }
  h3 a:focus-visible {
    outline: none;
  }
  .mod:has(h3 a:focus-visible) {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 3px;
  }
  .switch,
  .tags {
    position: relative;
    z-index: 1;
  }
  .switch {
    position: relative;
    z-index: 1;
    display: inline-flex;
  }
  h3 a:hover {
    color: rgb(var(--ta-accent));
  }
  p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .tags {
    position: relative;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: auto;
  }

  /* Power on: a cyan sweep runs along the top edge once. */
  .powered {
    animation: power-glow 900ms var(--ta-ease-out);
  }
  .head {
    position: relative;
  }
  .powered .card::before {
    content: "";
    position: absolute;
    top: -1px;
    transform: none;
    z-index: 2;
    left: -40%;
    width: 40%;
    height: 2px;
    background: linear-gradient(90deg, transparent, rgb(var(--ta-accent)), transparent);
    box-shadow: 0 0 12px rgb(var(--ta-accent));
    animation: sweep 700ms var(--ta-ease-out) forwards;
  }
  @keyframes sweep {
    to {
      left: 100%;
    }
  }
  @keyframes power-glow {
    0% {
      filter: drop-shadow(0 0 0 rgb(var(--ta-accent) / 0));
    }
    35% {
      filter: drop-shadow(0 0 18px rgb(var(--ta-accent) / 0.65));
    }
    100% {
      filter: drop-shadow(0 0 10px rgb(var(--ta-accent) / 0.16));
    }
  }
</style>
