<!--
  The entry's own settings: what starts it. A command's name and description, a button's label and
  style, a form's title, an automation's event and schedule. Each field writes straight into the
  definition; the server's check marks what it does not accept.
-->
<script lang="ts">
  import { Field, Input, Select, Textarea } from "tallao";

  import { getAt, ownerOf, problemsAt } from "#lib/dc/model.ts";
  import { TRIGGERS, type Command, type Component, type Modal, type Panel, type Trigger } from "#lib/dc/types.ts";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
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
    {#if panel}
      <Field label={t.inPanel(panel.id)}>
        <Textarea value={panel.content ?? ""} rows={3} oninput={(e: Event) => studio.set(`${panelKey}.content`, val(e) || undefined)} />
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
      <Select value={tr.on} options={TRIGGERS.map((o) => ({ value: o, label: t.triggerTitles[o] }))} onchange={(e: Event) => set("on", val(e))} />
    </Field>
    {#if tr.on === "kon_event"}
      <Field label={t.event} error={err("event")} required>
        <Input value={tr.event ?? ""} class="st-code" placeholder={t.eventHint} oninput={(e: Event) => set("event", val(e))} />
      </Field>
    {:else if tr.on === "schedule"}
      <div class="row">
        <Field label={t.at} error={err("schedule")}>
          <Input value={tr.schedule?.at ?? ""} class="st-code" placeholder="19:00" oninput={(e: Event) => set("schedule.at", val(e))} />
        </Field>
        <Field label={t.every}>
          <Input type="number" value={tr.schedule?.everyMinutes != null ? String(tr.schedule.everyMinutes) : ""} oninput={(e: Event) => set("schedule.everyMinutes", val(e) ? Number(val(e)) : undefined)} />
        </Field>
      </div>
      <Field label={t.timezone}>
        <Input value={tr.schedule?.timezone ?? "UTC"} class="st-code" oninput={(e: Event) => set("schedule.timezone", val(e))} />
      </Field>
    {/if}
  {/if}

  {#if problems.some((p) => !["name", "description", "label", "title", "event", "schedule"].includes(p.path))}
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
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.625rem;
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
