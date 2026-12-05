<!--
  One step's settings. The form is drawn from the server's catalog (`formSchema`) by tallao's
  SchemaForm, so a new step kind needs nothing here. Three things the form does not draw:
  the condition (`if`, drawn as a sentence), fields that stay JSON (a whole message's buttons, the
  steps of a `later`), and numbers that may also be placeholders (typed as text, stored as numbers).
  Changes go to the definition as you type; the server's check follows.
-->
<script lang="ts">
  import { Button, ColorPicker, DiffView, Field, Input, SchemaForm, Select, Textarea, type JsonSchema } from "tallao";

  import { GUARD_TEXT, problemsAt } from "#lib/dc/model.ts";
  import { GUARD_OPS, type Guard, type Step, type StepEntry } from "#lib/dc/types.ts";

  import type { Studio } from "./state.svelte";

  let { studio, index, step, entry }: { studio: Studio; index: number; step: Step; entry?: StepEntry } = $props();
  const t = $derived(studio.t);

  // svelte-ignore state_referenced_locally
  const jsonFields = entry?.jsonFields ?? [];
  // svelte-ignore state_referenced_locally
  const numberFields = new Set(entry?.numberFields ?? []);

  /** The form's schema: the catalog's, without the condition and the JSON fields. */
  const schema: JsonSchema = (() => {
    // JSON, not structuredClone: the catalog is reactive state, and proxies cannot be cloned.
    const s = JSON.parse(JSON.stringify(entry?.formSchema ?? { type: "object", properties: {} })) as JsonSchema;
    const props = { ...(s.properties ?? {}) };
    delete props.if;
    for (const f of jsonFields) delete props[f];
    return dress({ ...s, description: undefined, properties: props, required: (s.required ?? []).filter((r) => r !== "if" && !jsonFields.includes(r)) });
  })();

  /** The catalog's schemas carry no titles: `saveAs` reads "Save as". Long texts get a textarea. */
  function dress(s: JsonSchema, key?: string): JsonSchema {
    const out: JsonSchema = { ...s };
    if (key && !out.title) out.title = key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
    if (out.type === "string" && !out.enum && (out.maxLength ?? 0) >= 500) out["x-widget"] = "textarea";
    if (out.properties) out.properties = Object.fromEntries(Object.entries(out.properties).map(([k, v]) => [k, dress(v, k)]));
    if (out.items) out.items = dress(out.items);
    return out;
  }

  // svelte-ignore state_referenced_locally
  const initial = (() => {
    const v: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(step)) {
      if (k === "do" || k === "if" || jsonFields.includes(k)) continue;
      v[k] = numberFields.has(k) && typeof val === "number" ? String(val) : val;
    }
    return v;
  })();

  let form = $state<Record<string, unknown>>(initial);
  // svelte-ignore state_referenced_locally
  let guard = $state<Guard | null>(step.if ? { ...step.if } : null);
  // svelte-ignore state_referenced_locally
  let json = $state<Record<string, string>>(Object.fromEntries(jsonFields.map((f) => [f, step[f] === undefined ? "" : JSON.stringify(step[f], null, 2)])));
  let jsonBad = $state<Record<string, boolean>>({});

  /** The step as the form now says it. Empty optional fields are left out. */
  function compose(): Step {
    const out: Step = { do: step.do };
    if (guard && guard.left) out.if = guard.right || guard.op === "empty" || guard.op === "not_empty" ? { ...guard } : { left: guard.left, op: guard.op };
    for (const [k, v] of Object.entries($state.snapshot(form) as Record<string, unknown>)) {
      if (v === "" || v === undefined || v === null) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      // A switch the form starts at "off" is not a setting the step had.
      if (v === false && !(k in step)) continue;
      out[k] = numberFields.has(k) && typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : v;
    }
    for (const f of jsonFields) {
      const text = json[f]?.trim();
      if (!text) continue;
      try {
        out[f] = JSON.parse(text);
        jsonBad[f] = false;
      } catch {
        jsonBad[f] = true;
        if (step[f] !== undefined) out[f] = step[f];
      }
    }
    return out;
  }

  /** JSON with sorted keys: the same step written in another key order is not a change. */
  const stable = (v: unknown): string =>
    Array.isArray(v) ? `[${v.map(stable).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}` : JSON.stringify(v);

  $effect(() => {
    const next = compose();
    if (stable(next) !== stable(step)) studio.updateStep(index, next);
  });

  // svelte-ignore state_referenced_locally
  const problems = $derived(studio.entry ? problemsAt(studio.problems, `${studio.entry.key}.steps.${index}`) : []);
  /** What the AI edit under review changed in this step's settings. */
  const edited = $derived.by(() => {
    const fields = studio.stepChanges?.fields.get(index);
    if (!fields) return null;
    // Each setting under the name its form gives it.
    const props = (entry?.formSchema as { properties?: Record<string, { title?: string }> } | undefined)?.properties ?? {};
    const readable = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
    return fields.map((f) => ({ ...f, label: props[f.field]?.title ?? readable(f.field) }));
  });
  // ── Embed colours: the form types them as text (a number, #rrggbb or a {{placeholder}}); a picker
  // writes #rrggbb into the same field. A placeholder shows no colour until one is picked. ──
  const embeds = $derived(Array.isArray(form.embeds) ? (form.embeds as Array<Record<string, unknown>>) : []);
  /** Discord's own colours: blurple, green, yellow, fuchsia, red. */
  const SWATCHES = ["#5865f2", "#57f287", "#fee75c", "#eb459e", "#ed4245"];
  function hexOf(color: unknown): string | undefined {
    if (typeof color === "number" && Number.isInteger(color) && color >= 0 && color <= 0xffffff) return `#${color.toString(16).padStart(6, "0")}`;
    if (typeof color !== "string") return undefined;
    const c = color.trim();
    if (/^#?[0-9a-f]{6}$/i.test(c)) return `#${c.replace("#", "").toLowerCase()}`;
    if (/^d{1,8}$/.test(c) && Number(c) <= 0xffffff) return `#${Number(c).toString(16).padStart(6, "0")}`;
    return undefined;
  }
  function setColor(i: number, hex: string) {
    const list = form.embeds as Array<Record<string, unknown>>;
    if (list?.[i] && list[i].color !== hex) list[i].color = hex;
  }

  const show = (v: unknown) => (typeof v === "object" && v !== null ? JSON.stringify(v) : undefined);
</script>

<div class="inspector">
  <header>
    <p class="kind">{t.stepProps} · {index + 1}</p>
    <h2>{entry?.label ?? step.do}</h2>
    {#if entry?.description}<p class="desc">{entry.description}</p>{/if}
  </header>

  {#if edited?.length}
    <section class="edited" aria-label={t.review.fields}>
      <h3>{t.review.fields}</h3>
      <DiffView changes={edited} compact format={(v) => show(v)} beforeLabel={t.review.before} afterLabel={t.review.after} />
    </section>
  {/if}

  {#if problems.length}
    <ul class="problems">
      {#each problems as p, i (i)}<li><code>{p.path || step.do}</code> {p.message}</li>{/each}
    </ul>
  {/if}

  <section class="guard" class:on={!!guard}>
    {#if guard}
      <div class="guard-head">
        <h3>{t.guard}</h3>
        <Button variant="ghost" size="sm" onclick={() => (guard = null)}>{t.guardRemove}</Button>
      </div>
      <div class="guard-grid">
        <Field label={t.guardLeft}><Input bind:value={guard.left} class="st-code" placeholder={"{{var.balance}}"} /></Field>
        <Field label={t.guardOp}>
          <Select bind:value={guard.op} options={GUARD_OPS.map((o) => ({ value: o, label: GUARD_TEXT[o] ?? o }))} />
        </Field>
        {#if guard.op !== "empty" && guard.op !== "not_empty"}
          <Field label={t.guardRight}><Input bind:value={guard.right} class="st-code" placeholder="5000" /></Field>
        {/if}
      </div>
    {:else}
      <Button variant="outline" size="sm" onclick={() => (guard = { left: "", op: "eq", right: "" })}>{t.guardAdd}</Button>
    {/if}
  </section>

  {#if Object.keys(schema.properties ?? {}).length}
    <SchemaForm {schema} bind:value={form} showSubmit={false} descriptions />
  {/if}

  {#if embeds.length}
    <div class="embed-colors">
      {#each embeds as em, i (i)}
        <Field label={t.embedColor(embeds.length === 1 ? null : i + 1)}>
          <ColorPicker inline={false} swatches={SWATCHES} value={hexOf(em.color)} onchange={(v: string) => setColor(i, v)} />
        </Field>
      {/each}
    </div>
  {/if}

  {#each jsonFields as f (f)}
    <Field label={t.jsonField(f)} error={jsonBad[f] ? t.badJson : undefined}>
      <Textarea bind:value={json[f]} rows={6} mono spellcheck={false} />
    </Field>
  {/each}

  <details class="vars">
    <summary>{t.placeholders}</summary>
    <p>
      <code>{"{{user.mention}}"}</code> <code>{"{{user.name}}"}</code> <code>{"{{option.<name>}}"}</code> <code>{"{{input.<id>}}"}</code>
      <code>{"{{var.<saved>}}"}</code> <code>{"{{server.name}}"}</code> <code>{"{{now.unix}}"}</code>
    </p>
    <p><code>{"{{var.coins|number}}"}</code> <code>{"{{user.name|upper}}"}</code> <code>{"{{input.name|default:anon}}"}</code></p>
    <p>{t.rolePing}</p>
  </details>
</div>

<style>
  .embed-colors {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1.25rem;
  }
  .edited {
    margin: 0 0 1rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid rgb(var(--ta-warning) / 0.45);
    border-radius: var(--ta-radius);
    background: rgb(var(--ta-warning) / 0.06);
  }
  .edited h3 {
    margin: 0 0 0.375rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-warning));
  }
  .inspector {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  header h2 {
    margin: 0.125rem 0 0.25rem;
    font-size: 1.25rem;
    letter-spacing: -0.015em;
  }
  .kind {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .desc {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.45;
    color: rgb(var(--ta-text-dim));
  }
  .problems {
    margin: 0;
    padding: 0.625rem 0.75rem 0.625rem 1.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-danger));
    background: rgb(var(--ta-danger) / 0.08);
    border: 1px solid rgb(var(--ta-danger) / 0.35);
    border-radius: var(--ta-radius);
  }
  .guard.on {
    padding: 0.75rem;
    background: rgb(var(--ta-warning) / 0.06);
    border: 1px solid rgb(var(--ta-warning) / 0.35);
    border-radius: var(--ta-radius);
  }
  .guard-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.5rem;
  }
  h3 {
    margin: 0;
    font-size: 0.875rem;
    color: rgb(var(--ta-warning));
  }
  .guard-grid {
    display: grid;
    gap: 0.5rem;
  }
  .vars {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .vars summary {
    cursor: pointer;
    font-weight: 600;
  }
  .vars p {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin: 0.5rem 0 0;
  }
  .vars code {
    padding: 0.0625rem 0.375rem;
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
    border-radius: 4px;
  }
</style>
