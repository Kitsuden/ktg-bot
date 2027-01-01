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
  import {
    Alert,
    Badge,
    Button,
    ColorPicker,
    EmojiPicker,
    Icon,
    SaveBar,
    SchemaForm,
    SegmentCountdown,
    Skeleton,
    Switch,
    TimeWheel,
    WheelPicker,
    toast,
    type CustomEmoji,
    type JsonSchema,
  } from "tallao";
  import { play } from "tallao/sound";

  import { messageOf } from "#lib/dc/api.ts";
  import { render } from "#lib/dc/model.ts";
  import { emojiUrl, type GuildEmoji, type Schedule } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import DiscordMessage from "#lib/ktg/DiscordMessage.svelte";
  import { EE_COPY } from "#lib/ktg/ee-copy.ts";
  import EePanels from "#lib/ktg/EePanels.svelte";
  import LeaveGuard from "#lib/ktg/LeaveGuard.svelte";
  import { EE_PANELS, eePlanOf, hasSettings, iconOf, missingRequired, moduleText, privilegedOf } from "#lib/ktg/modules.ts";
  import { dress, messageFields, localizeTitles } from "#lib/ktg/schema.ts";

  import type { PageProps } from "./$types";

  let { params }: PageProps = $props();
  const app = useKtg();
  const t = app.t;

  const module = $derived(app.module(params.module));
  const ee = EE_COPY[app.locale];
  /** The paid plan a server needs for this module (Plus or Pro), if any. */
  const eePlan = $derived(eePlanOf(params.module));
  const text = $derived(module ? moduleText(module, app.locale) : null);
  const schema = $derived(module ? dress(localizeTitles(module.configSchema as JsonSchema, app.locale), app.channels, app.roles, "", { voice: t.voiceWord }) : null);
  const needs = $derived(module ? privilegedOf(module.intents) : []);
  const turnOn = $derived(page.url.searchParams.get("on") === "1" && !module?.enabled);
  // ── Settings drawn next to the form, with a picker made for them: a colour, an emoji, a time of
  // day, a day of the week. SchemaForm has no way to swap one field's control, so these leave its
  // schema and live under its fields, on the same `value`.
  type Kind = "color" | "emoji" | "time" | "day";
  const HHMM = String.raw`^([01]\d|2[0-3]):[0-5]\d$`;
  const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
  function kindOf(key: string, s: JsonSchema): Kind | null {
    if (s.enum || s.oneOf) return s.type === "string" && s.enum?.length === 7 && WEEK.every((d) => s.enum!.includes(d)) ? "day" : null;
    if (/colou?r$/i.test(key) && (s.type === "integer" || s.type === "string")) return "color";
    if (/emoji$/i.test(key) && s.type === "string") return "emoji";
    if (s.type === "string" && s.pattern === HHMM) return "time";
    return null;
  }
  const extras = $derived.by(() =>
    Object.entries(schema?.properties ?? {}).flatMap(([key, s]) => {
      const kind = kindOf(key, s);
      return kind ? [{ key, kind, s, title: s.title ?? key }] : [];
    })
  );
  /** The schema SchemaForm draws: the module's, without the settings drawn by hand. */
  const formSchema = $derived.by((): JsonSchema | null => {
    if (!schema || !extras.length) return schema;
    const out = new Set(extras.map((x) => x.key));
    return {
      ...schema,
      properties: Object.fromEntries(Object.entries(schema.properties ?? {}).filter(([k]) => !out.has(k))),
      required: schema.required?.filter((k) => !out.has(k)),
    };
  });

  // Colours: kon-dc keeps an embed colour as a number (0xEB459E), or as "#rrggbb".
  const hexOf = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? `#${Math.max(0, Math.min(0xffffff, v)).toString(16).padStart(6, "0")}` : typeof v === "string" && /^#?[0-9a-f]{6}$/i.test(v) ? `#${v.replace("#", "")}` : "#000000";
  function setColor(key: string, s: JsonSchema, hex: string) {
    const h = hex.replace("#", "").slice(0, 6);
    if (h.length === 6) value[key] = s.type === "integer" ? parseInt(h, 16) : `#${h}`;
  }
  /** The server's role colours, named by their role. */
  const swatches = $derived(
    (app.roles ?? [])
      .filter((r) => r.color)
      .filter((r, i, all) => all.findIndex((x) => x.color === r.color) === i)
      .map((r) => ({ value: r.color!, label: `@${r.name}` }))
  );

  // Emojis: the server's own ones in the picker's "Custom" tab; kon-dc stores one as `name:id`.
  let guildEmojis = $state<GuildEmoji[]>([]);
  $effect(() => {
    const g = app.guildId;
    if (!g || !extras.some((x) => x.kind === "emoji")) return;
    let live = true;
    app.api.emojis(g).then(
      (list) => live && (guildEmojis = list ?? []),
      () => live && (guildEmojis = [])
    );
    return () => {
      live = false;
    };
  });
  const customEmojis = $derived<CustomEmoji[]>(guildEmojis.filter((e) => e.available).map((e) => ({ id: e.id, name: e.name, url: emojiUrl(e) })));
  /** What an emoji setting holds, to show it: a custom emoji's picture, or the character. */
  function emojiOf(v: unknown): { url: string; name: string } | { char: string } | null {
    if (typeof v !== "string" || !v) return null;
    const m = /^<?a?:?(\w{2,32}):(\d{15,20})>?$/.exec(v);
    const found = m ? guildEmojis.find((e) => e.id === m[2]) : undefined;
    return found ? { url: emojiUrl(found), name: found.name } : m ? { char: `:${m[1]}:` } : { char: v };
  }

  // Days of the week by name, in the panel's language (1 January 2024 was a Monday).
  const dayName = (i: number) => new Intl.DateTimeFormat(app.locale, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i)));
  const days = $derived(WEEK.map((d, i) => ({ value: d, label: dayName(i) })));

  // ── The next time this module runs on its own, if the server has it scheduled ──
  let nextRun = $state<Schedule | null>(null);
  function loadNext() {
    const g = app.guildId;
    const id = params.module;
    if (!g) return;
    app.api.schedules(g).then(
      (list) => {
        if (app.guildId === g && params.module === id) nextRun = list.find((x) => x.moduleId === id && Date.parse(x.runAt) > Date.now()) ?? null;
      },
      () => (nextRun = null)
    );
  }
  $effect(() => {
    void app.guildId;
    void params.module;
    nextRun = null;
    untrack(loadNext);
  });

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
    // The settings drawn by hand start from their default too, as SchemaForm's do.
    for (const x of extras) if (value[x.key] === undefined && x.s.default !== undefined) value[x.key] = x.s.default;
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
    play(on ? "toggleOn" : "toggleOff");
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

  // ── Variables: a click puts one where the cursor was in a text setting ──
  const VARS = ["user.mention", "user.name", "server.name", "server.members"] as const;
  let field: HTMLInputElement | HTMLTextAreaElement | null = null;
  function remember(e: FocusEvent) {
    const el = e.target;
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === "text")) field = el;
  }
  async function insert(v: string) {
    const token = `{{${v}}}`;
    if (field?.isConnected) {
      field.focus();
      field.setRangeText(token, field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length, "end");
      field.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    await navigator.clipboard?.writeText(token).catch(() => {});
    toast.info(t.module.varCopied);
  }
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
    <span class="chip k-cut ta-cut k-cut-sm ta-cut-sm" class:on={module.enabled} aria-hidden="true"><Icon name={iconOf(module.id)} size={22} /></span>
    <div class="title">
      <h1>
        {text.name}
        {#if eePlan}<Badge variant={eePlan === "pro" ? "accent-2" : "info"} title={ee.planHint(ee.plan[eePlan])}>{ee.plan[eePlan]}</Badge>{/if}
      </h1>
      <a class="ask" href={`${app.href("agent")}?q=${encodeURIComponent(t.agent.editPrompt(text.name))}`}><Icon name="sparkle" size={14} />{t.agent.editInChat}</a>
    </div>
    <div class="power k-cut ta-cut" class:on={module.enabled}>
      <Switch variant="liquid" checked={module.enabled} label={t.module.enabled} disabled={app.isPremiumOnly(module.id) && !module.enabled} onchange={(on: boolean) => toggle(on)} />
    </div>
  </header>

  {#if app.isPremiumOnly(module.id)}
    <Alert variant="warning">{t.modules.premiumHint}</Alert>
  {/if}

  {#if EE_PANELS.has(module.id)}<EePanels {module} />{/if}

  <div class="layout">
    <section class="settings k-cut ta-cut" aria-labelledby="settings-title" onfocusin={remember}>
      <h2 id="settings-title" class="k-section-title">{t.module.settings}</h2>
      {#if typedIds}<p class="note"><Icon name="info" size={15} /> {t.module.typedIds}</p>{/if}
      {#if hasSettings(module)}
        {#key formKey}
          <SchemaForm id="module-form" schema={formSchema ?? schema} bind:value showSubmit={false} onsubmit={(v) => save(v)}>
            {#each extras as x (x.key)}
              <div class="extra">
                <span class="extra-label" id={`extra-${x.key}`}>{x.title}</span>
                {#if x.kind === "color"}
                  <ColorPicker inline={false} value={hexOf(value[x.key])} {swatches} ariaLabel={x.title} onchange={(hex: string) => setColor(x.key, x.s, hex)} />
                {:else if x.kind === "emoji"}
                  {@const shown = emojiOf(value[x.key])}
                  <EmojiPicker custom={customEmojis} onselect={(e) => (value[x.key] = e.url ? `${e.name}:${e.id}` : (e.char ?? e.id))}>
                    {#snippet trigger(props)}
                      <button type="button" class="emoji-pick" {...props} aria-label={t.module.pickEmoji(x.title)}>
                        {#if shown && "url" in shown}<img src={shown.url} alt={shown.name} width="22" height="22" />{:else if shown}<span class="emoji-char">{shown.char}</span>{/if}
                        <Icon name="chevron-down" size={14} />
                      </button>
                    {/snippet}
                  </EmojiPicker>
                {:else if x.kind === "time"}
                  <TimeWheel label={x.title} value={typeof value[x.key] === "string" && value[x.key] ? String(value[x.key]) : undefined} onchange={(v: string) => (value[x.key] = v)} />
                {:else}
                  <WheelPicker options={days} ariaLabel={x.title} value={String(value[x.key] ?? x.s.default ?? "mon")} onchange={(v: string | number) => (value[x.key] = String(v))} />
                {/if}
                {#if x.s.description && (x.kind === "time" || x.kind === "day")}<span class="extra-hint">{x.s.description}</span>{/if}
              </div>
            {/each}
          </SchemaForm>
        {/key}
      {:else}
        <p class="note">{t.module.noSettings}</p>
      {/if}
    </section>

    <aside>
      {#if nextRun}
        <section class="panel k-cut ta-cut" aria-labelledby="next-title">
          <h2 id="next-title" class="k-section-title">{t.module.nextRun}</h2>
          <SegmentCountdown until={nextRun.runAt} units={["days", "hours", "minutes"]} label={t.module.nextRun} locale={app.locale} size="sm" onend={loadNext} />
        </section>
      {/if}

      {#if previews.length}
        <section class="panel k-cut ta-cut" aria-labelledby="preview-title">
          <h2 id="preview-title" class="k-section-title">{t.module.preview}</h2>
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

      {#if previews.length}
        <section class="panel k-cut ta-cut" aria-labelledby="vars-title">
          <h2 id="vars-title" class="k-section-title">{t.module.varsTitle}</h2>
          <p class="note">{t.module.varsHint}</p>
          <ul class="vars">
            {#each VARS as v (v)}
              <li>
                <button type="button" class="var" onclick={() => insert(v)} aria-label={t.module.varAdd(t.module.vars[v])}>
                  <code>{`{{${v}}}`}</code><span>{t.module.vars[v]}</span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if needs.length}
        <section class="panel k-cut ta-cut warn" aria-labelledby="needs-title">
          <h2 id="needs-title" class="k-section-title">{t.module.needsTitle}</h2>
          <ul class="needs">
            {#each needs as n (n)}
              <li>
                <strong>{t.modules.needs[n]}</strong>
                <span>{t.modules.needsWhy[n]?.[0]}</span>
                <span class="portal">«{t.modules.needsWhy[n]?.[1]}»</span>
              </li>
            {/each}
          </ul>
          <p class="note">{t.modules.needsSteps}</p>
        </section>
      {/if}

      {#if module.panels.length}
        <section class="panel k-cut ta-cut" aria-labelledby="panels-title">
          <h2 id="panels-title" class="k-section-title">{t.module.panelsTitle}</h2>
          <ul class="needs">
            {#each module.panels as p (p)}<li><code>{p}</code></li>{/each}
          </ul>
          <Button variant="outline" size="sm" href={app.href(`panels?module=${module.id}`)}>{t.module.postPanel}</Button>
        </section>
      {/if}
    </aside>
  </div>

  <!-- The bar comes up with something to save; a clean form keeps its screen. -->
  {#if hasSettings(module) && (dirty || turnOn || saving || error)}
    <!-- Room for the bar, so it never sits on the last field. -->
    <div class="bar-room" aria-hidden="true"></div>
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

<LeaveGuard {dirty} />

<style>
  /* Both links are at least 28 px tall (WCAG 2.5.8 asks 24): the text alone was 20-21. */
  .ask {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    min-height: 1.75rem;
    margin-top: 0.125rem;
    font-size: 0.875rem;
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
    min-height: 1.75rem;
    margin-bottom: 0.75rem;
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
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.625rem;
    font-size: clamp(1.625rem, 2.4vw, 2.125rem);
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
  /* One permission a line: its name, what it lets the bot do, and how Discord's portal calls it. */
  .vars { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.375rem; }
  .var {
    display: flex; align-items: center; gap: 0.625rem; width: 100%; min-height: 2.5rem;
    padding: 0.375rem 0.625rem; text-align: left; cursor: pointer;
    background: rgb(var(--ta-surface) / 0.6); color: rgb(var(--ta-text));
    border: 1px solid rgb(var(--ta-border)); border-radius: 0.375rem; font: inherit; font-size: 0.875rem;
  }
  .var:hover { border-color: rgb(var(--ta-accent)); }
  .var:focus-visible { outline: 2px solid rgb(var(--ta-accent)); outline-offset: 2px; }
  .var code { font-family: var(--ta-font-mono); font-size: 0.8125rem; color: rgb(var(--ta-accent-hover)); }
  .var span { color: rgb(var(--ta-text-dim)); }
  @media (pointer: coarse) { .var { min-height: 2.75rem; } }
  .bar-room { height: 5.5rem; }
  /* The settings with a picker of their own sit under the form's, laid out like its fields. */
  .extra {
    display: grid;
    justify-items: start;
    gap: 0.375rem;
    margin-top: 1rem;
  }
  .extra-label {
    font-size: 0.875rem;
    font-weight: 500;
  }
  .extra-hint {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .emoji-pick {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 4rem;
    min-height: 2.5rem;
    padding: 0.25rem 0.625rem;
    color: rgb(var(--ta-text));
    font: inherit;
    background: rgb(var(--ta-surface) / 0.6);
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-md, 0.5rem);
    cursor: pointer;
  }
  .emoji-pick:hover {
    border-color: rgb(var(--ta-accent));
  }
  .emoji-pick:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .emoji-char {
    font-size: 1.25rem;
    line-height: 1;
  }
  .needs {
    display: grid;
    gap: 0.625rem;
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }
  .needs li {
    display: grid;
    gap: 0.125rem;
  }
  .needs span {
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  .needs .portal {
    font-family: var(--ta-font-mono);
    font-size: 0.8125rem;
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
