<!--
  Live panels: messages the bot posted and keeps redrawing (a role menu, the tickets button, a
  scoreboard). Post one from a module that is on, and redraw them all when something changed.
-->
<script lang="ts">
  import { page } from "$app/state";
  import { Button, Field, Icon, InlineConfirm, Input, Select, Skeleton, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { LivePanel } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;
  const p = t.panels;

  let panels = $state<LivePanel[] | null>(null);
  let moduleId = $state(page.url.searchParams.get("module") ?? "");
  let panelId = $state("");
  let channelId = $state("");
  /** Shown once a post is tried without a channel. */
  let channelError = $state("");
  let posting = $state(false);
  let refreshing = $state(false);

  const load = () => app.guildId && app.api.panels(app.guildId).then((x) => (panels = x), (e) => toast.error(messageOf(e)));
  $effect(() => {
    void app.guildId;
    load();
  });

  const withPanels = $derived(app.modules.filter((m) => m.enabled && m.panels.length));
  const chosen = $derived(withPanels.find((m) => m.id === moduleId) ?? withPanels[0]);
  $effect(() => {
    if (chosen && !chosen.panels.includes(panelId)) panelId = chosen.panels[0];
  });
  const textChannels = $derived(app.channels?.filter((c) => (c.kind ?? "text") === "text") ?? null);

  const nameOf = (id: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : id;
  };
  const channelName = (id: string) => app.channels?.find((c) => c.id === id)?.name ?? id;
  const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat(app.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : p.never);

  async function post(e: SubmitEvent) {
    e.preventDefault();
    if (!app.guildId || !chosen) return;
    if (!channelId) {
      channelError = p.chooseChannel;
      return;
    }
    posting = true;
    try {
      await app.api.postPanel(app.guildId, chosen.id, panelId, channelId);
      toast.success(p.posted);
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      posting = false;
    }
  }

  // ── Take one down: its message is deleted in Discord (it can be posted again) ──
  /** The panel being taken down, by its message id. */
  let removing = $state<string | null>(null);
  async function remove(x: LivePanel) {
    if (!app.guildId) return;
    removing = x.messageId;
    try {
      await app.api.removePanel(app.guildId, x.messageId);
      toast.success(p.removed);
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      removing = null;
    }
  }
  const jump = (x: LivePanel) => `https://discord.com/channels/${x.guildId}/${x.channelId}/${x.messageId}`;

  async function refresh(moduleId?: string) {
    if (!app.guildId) return;
    refreshing = true;
    try {
      toast.success(p.refreshed(await app.api.refreshPanels(app.guildId, moduleId)));
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      refreshing = false;
    }
  }
</script>

<svelte:head><title>{t.nav.panels} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{p.title}</h1>
  </div>
  <Button variant="outline" loading={refreshing} disabled={!panels?.length} onclick={() => refresh()}><Icon name="refresh" size={16} />{p.refresh}</Button>
</header>

<section class="post k-cut ta-cut" aria-labelledby="post-title">
  <h2 id="post-title" class="k-section-title">{p.post}</h2>
  {#if withPanels.length && chosen}
    <form onsubmit={post}>
      <Field label={p.module}>
        <Select value={chosen.id} options={withPanels.map((m) => ({ value: m.id, label: moduleText(m, app.locale).name }))} onchange={(e: Event) => (moduleId = (e.currentTarget as HTMLSelectElement).value)} />
      </Field>
      <Field label={p.panel}>
        <Select value={panelId} options={chosen.panels.map((x) => ({ value: x, label: p.panelName(x) }))} onchange={(e: Event) => (panelId = (e.currentTarget as HTMLSelectElement).value)} />
      </Field>
      <Field label={p.channel} required error={channelError}>
        {#if textChannels}
          <Select value={channelId} placeholder="#…" options={textChannels.map((c) => ({ value: c.id, label: `#${c.name}` }))} onchange={(e: Event) => ((channelId = (e.currentTarget as HTMLSelectElement).value), (channelError = ""))} />
        {:else}
          <Input bind:value={channelId} oninput={() => (channelError = "")} required pattern={"\\d{15,20}"} inputmode="numeric" />
        {/if}
      </Field>
      <Button type="submit" variant="primary" loading={posting}>{p.post}</Button>
    </form>
  {:else}
    <p class="note">{p.noneAvailable}</p>
  {/if}
</section>

{#if !panels}
  <Skeleton height="10rem" />
{:else if !panels.length}
  <p class="note">{p.empty}</p>
{:else}
  <ul class="list">
    {#each panels as x (x.messageId)}
      <li class="row k-cut ta-cut k-cut-sm ta-cut-sm">
        <span class="pulse" aria-hidden="true"></span>
        <div class="what">
          <strong>{nameOf(x.moduleId)}</strong>
          <span>{p.panelName(x.panelId)}</span>
        </div>
        <span class="where">#{channelName(x.channelId)}</span>
        <span class="drawn"><span class="label">{p.lastDraw}</span>{when(x.refreshedAt)}</span>
        <div class="acts">
          <Button size="sm" variant="ghost" href={jump(x)} target="_blank" rel="noopener" ariaLabel={p.openFor(nameOf(x.moduleId), channelName(x.channelId))}><Icon name="external" size={15} /></Button>
          <Button size="sm" variant="ghost" ariaLabel={p.refreshFor(nameOf(x.moduleId))} onclick={() => refresh(x.moduleId)}><Icon name="refresh" size={15} /></Button>
          <!-- Asks in place: "¿Retirar este panel? [Retirar panel] [Cancelar]". -->
          <InlineConfirm tone="danger" size="sm" question={p.removeTitle} confirmLabel={p.remove} cancelLabel={t.cancel} disabled={removing === x.messageId} onconfirm={() => remove(x)}>
            <Icon name="trash" size={15} /><span class="k-sr">{p.removeFor(nameOf(x.moduleId), channelName(x.channelId))}</span>
          </InlineConfirm>
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .acts { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0.25rem; }
  .post {
    padding: 1.25rem 1.5rem 1.5rem;
    margin-bottom: 2rem;
  }
  form {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 0.875rem;
  }
  .note {
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
  .list {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: grid;
    grid-template-columns: auto minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.2fr) auto;
    align-items: center;
    gap: 1rem;
    padding: 0.75rem 1rem;
  }
  .pulse {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: rgb(var(--ta-success));
    box-shadow: 0 0 8px rgb(var(--ta-success));
  }
  .what {
    display: grid;
    min-width: 0;
  }
  .what span,
  .label {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .where {
    color: rgb(var(--ta-accent));
  }
  .drawn {
    display: grid;
    font-size: 0.875rem;
  }
  @media (max-width: 900px) {
    form {
      grid-template-columns: minmax(0, 1fr);
    }
    .row {
      grid-template-columns: auto minmax(0, 1fr) auto;
    }
    .where,
    .drawn {
      grid-column: 2;
    }
  }

  /* Touch screens: the redraw button is square at 44px. */
  @media (pointer: coarse) {
    .row :global(.ta-btn) {
      min-width: 2.75rem;
    }
  }
</style>
