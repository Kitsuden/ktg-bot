<!--
  Custom commands: every blueprint (draft or published), whether it is on in this server, and
  the ways to start one (blank, a template, or the AI from inside the editor).
-->
<script lang="ts">
  import { tick } from "svelte";
  import { goto } from "$app/navigation";
  import { Badge, Button, DropdownMenu, HoldToConfirm, Icon, MenuItem, MenuLabel, Skeleton, Switch, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { entries } from "#lib/dc/model.ts";
  import type { BlueprintSummary, Template } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  const app = useKtg();
  const t = app.t;
  const c = t.commands;

  let bots = $state<BlueprintSummary[] | null>(null);
  let templates = $state<Template[]>([]);
  let busy = $state(false);
  /** The card that asks before its blueprint is deleted (in place, not in a dialog). */
  let removing = $state<string | null>(null);

  $effect(() => {
    app.api.blueprints().then((b) => (bots = b), (e) => toast.error(messageOf(e)));
    app.api.templates().then((x) => (templates = x), () => (templates = []));
    // Publishing from the editor may have switched blueprints on: read the server's modules again.
    app.reloadModules().catch(() => {});
  });

  const onHere = (id: string) => app.module(`blueprint-${id}`)?.enabled ?? false;
  const count = (b: BlueprintSummary) => (b.definition ? entries(b.definition).length : null);

  async function create(fn: () => Promise<{ id: string }>) {
    busy = true;
    try {
      const b = await fn();
      await goto(app.href(`commands/${b.id}`));
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      busy = false;
    }
  }
  const blank = () =>
    create(() =>
      app.api.createBlueprint({
        name: `${c.newName} ${(bots?.length ?? 0) + 1}`,
        definition: { commands: [{ name: "hello", description: "Say hello", steps: [{ do: "reply", content: "Hello, {{user.mention}}!", ephemeral: true }] }] },
      })
    );

  async function toggle(b: BlueprintSummary, on: boolean) {
    if (!app.guildId) return;
    const id = `blueprint-${b.id}`;
    try {
      if (!app.module(id)) await app.reloadModules();
      await app.toggle(id, on);
      toast.success(on ? t.modules.turnedOn(b.name) : t.modules.turnedOff(b.name));
    } catch (e) {
      toast.error(messageOf(e));
    }
  }

  /** Focus inside a card: the safe Cancel when it asks, its menu when it stops asking. */
  async function focusIn(id: string, selector: string) {
    await tick();
    // After the menu closes, which hands focus back to its trigger.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-bot="${id}"] ${selector}`)?.focus());
  }
  function ask(b: BlueprintSummary) {
    removing = b.id;
    void focusIn(b.id, "[data-cancel]");
  }
  function cancel(b: BlueprintSummary) {
    removing = null;
    void focusIn(b.id, "[data-more]");
  }

  async function remove(b: BlueprintSummary) {
    try {
      await app.api.deleteBlueprint(b.id);
      bots = bots?.filter((x) => x.id !== b.id) ?? null;
      toast.success(c.deleted);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      removing = null;
    }
  }
</script>

<svelte:head><title>{t.nav.commands} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{c.title}</h1>
  </div>
  <div class="tools">
    <DropdownMenu label={c.templates} placement="bottom-end">
      {#snippet trigger(props)}<Button {...props} variant="outline">{c.fromTemplate}<Icon name="chevron-down" size={15} /></Button>{/snippet}
      <MenuLabel>{c.templates}</MenuLabel>
      {#each templates as tpl (tpl.id)}
        <MenuItem onSelect={() => create(() => app.api.installTemplate(tpl.id))}>{tpl.name}</MenuItem>
      {/each}
    </DropdownMenu>
    <Button variant="primary" loading={busy} onclick={blank}><Icon name="plus" size={16} />{c.new}</Button>
  </div>
</header>

{#if !bots}
  <div class="grid">{#each [0, 1, 2] as i (i)}<Skeleton height="9rem" />{/each}</div>
{:else if !bots.length}
  <section class="empty k-cut ta-cut">
    <h2>{c.empty}</h2>
    <p>{c.emptyHint}</p>
    <div class="tpls">
      {#each templates as tpl (tpl.id)}
        <button type="button" class="tpl k-cut ta-cut k-cut-sm ta-cut-sm k-spot ta-lock" onclick={() => create(() => app.api.installTemplate(tpl.id))}>
          <strong>{tpl.name}</strong>
          <span>{tpl.description}</span>
        </button>
      {/each}
    </div>
  </section>
{:else}
  <ul class="grid k-stagger">
    {#each bots as b (b.id)}
      {@const on = onHere(b.id)}
      {@const n = count(b)}
      <li class="bot k-cut ta-cut k-spot ta-lock" class:on data-bot={b.id}>
        {#if removing === b.id}
          <!-- Delete asks in place: the question names what is lost, and only a hold deletes. -->
          <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
          <div class="ask" role="group" aria-labelledby={`ask-${b.id}`} onkeydown={(e) => e.key === "Escape" && (e.preventDefault(), cancel(b))}>
            <p id={`ask-${b.id}`}>{c.deleteConfirm(b.name)}</p>
            <div class="ask-acts">
              <Button variant="ghost" size="sm" data-cancel="" onclick={() => cancel(b)}>{t.cancel}</Button>
              <HoldToConfirm tone="danger" onconfirm={() => remove(b)}>
                {#snippet icon()}<Icon name="trash" size={15} />{/snippet}
                {t.holdDelete}
              </HoldToConfirm>
            </div>
          </div>
        {:else}
        <div class="top">
          <span class="chip" aria-hidden="true"><Icon name="slash" size={18} /></span>
          <h2><a href={app.href(`commands/${b.id}`)}>{b.name}</a></h2>
          <DropdownMenu label={b.name} placement="bottom-end">
            {#snippet trigger(props)}<button {...props} type="button" class="more" data-more="" aria-label={b.name}><Icon name="more" size={18} strokeWidth={3} /></button>{/snippet}
            <MenuItem onSelect={() => goto(app.href(`commands/${b.id}`))}>{t.edit}</MenuItem>
            <MenuItem variant="danger" onSelect={() => ask(b)}>{t.delete}</MenuItem>
          </DropdownMenu>
        </div>
        {#if b.description}<p>{b.description}</p>{/if}
        <div class="foot">
          <Badge variant={b.status === "published" ? "success" : "default"} size="sm">{b.status === "published" ? c.published : c.draft}</Badge>
          <span class="meta k-readout">{c.revision(b.revision)}{n != null ? ` · ${c.entries(n)}` : ""}</span>
          {#if b.status === "published"}
            <span class="switch">
              <Switch checked={on} variant="liquid" label={c.onHere} onchange={(v: boolean) => toggle(b, v)} />
            </span>
          {:else}
            <a class="publish-first" href={app.href(`commands/${b.id}`)} aria-label={c.publishFirstOf(b.name)}>{c.publishFirst}</a>
          {/if}
        </div>
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<style>
  .tools {
    display: flex;
    gap: 0.625rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(19rem, 1fr));
    gap: 0.875rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bot {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 1rem 1.125rem;
  }
  .ask {
    display: grid;
    gap: 0.875rem;
    align-content: center;
    height: 100%;
  }
  .ask p {
    margin: 0;
    font-size: 0.9375rem;
    line-height: 1.5;
    color: rgb(var(--ta-text));
  }
  .ask-acts {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .bot.on {
    --k-edge: var(--ta-accent);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .chip {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--ta-accent-2));
    background: rgb(var(--ta-accent-2) / 0.1);
    border-radius: var(--ta-radius);
  }
  h2 {
    flex: 1;
    min-width: 0;
    font-size: 1.0625rem;
  }
  h2 a {
    color: inherit;
    text-decoration: none;
  }
  h2 a:hover {
    color: rgb(var(--ta-accent));
  }
  /* The whole card opens the editor (as a module card does); the menu, the switch and the draft's
     link sit above that area. The focus ring goes on the card. */
  h2 a::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
  }
  h2 a:focus-visible {
    outline: none;
  }
  .bot:has(h2 a:focus-visible) {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 3px;
  }
  .top :global(.more),
  .switch,
  .publish-first {
    position: relative;
    z-index: 3;
  }
  .bot p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.625rem;
    margin-top: auto;
    padding-top: 0.5rem;
  }
  .meta {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .switch {
    margin-left: auto;
    display: inline-flex;
  }
  /* A draft cannot be turned on: the card says what to do instead of greying a switch. */
  .publish-first {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    min-height: 2.75rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: rgb(var(--ta-accent));
    text-underline-offset: 3px;
  }
  .more {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .more:hover {
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
  }

  .empty {
    display: grid;
    gap: 0.75rem;
    padding: 1.75rem;
  }
  .empty h2 {
    font-size: 1.25rem;
  }
  .empty p {
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
  .tpls {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: 0.75rem;
    margin-top: 0.5rem;
  }
  .tpl {
    display: grid;
    gap: 0.25rem;
    padding: 0.875rem 1rem;
    font: inherit;
    text-align: left;
    color: inherit;
    cursor: pointer;
  }
  .tpl:hover {
    --k-edge: var(--ta-accent);
  }
  .tpl span {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .more {
      width: 2.75rem;
      height: 2.75rem;
    }
    h2 a {
      display: inline-flex;
      align-items: center;
      min-height: 2.75rem;
    }
  }
</style>
