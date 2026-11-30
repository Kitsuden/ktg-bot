<!--
  One module: its settings as a form (from the module's own schema), what members will see, and
  what it needs from Discord.

    ← Módulos
    [chip] Bienvenida                                              [on in this server ◉]
    ┌ settings ─────────────────────────────┬ what it looks like ───────────┐
    │ channel ▾  message ▭                  │ # bienvenida  KTG Bot  APP     │
    │                                       │ ¡Bienvenido, @nova!            │
    │                                       ├ what it needs from Discord ────┤
    └───────────────────────────────────────┴────────────────────────────────┘
    [save bar: unsaved changes · Cancel · Save (and turn on)]

  `?on=1` comes from a switch whose module lacked settings: saving then turns it on.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { Alert, Badge, Button, Icon, SaveBar, SchemaForm, Skeleton, Switch, toast, type JsonSchema } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { render } from "#lib/dc/model.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import DiscordMessage from "#lib/ktg/DiscordMessage.svelte";
  import { hasSettings, iconOf, missingRequired, moduleText, privilegedOf } from "#lib/ktg/modules.ts";
  import { dress, messageFields, localizeTitles } from "#lib/ktg/schema.ts";

  import type { PageProps } from "./$types";

  let { params }: PageProps = $props();
  const app = useKtg();
  const t = app.t;

  const module = $derived(app.module(params.module));
  const text = $derived(module ? moduleText(module, app.locale) : null);
  const schema = $derived(module ? dress(localizeTitles(module.configSchema as JsonSchema, app.locale), app.channels, app.roles, "", { voice: t.voiceWord }) : null);
  const needs = $derived(module ? privilegedOf(module.intents) : []);
  const turnOn = $derived(page.url.searchParams.get("on") === "1" && !module?.enabled);
  const typedIds = $derived(!app.channels && !!module && JSON.stringify(module.configSchema).includes("15,20"));

  // The form's value; `base` is what was saved, to know when something changed.
  let value = $state<Record<string, unknown>>({});
  let base = $state("");
  let formKey = $state(0);
  let saving = $state(false);
  let error = $state("");
  const stable = (v: unknown) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x));
  const dirty = $derived(!!base && stable(value) !== base);

  // A new module (or the same one after a save elsewhere) restarts the form.
  $effect(() => {
    const m = module;
    if (!m) return;
    untrack(() => reset());
  });
  function reset() {
    if (!module) return;
    value = JSON.parse(JSON.stringify(module.config));
    base = "";
    formKey++;
    // SchemaForm fills the schema's defaults in on mount: what it shows then is the starting point.
    queueMicrotask(() => setTimeout(() => (base = stable(value))));
  }

  async function save(v: Record<string, unknown>) {
    if (!module) return;
    saving = true;
    error = "";
    try {
      await app.saveModule(module.id, v, turnOn ? true : undefined);
      base = stable(v);
      toast.success(turnOn ? t.modules.turnedOn(text!.name) : t.saved);
    } catch (e) {
      error = messageOf(e);
    } finally {
      saving = false;
    }
  }

  async function toggle(on: boolean) {
    if (!module) return;
    if (on && missingRequired({ ...module, config: value }).length) {
      toast.info(t.modules.needsSetup(text!.name));
      return;
    }
    try {
      if (on && dirty) await save(value);
      else await app.toggle(module.id, on);
      toast.success(on ? t.modules.turnedOn(text!.name) : t.modules.turnedOff(text!.name));
    } catch (e) {
      toast.error(messageOf(e));
    }
  }

  // ── Preview: each message setting, filled with sample values ──
  const sample = $derived({
    user: { mention: "@nova", name: "nova", id: "400000000000000001" },
    server: { name: app.guild?.name ?? "Arena Lab", members: "1,284" },
    guild: { name: app.guild?.name ?? "Arena Lab" },
    member: { mention: "@nova", name: "nova" },
    inviter: { mention: "@kaiser_fgc", count: 11 },
    level: 12,
    xp: 14400,
    coins: 1350,
    channel: { mention: "#general", name: "general" },
  });
  const previews = $derived.by(() => {
    if (!schema) return [];
    return messageFields(schema).map((f) => {
      const raw = value[f.key];
      const tpl = typeof raw === "string" && raw ? raw : String((schema.properties?.[f.key]?.default as string | undefined) ?? "");
      const channelId = f.channelKey ? String(value[f.channelKey] ?? "") : "";
      const channel = app.channels?.find((c) => c.id === channelId)?.name ?? (channelId ? channelId : null);
      return { ...f, content: tpl ? render(tpl, sample) : "", channel, dm: /dm/i.test(f.key) };
    }).filter((p) => p.content);
  });
</script>

<svelte:head><title>{text?.name ?? t.nav.modules} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

{#if app.modulesLoading}
  <Skeleton height="2rem" width="16rem" />
  <div class="layout"><Skeleton height="24rem" /><Skeleton height="16rem" /></div>
{:else if !module || !text || !schema}
  <p class="missing">{t.module.notFound} <a href={app.href("modules")}>{t.module.back}</a></p>
{:else}
  <a class="back" href={app.href("modules")}><Icon name="arrow-left" size={16} />{t.module.back}</a>

  <header class="head">
    <span class="chip k-cut k-cut-sm" class:on={module.enabled} aria-hidden="true"><Icon name={iconOf(module.id)} size={22} /></span>
    <div class="title">
      <h1>{text.name}</h1>
      <p>{text.description}</p>
      <a class="ask" href={`${app.href("agent")}?q=${encodeURIComponent(t.agent.editPrompt(text.name))}`}><Icon name="sparkle" size={14} />{t.agent.editInChat}</a>
    </div>
    <div class="power k-cut" class:on={module.enabled}>
      <Switch checked={module.enabled} label={t.module.enabled} disabled={app.isPremiumOnly(module.id) && !module.enabled} onchange={(on: boolean) => toggle(on)} />
    </div>
  </header>

  {#if app.isPremiumOnly(module.id)}
    <Alert variant="warning">{t.modules.premiumHint}</Alert>
  {/if}

  <div class="layout">
    <section class="settings k-cut" aria-labelledby="settings-title">
      <h2 id="settings-title" class="k-section-title">{t.module.settings}</h2>
      {#if typedIds}<p class="note"><Icon name="info" size={15} /> {t.module.typedIds}</p>{/if}
      {#if hasSettings(module)}
        {#key formKey}
          <SchemaForm id="module-form" {schema} bind:value showSubmit={false} onsubmit={(v) => save(v)} />
        {/key}
      {:else}
        <p class="note">{t.module.noSettings}</p>
      {/if}
    </section>

    <aside>
      {#if previews.length}
        <section class="panel k-cut" aria-labelledby="preview-title">
          <h2 id="preview-title" class="k-section-title">{t.module.preview}</h2>
          <p class="note">{t.module.previewHint}</p>
          <div class="previews">
            {#each previews as p (p.key)}
              <div>
                <span class="label">{p.title}</span>
                <DiscordMessage content={p.content} channel={p.channel} dm={p.dm} time={t.preview.today} />
              </div>
            {/each}
          </div>
        </section>
      {/if}

      {#if needs.length}
        <section class="panel k-cut warn" aria-labelledby="needs-title">
          <h2 id="needs-title" class="k-section-title">{t.module.needsTitle}</h2>
          <ul class="needs">
            {#each needs as n (n)}<li><Badge variant="warning" size="sm">{t.modules.needs[n]}</Badge></li>{/each}
          </ul>
          <p class="note">{t.modules.needsHint}</p>
        </section>
      {/if}

      {#if module.panels.length}
        <section class="panel k-cut" aria-labelledby="panels-title">
          <h2 id="panels-title" class="k-section-title">{t.module.panelsTitle}</h2>
          <ul class="needs">
            {#each module.panels as p (p)}<li><code>{p}</code></li>{/each}
          </ul>
          <Button variant="outline" size="sm" href={app.href(`panels?module=${module.id}`)}>{t.module.postPanel}</Button>
        </section>
      {/if}
    </aside>
  </div>

  {#if hasSettings(module)}
    <SaveBar
      form="module-form"
      sticky
      dirty={dirty || turnOn}
      {saving}
      {error}
      saveLabel={turnOn ? t.module.saveAndOn : t.save}
      cancelLabel={t.cancel}
      dirtyText={t.module.dirty}
      onCancel={dirty ? reset : undefined}
      disableWhenClean
    />
  {/if}
{/if}

<style>
  .ask {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.375rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-accent-2));
    text-decoration: none;
  }
  .ask:hover {
    text-decoration: underline;
  }
  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    margin-bottom: 1rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    text-decoration: none;
  }
  .back:hover {
    color: rgb(var(--ta-accent));
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.25rem;
    margin-bottom: 1.5rem;
  }
  .chip {
    display: grid;
    place-items: center;
    width: 3.25rem;
    height: 3.25rem;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-elevated));
  }
  .chip.on {
    --k-edge: var(--ta-accent);
    color: rgb(var(--ta-accent));
    background: rgb(var(--ta-accent) / 0.12);
  }
  .title {
    flex: 1;
    min-width: 16rem;
  }
  h1 {
    font-size: clamp(1.625rem, 2.4vw, 2.125rem);
  }
  .title p {
    max-width: 62ch;
    margin: 0.375rem 0 0;
    color: rgb(var(--ta-text-dim));
  }
  .power {
    padding: 0.75rem 1rem;
  }
  .power.on {
    --k-edge: var(--ta-accent);
    background: rgb(var(--ta-accent) / 0.08);
  }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(18rem, 25rem);
    gap: 1.25rem;
    align-items: start;
    margin-top: 1rem;
    margin-bottom: 5rem;
  }
  .settings {
    padding: 1.25rem 1.5rem 1.5rem;
  }
  aside {
    display: grid;
    gap: 1rem;
    position: sticky;
    top: 0;
  }
  .panel {
    padding: 1.125rem 1.25rem;
  }
  .panel.warn {
    --k-edge: var(--ta-warning);
  }
  .note {
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    margin: 0 0 1rem;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .previews {
    display: grid;
    gap: 0.875rem;
  }
  .label {
    display: block;
    margin-bottom: 0.375rem;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .needs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }
  .missing a {
    color: rgb(var(--ta-accent));
  }

  @media (max-width: 1000px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
    aside {
      position: static;
    }
  }
</style>
