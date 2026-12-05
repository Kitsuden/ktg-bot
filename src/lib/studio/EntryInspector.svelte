<!--
  The entry's own settings: what starts it. A command's name and description, a button's label and
  style, a form's title, an automation's event and schedule. Each field writes straight into the
  definition; the server's check marks what it does not accept.
-->
<script lang="ts">
  import { Button, EmojiPicker, Field, Input, Select, TemplateTextarea, TimeWheel, ToggleGroup, WorldClock, type CustomEmoji, type EmojiItem } from "tallao";

  import { getAt, ownerOf, problemsAt } from "#lib/dc/model.ts";
  import { emojiUrl, TRIGGERS, type Command, type Component, type Modal, type Panel, type Trigger } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  /** The open server's roles, when the editor sits in the panel (it can also run on its own). */
  const app = useKtg() as ReturnType<typeof useKtg> | undefined;
  const roles = $derived(app?.roles?.filter((r) => !r.managed) ?? null);
  const t = $derived(studio.t);
  const entry = $derived(studio.entry!);
  const part = $derived(getAt(studio.def, entry.key) as Record<string, unknown>);
  const panelKey = $derived(ownerOf(entry.key));
  const panel = $derived(entry.kind === "component" ? (getAt(studio.def, panelKey) as Panel) : null);
  const problems = $derived(problemsAt(studio.problems, entry.key).filter((p) => !p.path.startsWith("steps")));

  const err = (field: string) => problems.find((p) => p.path === field)?.message;
  const val = (e: Event) => (e.currentTarget as HTMLInputElement).value;
  const set = (field: string, v: unknown) => studio.set(`${entry.key}.${field}`, v === "" ? undefined : v);

  const BUTTON_STYLES = ["primary", "secondary", "success", "danger"];

  // ── A button's emoji: a Unicode one, or one of the server's as kon-dc writes it (name:id) ──
  let serverEmoji = $state<CustomEmoji[]>([]);
  $effect(() => {
    const guildId = app?.guildId;
    if (!guildId || entry.kind !== "component") return;
    app!.api.emojis(guildId).then(
      (list) => (serverEmoji = (list ?? []).filter((x) => x.available !== false).map((x) => ({ id: x.id, name: x.name, url: emojiUrl(x, 48) }))),
      () => (serverEmoji = [])
    );
  });
  const emojiValue = (e: EmojiItem) => e.char ?? `${e.name}:${e.id}`;
  /** What the definition holds, as it is shown: the character, or the server emoji's picture. */
  const emojiShown = (v: string) => {
    const custom = /^([A-Za-z0-9_]{2,32}):(d{15,20})$/.exec(v);
    if (!custom) return { text: v };
    const known = serverEmoji.find((x) => x.id === custom[2]);
    return known ? { text: `:${custom[1]}:`, url: known.url } : { text: `:${custom[1]}:` };
  };

  // ── A schedule: at a time (on some days) or every N minutes, never both (kon-dc's rule) ──
  const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  function scheduleMode(mode: string, tr: Trigger) {
    if (mode === "every") {
      set("schedule.at", undefined);
      set("schedule.days", undefined);
    } else {
      set("schedule.everyMinutes", undefined);
      // The wheel cannot show "no time": what it shows is what is saved.
      if (!tr.schedule?.at) set("schedule.at", "00:00");
    }
  }
  /** No days means every day: all of them pressed. Unpressing the last one goes back to every day. */
  function setDays(days: string[]) {
    const picked = WEEKDAYS.filter((d) => days.includes(d));
    set("schedule.days", picked.length && picked.length < 7 ? picked : undefined);
  }
</script>

<div class="inspector">
  <header>
    <p class="kind">{t.entryProps}</p>
    <h2 class:st-code={entry.section === "commands"}>{entry.title}</h2>
  </header>

  {#if entry.kind === "command" || entry.kind === "subcommand"}
    {@const c = part as unknown as Command}
    <Field label={t.name} error={err("name")} required>
      <Input value={c.name} class="st-code" oninput={(e: Event) => set("name", val(e).toLowerCase().replace(/\s+/g, "-"))} maxlength={32} />
    </Field>
    <Field label={t.description} error={err("description")} required>
      <Input value={c.description ?? ""} oninput={(e: Event) => set("description", val(e))} maxlength={100} />
    </Field>
  {:else if entry.kind === "component"}
    {@const c = part as unknown as Component}
    <Field label={t.label} error={err("label")} required>
      <Input value={c.label ?? ""} oninput={(e: Event) => set("label", val(e))} maxlength={80} />
    </Field>
    {#if c.type === "button"}
      <Field label={t.style}>
        <Select value={c.style ?? "secondary"} options={BUTTON_STYLES.map((s) => ({ value: s, label: s }))} onchange={(e: Event) => set("style", val(e))} />
      </Field>
    {/if}
    {#if c.type === "button" || c.type === "link"}
      {@const shown = c.emoji ? emojiShown(c.emoji) : null}
      <div class="emoji" role="group" aria-labelledby="entry-emoji">
        <span class="emoji-label" id="entry-emoji">{t.emoji}</span>
        <div class="emoji-row">
          <EmojiPicker custom={serverEmoji} ariaLabel={t.emoji} onselect={(e: EmojiItem) => set("emoji", emojiValue(e))}>
            {#snippet trigger(props)}
              <Button {...props} variant="outline" size="sm" ariaLabel={`${t.emoji}: ${shown?.text ?? t.noEmoji}`}>
                {#if shown?.url}<img src={shown.url} alt="" width="18" height="18" />{:else if shown}<span class="emoji-char">{shown.text}</span>{/if}
                {shown ? "" : t.pickEmoji}
              </Button>
            {/snippet}
          </EmojiPicker>
          {#if c.emoji}<Button variant="ghost" size="sm" onclick={() => set("emoji", undefined)}>{t.removeEmoji}</Button>{/if}
        </div>
      </div>
    {/if}
    {#if panel}
      <Field label={t.inPanel(panel.id)}>
        <!-- A function binding: typing and an inserted variable both write the panel's text. -->
        <TemplateTextarea
          bind:value={() => panel?.content ?? "", (v: string) => studio.set(`${panelKey}.content`, v || undefined)}
          rows={3}
          trigger={"{{"}
          close={"}}"}
          variables={t.variables}
          listLabel={t.variablesLabel}
        />
      </Field>
    {/if}
  {:else if entry.kind === "modal"}
    {@const m = part as unknown as Modal}
    <Field label={t.title} error={err("title")} required>
      <Input value={m.title} oninput={(e: Event) => set("title", val(e))} maxlength={45} />
    </Field>
  {:else}
    {@const tr = part as unknown as Trigger}
    <Field label={t.runsWhen}>
      <Select value={tr.on} options={TRIGGERS.map((o) => ({ value: o, label: t.triggerTitles[o] }))} onchange={(e: Event) => {
          const on = val(e);
          set("on", on);
          // A role filter means nothing to another trigger, and kon-dc refuses it there.
          if (on !== "role_add" && on !== "role_remove" && tr.match?.roleId) set("match.roleId", undefined);
        }} />
    </Field>
    {#if tr.on === "kon_event"}
      <Field label={t.event} error={err("event")} required>
        <Input value={tr.event ?? ""} class="st-code" placeholder={t.eventHint} oninput={(e: Event) => set("event", val(e))} />
      </Field>
    {:else if tr.on === "role_add" || tr.on === "role_remove"}
      <Field label={t.role} hint={t.roleHint} error={err("match")}>
        {#if roles}
          <Select value={tr.match?.roleId ?? ""} options={[{ value: "", label: t.anyRole }, ...roles.map((r) => ({ value: r.id, label: `@${r.name}` }))]} onchange={(e: Event) => set("match.roleId", val(e))} />
        {:else}
          <Input value={tr.match?.roleId ?? ""} class="st-code" placeholder={t.anyRole} inputmode="numeric" oninput={(e: Event) => set("match.roleId", val(e))} />
        {/if}
      </Field>
    {:else if tr.on === "schedule"}
      {@const mode = tr.schedule?.everyMinutes != null && !tr.schedule?.at ? "every" : "at"}
      <ToggleGroup
        type="single"
        required
        variant="segmented"
        size="sm"
        ariaLabel={t.scheduleKind}
        value={mode}
        options={[{ value: "at", label: t.atTime }, { value: "every", label: t.everyMinutes }]}
        onchange={(v: string) => scheduleMode(v, tr)}
      />
      {#if mode === "at"}
        <Field label={t.at} error={err("schedule")}>
          <TimeWheel value={tr.schedule?.at} minuteStep={5} rows={3} onchange={(v: string) => set("schedule.at", v)} />
        </Field>
        <ToggleGroup
          type="multiple"
          variant="segmented"
          size="sm"
          label={t.days}
          hideLabel={false}
          values={tr.schedule?.days?.length ? tr.schedule.days : WEEKDAYS}
          options={WEEKDAYS.map((d) => ({ value: d, label: t.weekdays[d][0], ariaLabel: t.weekdays[d][1], title: t.weekdays[d][1] }))}
          onValuesChange={setDays}
        />
      {:else}
        <Field label={t.every} error={err("schedule")}>
          <Input type="number" min={5} max={43200} value={tr.schedule?.everyMinutes != null ? String(tr.schedule.everyMinutes) : ""} oninput={(e: Event) => set("schedule.everyMinutes", val(e) ? Number(val(e)) : undefined)} />
        </Field>
      {/if}
      <Field label={t.timezone}>
        <Input value={tr.schedule?.timezone ?? "UTC"} class="st-code" oninput={(e: Event) => set("schedule.timezone", val(e))} />
      </Field>
      <WorldClock zones={[{ timeZone: tr.schedule?.timezone || "UTC", label: tr.schedule?.timezone || "UTC" }]} locale={app?.locale} hour12={false} analog layout="list" label={t.timezone} class="zone-clock" />
    {/if}
  {/if}

  {#if problems.some((p) => !["name", "description", "label", "title", "event", "schedule", "match"].includes(p.path))}
    <ul class="problems">
      {#each problems as p, i (i)}<li><code>{p.path || "—"}</code> {p.message}</li>{/each}
    </ul>
  {/if}
</div>

<style>
  .inspector {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }
  header h2 {
    margin: 0.125rem 0 0;
    font-size: 1.25rem;
    letter-spacing: -0.015em;
    overflow-wrap: anywhere;
  }
  .kind {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .emoji {
    display: grid;
    gap: 0.375rem;
  }
  .emoji-label {
    font-size: 0.875rem;
    font-weight: 500;
  }
  .emoji-row {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }
  .emoji-char {
    font-size: 1.125rem;
    line-height: 1;
  }
  .problems {
    margin: 0;
    padding: 0.625rem 0.75rem 0.625rem 1.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-danger));
    background: rgb(var(--ta-danger) / 0.08);
    border-radius: var(--ta-radius);
  }
</style>
