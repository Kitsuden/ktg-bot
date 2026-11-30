/**
 * The builder's model of a blueprint definition.
 *
 * Everything a bot does starts somewhere: a slash command (or one of its subcommands), a button or
 * a select in a panel, a form being sent, or an automation (a member joining, a schedule, another
 * kon's event). Each of those owns a list of steps. The studio calls them ENTRIES and draws one at a
 * time as a signal running down its steps.
 *
 * The definition stays plain JSON, edited by path: `commands.0.steps.2`. The server's schema is
 * the judge; problems come back with the same paths and are pinned on the entry and the step.
 */

import type { Command, Component, Definition, Modal, Panel, Problem, Step, StepEntry, Trigger, TriggerOn } from "./types";

export type EntryKind = "command" | "subcommand" | "component" | "modal" | "trigger";
export type Section = "commands" | "panels" | "modals" | "triggers";

export interface Entry {
  /** The path of the part that owns the steps: `commands.0`, `panels.1.components.0.2`… */
  key: string;
  kind: EntryKind;
  section: Section;
  /** What it is called in the rail: `/rank`, `Claim role`, `Member joins`. */
  title: string;
  /** Mono text shown next to it when it is code (`/rank daily`, `panel-1`). */
  code?: string;
  steps: Step[];
  problems: number;
}

// ── Paths ───────────────────────────────────────────────────────────────────

export function getAt(def: unknown, path: string): unknown {
  if (!path) return def;
  return path.split(".").reduce<unknown>((o, k) => (o == null ? undefined : (o as Record<string, unknown>)[k]), def);
}

/** A copy of `def` with `value` at `path`; `undefined` removes it (from a list, it splices). */
export function setAt<T>(def: T, path: string, value: unknown): T {
  // JSON in, JSON out: a definition is plain data, and reactive proxies cannot be structured-cloned.
  const copy = JSON.parse(JSON.stringify(def)) as T;
  const parts = path.split(".");
  let o = copy as Record<string, unknown>;
  for (const [i, k] of parts.slice(0, -1).entries()) {
    const next = parts[i + 1];
    o = (o[k] ??= /^\d+$/.test(next) ? [] : {}) as Record<string, unknown>;
  }
  const last = parts.at(-1)!;
  if (value === undefined && Array.isArray(o)) (o as unknown[]).splice(Number(last), 1);
  else if (value === undefined) delete o[last];
  else o[last] = value;
  return copy;
}

const hasProblem = (problems: Problem[], path: string) => problems.filter((p) => p.path === path || p.path.startsWith(`${path}.`)).length;

export function problemsAt(problems: Problem[], path: string): Problem[] {
  return problems
    .filter((p) => p.path === path || p.path.startsWith(`${path}.`))
    .map((p) => ({ ...p, path: p.path.slice(path.length + 1) || "" }));
}

// ── Entries ─────────────────────────────────────────────────────────────────

export const TRIGGER_TITLE: Record<TriggerOn, string> = {
  member_join: "A member joins",
  member_leave: "A member leaves",
  message: "Someone sends a message",
  reaction_add: "Someone reacts",
  reaction_remove: "Someone removes a reaction",
  voice_join: "Someone joins voice",
  voice_leave: "Someone leaves voice",
  item_used: "Someone uses an item",
  schedule: "On a schedule",
  kon_event: "Another kon emits an event",
};

export function scheduleText(t: Trigger): string {
  const s = t.schedule;
  if (!s) return "No time set";
  if (s.everyMinutes) return s.everyMinutes % 60 === 0 ? `Every ${s.everyMinutes / 60} h` : `Every ${s.everyMinutes} min`;
  const days = s.days?.length && s.days.length < 7 ? ` on ${s.days.join(", ")}` : "";
  return `At ${s.at ?? "?"}${days} (${s.timezone ?? "UTC"})`;
}

export function entries(def: Definition, problems: Problem[] = [], triggerTitles: Record<TriggerOn, string> = TRIGGER_TITLE): Entry[] {
  const out: Entry[] = [];
  (def.commands ?? []).forEach((c: Command, i) => {
    const key = `commands.${i}`;
    if (c.subcommands?.length) {
      c.subcommands.forEach((s, j) => {
        const k = `${key}.subcommands.${j}`;
        out.push({ key: k, kind: "subcommand", section: "commands", title: `/${c.name} ${s.name}`, code: `/${c.name} ${s.name}`, steps: s.steps ?? [], problems: hasProblem(problems, k) });
      });
    } else {
      out.push({ key, kind: "command", section: "commands", title: `/${c.name}`, code: `/${c.name}`, steps: c.steps ?? [], problems: hasProblem(problems, key) });
    }
  });
  (def.panels ?? []).forEach((p: Panel, i) => {
    (p.components ?? []).forEach((row, r) =>
      row.forEach((c: Component, k) => {
        if (c.type === "link") return;
        const key = `panels.${i}.components.${r}.${k}`;
        out.push({
          key,
          kind: "component",
          section: "panels",
          title: c.label ?? c.placeholder ?? c.id ?? c.type,
          code: p.id,
          steps: c.steps ?? [],
          problems: hasProblem(problems, key),
        });
      })
    );
  });
  (def.modals ?? []).forEach((m: Modal, i) => {
    const key = `modals.${i}`;
    out.push({ key, kind: "modal", section: "modals", title: m.title || m.id, code: m.id, steps: m.steps ?? [], problems: hasProblem(problems, key) });
  });
  (def.triggers ?? []).forEach((t: Trigger, i) => {
    const key = `triggers.${i}`;
    const title = t.on === "kon_event" ? (t.event ?? triggerTitles.kon_event) : (triggerTitles[t.on] ?? t.on);
    out.push({ key, kind: "trigger", section: "triggers", title, code: t.on === "kon_event" ? t.event : undefined, steps: t.steps ?? [], problems: hasProblem(problems, key) });
  });
  return out;
}

/** What a new part starts as: valid on its own, so the check stays green while you edit. */
export function starter(section: Section, def: Definition): { section: Section; value: unknown } {
  const n = ((def[section] as unknown[] | undefined)?.length ?? 0) + 1;
  switch (section) {
    case "commands":
      return { section, value: { name: `command-${n}`, description: "What it does", steps: [{ do: "reply", content: "Hello, {{user.mention}}!", ephemeral: true }] } };
    case "panels":
      return {
        section,
        value: {
          id: `panel-${n}`,
          content: "Pick what you want",
          components: [[{ type: "button", id: `panel-${n}-ok`, label: "Press me", style: "primary", steps: [{ do: "reply", content: "Done, {{user.name}}.", ephemeral: true }] }]],
        },
      };
    case "modals":
      return {
        section,
        value: { id: `form-${n}`, title: "Form", inputs: [{ id: "text", label: "Your answer", style: "paragraph", required: true }], steps: [{ do: "reply", content: "Thanks! You wrote: {{input.text}}", ephemeral: true }] },
      };
    case "triggers":
      return { section, value: { on: "member_join", steps: [{ do: "send_message", channelId: "$channel", content: "Welcome, {{user.mention}}!" }] } };
  }
}

/** Adds a part to its section and gives back the new definition and the entry key to open. */
export function addPart(def: Definition, section: Section): { def: Definition; key: string } {
  const { value } = starter(section, def);
  const list = (def[section] as unknown[] | undefined) ?? [];
  const next = setAt(def, section, [...list, value]);
  const i = list.length;
  return { def: next, key: section === "panels" ? `panels.${i}.components.0.0` : `${section}.${i}` };
}

/** The part an entry belongs to, when it is not itself the part (a subcommand's command, a button's panel). */
export function ownerOf(key: string): string {
  const parts = key.split(".");
  if (parts[0] === "panels") return parts.slice(0, 2).join(".");
  return key;
}

// ── Steps in plain words ────────────────────────────────────────────────────

const quote = (v: unknown, max = 64) => {
  if (typeof v !== "string" || !v) return "";
  const s = v.replace(/\s+/g, " ");
  return s.length > max ? `“${s.slice(0, max - 1)}…”` : `“${s}”`;
};

/** One line saying what a step does with its own settings: «Give 50 coins», «Wait 30 s per member». */
export function summarize(step: Step, catalog?: StepEntry): string {
  const s = step as Record<string, unknown>;
  switch (step.do) {
    case "reply":
    case "update_message":
    case "send_message":
    case "dm":
      return quote(s.content) || (Array.isArray(s.embeds) && s.embeds.length ? `An embed: ${quote((s.embeds[0] as Record<string, unknown>).title) || "untitled"}` : "An empty message");
    case "cooldown":
      return `Once every ${duration(Number(s.seconds))} per ${s.per ?? "user"}`;
    case "wallet_add":
      return `Give ${s.amount} ${s.currency ?? "coins"}`;
    case "wallet_take":
      return `Charge ${s.amount} ${s.currency ?? "coins"}`;
    case "wallet_get":
      return `Read the ${s.currency ?? "coins"} balance into {{var.${s.saveAs}}}`;
    case "add_role":
    case "remove_role":
    case "toggle_role":
      return `Role ${s.roleId}`;
    case "card":
      return `Draw a ${s.kind ?? "rank"} card`;
    case "item_add":
    case "item_take":
      return `${s.quantity ?? 1} × ${s.item}`;
    case "react":
      return String(s.emoji ?? "");
    case "create_thread":
      return quote(s.name);
    case "random":
      return Array.isArray(s.pick) ? `Pick one of ${s.pick.length} by weight` : `A number from ${s.min} to ${s.max}`;
    case "math":
      return `${s.expr} → {{var.${s.saveAs}}}`;
    case "set_var":
      return `{{var.${s.name}}} = ${quote(s.value, 40)}`;
    case "later":
      return `In ${s.minutes} min, ${(s.steps as unknown[] | undefined)?.length ?? 0} more steps`;
    case "open_modal":
      return `Show the form ${s.modal}`;
    case "post_panel":
      return `Post the panel ${s.panel}`;
    case "kon_call":
      return `${s.method ?? "GET"} ${s.path ?? ""}`.trim();
    case "emit_event":
      return `Emit ${s.event ?? "an event"}`;
    case "ai_reply":
      return quote(s.prompt) || "Answer with the server's agent";
    case "timeout":
      return `${s.minutes} min, ${quote(s.reason, 30) || "no reason"}`;
    case "leaderboard":
      return `Top ${s.limit ?? 10} by ${s.currency ?? "coins"}`;
    case "stop":
      return quote(s.message) || "End here";
    default:
      return catalog?.description ?? "";
  }
}

function duration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "?";
  if (seconds % 86400 === 0) return `${seconds / 86400} d`;
  if (seconds % 3600 === 0) return `${seconds / 3600} h`;
  if (seconds % 60 === 0) return `${seconds / 60} min`;
  return `${seconds} s`;
}

export const GUARD_TEXT: Record<string, string> = {
  eq: "is",
  neq: "is not",
  contains: "contains",
  starts_with: "starts with",
  ends_with: "ends with",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  empty: "is empty",
  not_empty: "is not empty",
  in: "is one of",
  not_in: "is none of",
};

// ── A dry run in the browser ────────────────────────────────────────────────

export interface PreviewMessage {
  where: "reply" | "channel" | "dm" | "update";
  ephemeral?: boolean;
  content: string | null;
  embeds: Array<{ title: string | null; description: string | null; color: string | null; fields: Array<{ name: string; value: string; inline?: boolean }>; footer: string | null }>;
  rows: Array<Array<{ type: string; label: string; style: string; options?: string[] }>>;
  card?: string;
  poll?: { question: string; answers: string[] };
}

export interface TraceLine {
  index: number;
  outcome: "ran" | "skipped" | "stopped";
  note: string;
  /** Variables the step set or changed (`var.<name>`), with their value before and after. */
  vars?: Array<{ name: string; before: unknown; after: unknown }>;
  /** How many messages the bot had said when the step ended (the preview up to this step). */
  said?: number;
}

export interface Simulation {
  trace: TraceLine[];
  messages: PreviewMessage[];
  modal: Modal | null;
}

/** Sample values a dry run fills placeholders with. */
export function sampleContext(entryKey: string, def: Definition): Record<string, unknown> {
  const ctx: Record<string, unknown> = {
    user: { mention: "@nova", name: "nova", id: "214375028901" },
    server: { name: "Arena Lab", members: "1,284" },
    channel: { mention: "#general", name: "general" },
    now: { "": new Date().toISOString(), unix: Math.floor(Date.now() / 1000) },
    option: {},
    input: {},
    var: {},
    value: "rookie",
  };
  const cmd = getAt(def, entryKey.split(".").slice(0, 2).join(".")) as Command | undefined;
  for (const o of cmd?.options ?? []) (ctx.option as Record<string, unknown>)[String(o.name)] = o.type === "user" ? "@kai" : o.type === "integer" || o.type === "number" ? 3 : "Tekken 8";
  const modal = entryKey.startsWith("modals.") ? (getAt(def, entryKey) as Modal) : undefined;
  for (const i of modal?.inputs ?? []) (ctx.input as Record<string, unknown>)[i.id] = "Loved the last tournament";
  return ctx;
}

const FILTERS: Record<string, (v: string, arg?: string) => string> = {
  upper: (v) => v.toUpperCase(),
  lower: (v) => v.toLowerCase(),
  title: (v) => v.replace(/\b\w/g, (c) => c.toUpperCase()),
  trim: (v) => v.trim(),
  length: (v) => String(v.length),
  number: (v) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString("en-US") : v),
  round: (v) => String(Math.round(Number(v))),
  floor: (v) => String(Math.floor(Number(v))),
  ceil: (v) => String(Math.ceil(Number(v))),
  abs: (v) => String(Math.abs(Number(v))),
  truncate: (v, n) => v.slice(0, Number(n) || v.length),
  default: (v, d) => v || (d ?? ""),
  plural: (v, a) => {
    const [one, many] = (a ?? "").split(",");
    return Number(v) === 1 ? (one ?? "") : (many ?? one ?? "");
  },
  pad: (v, n) => v.padStart(Number(n) || 0, "0"),
  json: (v) => JSON.stringify(v),
};

/** Fills `{{a.b|filter:arg}}` from the context; unknown placeholders render empty, as on Discord. */
export function render(template: unknown, ctx: Record<string, unknown>): string {
  if (typeof template !== "string") return "";
  return template.replace(/\{\{\s*([a-zA-Z0-9_.:-]+)((?:\|[^}|]+)*)\s*\}\}/g, (_, path: string, filters: string) => {
    let v = getAt(ctx, path);
    if (v && typeof v === "object" && "" in (v as Record<string, unknown>)) v = (v as Record<string, unknown>)[""];
    let out = v == null || typeof v === "object" ? "" : String(v);
    for (const f of filters.split("|").filter(Boolean)) {
      const [name, arg] = f.split(":");
      out = FILTERS[name.trim()]?.(out, arg) ?? out;
    }
    return out;
  });
}

function guardHolds(step: Step, ctx: Record<string, unknown>): boolean {
  const g = step.if;
  if (!g) return true;
  const l = render(g.left, ctx);
  const r = render(g.right ?? "", ctx);
  const list = () => r.split(",").map((x) => x.trim());
  switch (g.op) {
    case "eq": return l === r;
    case "neq": return l !== r;
    case "contains": return l.includes(r);
    case "starts_with": return l.startsWith(r);
    case "ends_with": return l.endsWith(r);
    case "gt": return Number(l) > Number(r);
    case "gte": return Number(l) >= Number(r);
    case "lt": return Number(l) < Number(r);
    case "lte": return Number(l) <= Number(r);
    case "empty": return !l;
    case "not_empty": return !!l;
    case "in": return list().includes(l);
    case "not_in": return !list().includes(l);
    default: return true;
  }
}

function messageFrom(step: Step, ctx: Record<string, unknown>, where: PreviewMessage["where"]): PreviewMessage {
  const s = step as Record<string, unknown>;
  const embeds = ((s.embeds as Array<Record<string, unknown>> | undefined) ?? []).map((e) => ({
    title: e.title ? render(e.title, ctx) : null,
    description: e.description ? render(e.description, ctx) : null,
    color: typeof e.color === "number" ? `#${e.color.toString(16).padStart(6, "0")}` : null,
    fields: ((e.fields as Array<{ name: string; value: string; inline?: boolean }> | undefined) ?? []).map((f) => ({ ...f, name: render(f.name, ctx), value: render(f.value, ctx) })),
    footer: typeof e.footer === "string" ? render(e.footer, ctx) : null,
  }));
  return { where, ephemeral: s.ephemeral === true, content: s.content ? render(s.content, ctx) : null, embeds, rows: rowsOf(s.components as Component[][] | undefined) };
}

export function rowsOf(rows: Component[][] | undefined): PreviewMessage["rows"] {
  return (rows ?? []).map((row) =>
    row.map((c) => ({
      type: c.type,
      label: c.label ?? c.placeholder ?? (c.type === "select" ? "Pick one" : c.type),
      style: c.style ?? (c.type === "link" ? "link" : "secondary"),
      options: c.options?.map((o) => o.label),
    }))
  );
}

/** Runs an entry's steps against sample values: which ran, which a guard skipped, what was said. */
export function simulate(def: Definition, entryKey: string, steps: Step[]): Simulation {
  const ctx = sampleContext(entryKey, def);
  const vars = ctx.var as Record<string, unknown>;
  const trace: TraceLine[] = [];
  const messages: PreviewMessage[] = [];
  let modal: Modal | null = null;
  /** What a step did to the variables: each one it set or changed, before and after. */
  const changesSince = (was: Record<string, unknown>) =>
    Object.keys(vars)
      .filter((k) => JSON.stringify(was[k]) !== JSON.stringify(vars[k]))
      .map((name) => ({ name, before: was[name], after: vars[name] }));
  for (const [index, step] of steps.entries()) {
    if (!guardHolds(step, ctx)) {
      trace.push({ index, outcome: "skipped", note: `${render(step.if?.left, ctx) || "(empty)"} ${GUARD_TEXT[step.if?.op ?? "eq"]} ${render(step.if?.right ?? "", ctx)}`.trim(), said: messages.length });
      continue;
    }
    const was = JSON.parse(JSON.stringify(vars)) as Record<string, unknown>;
    const s = step as Record<string, unknown>;
    const save = (v: unknown) => {
      const name = (s.saveAs ?? s.name) as string | undefined;
      if (name) vars[name] = v;
    };
    switch (step.do) {
      case "reply":
        messages.push(messageFrom(step, ctx, "reply"));
        break;
      case "update_message":
        messages.push(messageFrom(step, ctx, "update"));
        break;
      case "send_message":
        messages.push(messageFrom(step, ctx, "channel"));
        break;
      case "dm":
        messages.push(messageFrom(step, ctx, "dm"));
        break;
      case "card":
        messages.push({ where: "reply", content: null, embeds: [], rows: [], card: String(s.kind ?? "rank") });
        break;
      case "poll":
        messages.push({ where: "channel", content: null, embeds: [], rows: [], poll: { question: render(s.question, ctx), answers: ((s.answers as Array<{ text: string }>) ?? []).map((a) => a.text) } });
        break;
      case "open_modal":
        modal = (def.modals ?? []).find((m) => m.id === s.modal) ?? null;
        break;
      case "wallet_get":
        save(1250);
        break;
      case "wallet_add":
        save(1250 + Number(s.amount ?? 0));
        break;
      case "wallet_take":
        save(1250 - Number(s.amount ?? 0));
        break;
      case "random":
        save(Array.isArray(s.pick) ? (s.pick[0] as { value: string }).value : Math.round((Number(s.min) + Number(s.max)) / 2));
        break;
      case "math":
        save(42);
        break;
      case "toggle_role":
        save("added");
        break;
      case "set_var":
        vars[String(s.name)] = render(s.value, ctx);
        break;
      case "leaderboard":
        save("1. nova — 3,400\n2. kai — 2,980\n3. iris — 2,115");
        break;
      case "ai_reply":
        messages.push({ where: "reply", content: "(The server's agent answers here)", embeds: [], rows: [] });
        break;
      default:
        save("sample");
    }
    if (step.do === "stop") {
      if (s.message) messages.push({ where: "reply", ephemeral: true, content: render(s.message, ctx), embeds: [], rows: [] });
      trace.push({ index, outcome: "stopped", note: summarize(step), vars: changesSince(was), said: messages.length });
      break;
    }
    trace.push({ index, outcome: "ran", note: summarize(step), vars: changesSince(was), said: messages.length });
  }
  return { trace, messages, modal };
}

/** A panel's own message, as posted: what members see before they press anything. */
export function panelPreview(def: Definition, entryKey: string): PreviewMessage | null {
  if (!entryKey.startsWith("panels.")) return null;
  const panel = getAt(def, ownerOf(entryKey)) as Panel | undefined;
  if (!panel) return null;
  const ctx = sampleContext(entryKey, def);
  return messageFrom({ do: "send_message", content: panel.content, embeds: panel.embeds, components: panel.components } as Step, ctx, "channel");
}

/** A step to append, from the catalog's example (always valid on its own). */
export function newStep(entry: StepEntry): Step {
  return JSON.parse(JSON.stringify(entry.example)) as Step;
}
