<!--
  The plans of the hosted service: three columns, a monthly or yearly price, and what to know
  before paying.

    Plans
    Plans are per Discord server …                    ( Monthly | Yearly )
    ┌ Free ─────────┐ ┌ Plus ─────────┐ ┌ Pro ──────────┐
    │ $0            │ │ $5 a month    │ │ $12 a month   │
    │ · features    │ │ · features    │ │ 7-day trial   │
    │ [ Start ]     │ │ [ Choose ]    │ │ [ Choose ]    │
    └───────────────┘ └───────────────┘ └───────────────┘
    Good to know · Frequent questions

  The period is two radio buttons, so it works with the keyboard and without JavaScript the page
  still shows the monthly price.
-->
<script lang="ts">
  import { Button, Icon } from "tallao";

  import { SITE_COPY } from "#lib/site/copy.ts";
  import { MEMBERSHIP_FEE_PERCENT, PLANS, price } from "#lib/site/plans.ts";

  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();

  const t = $derived(SITE_COPY[data.locale]);
  const p = $derived(t.pricing);
  const base = __KTG_BASE__;

  let period = $state<"monthly" | "yearly">("monthly");
</script>

<svelte:head>
  <title>{p.title}</title>
  <meta name="description" content={p.description} />
  <meta property="og:title" content={p.title} />
  <meta property="og:description" content={p.description} />
</svelte:head>

<div class="wrap">
  <header class="head k-hatch">
    <div>
      <h1>{p.h1}</h1>
      <p>{p.lead}</p>
    </div>
    <fieldset class="period">
      <legend class="k-sr">{p.billing}</legend>
      <label><input type="radio" name="period" value="monthly" bind:group={period} /><span>{p.monthly}</span></label>
      <label><input type="radio" name="period" value="yearly" bind:group={period} /><span>{p.yearly}</span></label>
    </fieldset>
  </header>

  <ul class="plans">
    {#each PLANS as plan (plan.id)}
      {@const text = p.plans[plan.id]}
      <li class="plan k-cut" class:pro={plan.id === "pro"}>
        <h2>{text.name}</h2>
        <p class="for">{text.for}</p>
        <p class="price">
          {#if plan.monthly === 0}
            <span class="k-readout">{p.free}</span>
          {:else}
            <span class="k-readout">{price(period === "monthly" ? plan.monthly : plan.yearly, data.locale)}</span>
            <span class="per">{period === "monthly" ? p.perMonth : p.perYear}</span>
          {/if}
        </p>
        <p class="under">
          {#if plan.monthly === 0}&nbsp;{:else if period === "yearly"}{p.yearlyNote}{:else if plan.trialDays}{p.trial(plan.trialDays)}{:else}&nbsp;{/if}
        </p>
        <Button variant={plan.id === "pro" ? "primary" : "outline"} href={`${base}/login`} block>{plan.monthly === 0 ? p.start : p.choose(text.name)}</Button>
        <ul class="features">
          {#each text.features as feature (feature)}
            <li><Icon name="check" size={16} />{feature}</li>
          {/each}
        </ul>
      </li>
    {/each}
  </ul>

  <section class="notes" aria-labelledby="notes-title">
    <h2 id="notes-title">{p.notesTitle}</h2>
    <ul>
      {#each p.notes as note, i (i)}
        <li>{typeof note === "function" ? note(MEMBERSHIP_FEE_PERCENT) : note}</li>
      {/each}
    </ul>
  </section>

  <section class="faq" aria-labelledby="faq-title">
    <h2 id="faq-title">{p.faqTitle}</h2>
    <dl>
      {#each p.faq as item (item.q)}
        <div>
          <dt>{item.q}</dt>
          <dd>{item.a}</dd>
        </div>
      {/each}
    </dl>
  </section>
</div>

<style>
  .wrap {
    display: grid;
    gap: clamp(2.5rem, 6vw, 4rem);
    max-width: 72rem;
    margin: 0 auto;
    padding: clamp(2.5rem, 6vw, 4.5rem) clamp(1rem, 4vw, 2.5rem) 0;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.25rem 2rem;
  }
  .head div {
    display: grid;
    gap: 0.625rem;
  }
  h1 {
    font-size: clamp(2rem, 5vw, 3.25rem);
    line-height: 1.05;
    letter-spacing: -0.03em;
  }
  p {
    margin: 0;
    line-height: 1.6;
    color: rgb(var(--ta-text-dim));
  }
  .head p {
    max-width: 38rem;
    font-size: 1.0625rem;
  }

  .period {
    display: inline-flex;
    gap: 0.25rem;
    margin: 0;
    padding: 0.25rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: 999px;
    background: rgb(var(--ta-surface) / 0.7);
  }
  .period label {
    position: relative;
    display: inline-flex;
    cursor: pointer;
  }
  .period input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .period span {
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 1.125rem;
    border-radius: 999px;
    font-size: 0.9375rem;
    color: rgb(var(--ta-text-dim));
  }
  .period input:checked + span {
    background: rgb(var(--ta-accent));
    color: rgb(var(--ta-on-accent));
    font-weight: 600;
  }
  .period input:focus-visible + span {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }

  .plans {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17.5rem), 1fr));
    gap: 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .plan {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    padding: clamp(1.25rem, 3vw, 1.75rem);
    border-radius: var(--k-radius);
  }
  .plan.pro {
    --k-edge: var(--ta-accent) / 0.5;
  }
  .plan h2 {
    font-size: 1.375rem;
  }
  .for {
    min-height: 3.2em;
  }
  .price {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin-top: 0.5rem;
    color: rgb(var(--ta-text));
  }
  .price .k-readout {
    font-size: 2.5rem;
    line-height: 1;
  }
  .per {
    color: rgb(var(--ta-text-dim));
  }
  .under {
    margin-bottom: 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-subtle));
  }
  .features {
    display: grid;
    gap: 0.625rem;
    margin: 1.25rem 0 0;
    padding: 1.25rem 0 0;
    border-top: 1px solid rgb(var(--ta-border));
    list-style: none;
  }
  .features li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.625rem;
    align-items: start;
    line-height: 1.45;
    color: rgb(var(--ta-text-dim));
    font-size: 0.9375rem;
  }
  .features :global(svg) {
    margin-top: 0.2em;
    color: rgb(var(--ta-success));
  }

  .notes,
  .faq {
    display: grid;
    gap: 1rem;
    max-width: 48rem;
  }
  .notes h2,
  .faq h2 {
    font-size: 1.375rem;
  }
  .notes ul {
    display: grid;
    gap: 0.625rem;
    margin: 0;
    padding-left: 1.25rem;
    line-height: 1.6;
    color: rgb(var(--ta-text-dim));
  }
  dl {
    display: grid;
    gap: 1.25rem;
    margin: 0;
  }
  dt {
    font-weight: 600;
    color: rgb(var(--ta-text));
  }
  dd {
    margin: 0.25rem 0 0;
    line-height: 1.6;
    color: rgb(var(--ta-text-dim));
  }
</style>
