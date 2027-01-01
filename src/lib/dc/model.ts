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

import type { Locale } from "#lib/i18n.ts";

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
  role_add: "Someone gets a role",
  role_remove: "Someone loses a role",
  schedule: "On a schedule",
  kon_event: "Another Kitsuden service emits an event",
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

/** The words a step's one-line summary is written with, per language. */
export interface SummaryWords {
  embed: (title: string) => string;
  untitled: string;
  emptyMessage: string;
  cooldown: (time: string, per: string) => string;
  per: Record<string, string>;
  /** Singular and plural of each unit. */
  units: Record<"day" | "hour" | "minute" | "second", [string, string]>;
  coins: string;
  give: (amount: unknown, currency: string) => string;
  charge: (amount: unknown, currency: string) => string;
  read: (currency: string, into: string) => string;
  role: (id: unknown) => string;
  card: (kind: string) => string;
  pickWeighted: (n: number) => string;
  number: (min: unknown, max: unknown) => string;
  later: (minutes: unknown, steps: number) => string;
  modal: (name: unknown) => string;
  panel: (name: unknown) => string;
  emit: (event: string) => string;
  anEvent: string;
  ai: string;
  timeout: (minutes: unknown, reason: string) => string;
  noReason: string;
  top: (n: unknown, currency: string) => string;
  end: string;
}

export const SUMMARY_WORDS: Record<Locale, SummaryWords> = {
  en: {
    embed: (title) => `An embed: ${title}`,
    untitled: "untitled",
    emptyMessage: "An empty message",
    cooldown: (time, per) => `Once every ${time} per ${per}`,
    per: { user: "member", member: "member", channel: "channel", guild: "server", server: "server" },
    units: { day: ["day", "days"], hour: ["hour", "hours"], minute: ["minute", "minutes"], second: ["second", "seconds"] },
    coins: "coins",
    give: (n, c) => `Give ${n} ${c}`,
    charge: (n, c) => `Charge ${n} ${c}`,
    read: (c, v) => `Read the ${c} balance into ${v}`,
    role: (id) => `Role ${id}`,
    card: (kind) => `Draw a ${kind} card`,
    pickWeighted: (n) => `Pick one of ${n} by weight`,
    number: (min, max) => `A number from ${min} to ${max}`,
    later: (m, n) => `In ${m} min, ${n} more steps`,
    modal: (m) => `Show the form ${m}`,
    panel: (p) => `Post the panel ${p}`,
    emit: (e) => `Emit ${e}`,
    anEvent: "an event",
    ai: "Answer with the server's agent",
    timeout: (m, r) => `${m} min, ${r}`,
    noReason: "no reason",
    top: (n, c) => `Top ${n} by ${c}`,
    end: "End here",
  },
  es: {
    embed: (title) => `Un embed: ${title}`,
    untitled: "sin título",
    emptyMessage: "Un mensaje vacío",
    cooldown: (time, per) => `Una vez cada ${time} por ${per}`,
    per: { user: "miembro", member: "miembro", channel: "canal", guild: "servidor", server: "servidor" },
    units: { day: ["día", "días"], hour: ["hora", "horas"], minute: ["minuto", "minutos"], second: ["segundo", "segundos"] },
    coins: "monedas",
    give: (n, c) => `Dar ${n} ${c}`,
    charge: (n, c) => `Cobrar ${n} ${c}`,
    read: (c, v) => `Leer el saldo de ${c} en ${v}`,
    role: (id) => `Rol ${id}`,
    card: (kind) => `Dibujar una tarjeta ${kind}`,
    pickWeighted: (n) => `Elegir una de ${n} por peso`,
    number: (min, max) => `Un número de ${min} a ${max}`,
    later: (m, n) => `En ${m} min, ${n} pasos más`,
    modal: (m) => `Mostrar el formulario ${m}`,
    panel: (p) => `Publicar el panel ${p}`,
    emit: (e) => `Emitir ${e}`,
    anEvent: "un evento",
    ai: "Responder con el agente del servidor",
    timeout: (m, r) => `${m} min, ${r}`,
    noReason: "sin motivo",
    top: (n, c) => `Los ${n} primeros en ${c}`,
    end: "Terminar aquí",
  },
  pt: {
    embed: (title) => `Um embed: ${title}`,
    untitled: "sem título",
    emptyMessage: "Uma mensagem vazia",
    cooldown: (time, per) => `Uma vez a cada ${time} por ${per}`,
    per: { user: "membro", member: "membro", channel: "canal", guild: "servidor", server: "servidor" },
    units: { day: ["dia", "dias"], hour: ["hora", "horas"], minute: ["minuto", "minutos"], second: ["segundo", "segundos"] },
    coins: "moedas",
    give: (n, c) => `Dar ${n} ${c}`,
    charge: (n, c) => `Cobrar ${n} ${c}`,
    read: (c, v) => `Ler o saldo de ${c} em ${v}`,
    role: (id) => `Cargo ${id}`,
    card: (kind) => `Desenhar um cartão ${kind}`,
    pickWeighted: (n) => `Escolher uma de ${n} por peso`,
    number: (min, max) => `Um número de ${min} a ${max}`,
    later: (m, n) => `Em ${m} min, mais ${n} ${n === 1 ? "passo" : "passos"}`,
    modal: (m) => `Mostrar o formulário ${m}`,
    panel: (p) => `Publicar o painel ${p}`,
    emit: (e) => `Emitir ${e}`,
    anEvent: "um evento",
    ai: "Responder com o agente do servidor",
    timeout: (m, r) => `${m} min, ${r}`,
    noReason: "sem motivo",
    top: (n, c) => `Os ${n} primeiros em ${c}`,
    end: "Terminar aqui",
  },
};

/** One line saying what a step does with its own settings: «Give 50 coins», «Wait 30 s per member». */
export function summarize(step: Step, catalog?: StepEntry, w: SummaryWords = SUMMARY_WORDS.en): string {
  const s = step as Record<string, unknown>;
  const cur = () => (s.currency == null || s.currency === "coins" ? w.coins : String(s.currency));
  switch (step.do) {
    case "reply":
    case "update_message":
    case "send_message":
    case "dm":
      return quote(s.content) || (Array.isArray(s.embeds) && s.embeds.length ? w.embed(quote((s.embeds[0] as Record<string, unknown>).title) || w.untitled) : w.emptyMessage);
    case "cooldown": {
      const per = String(s.per ?? "user");
      return w.cooldown(duration(Number(s.seconds), w), w.per[per] ?? per);
    }
    case "wallet_add":
      return w.give(s.amount, cur());
    case "wallet_take":
      return w.charge(s.amount, cur());
    case "wallet_get":
      return w.read(cur(), `{{var.${s.saveAs}}}`);
    case "add_role":
    case "remove_role":
    case "toggle_role":
      return w.role(s.roleId);
    case "card":
      return w.card(String(s.kind ?? "rank"));
    case "item_add":
    case "item_take":
      return `${s.quantity ?? 1} × ${s.item}`;
    case "react":
      return String(s.emoji ?? "");
    case "create_thread":
      return quote(s.name);
    case "random":
      return Array.isArray(s.pick) ? w.pickWeighted(s.pick.length) : w.number(s.min, s.max);
    case "math":
      return `${s.expr} → {{var.${s.saveAs}}}`;
    case "set_var":
      return `{{var.${s.name}}} = ${quote(s.value, 40)}`;
    case "later":
      return w.later(s.minutes, (s.steps as unknown[] | undefined)?.length ?? 0);
    case "open_modal":
      return w.modal(s.modal);
    case "post_panel":
      return w.panel(s.panel);
    case "kon_call":
      return `${s.method ?? "GET"} ${s.path ?? ""}`.trim();
    case "emit_event":
      return w.emit(String(s.event ?? w.anEvent));
    case "ai_reply":
      return quote(s.prompt) || w.ai;
    case "timeout":
      return w.timeout(s.minutes, quote(s.reason, 30) || w.noReason);
    case "leaderboard":
      return w.top(s.limit ?? 10, cur());
    case "stop":
      return quote(s.message) || w.end;
    default:
      return catalog?.description ?? "";
  }
}

/** A time span in words: «day», «2 hours», «90 seconds». */
function duration(seconds: number, w: SummaryWords): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "?";
  const [n, unit] =
    seconds % 86400 === 0 ? [seconds / 86400, w.units.day] : seconds % 3600 === 0 ? [seconds / 3600, w.units.hour] : seconds % 60 === 0 ? [seconds / 60, w.units.minute] : [seconds, w.units.second];
  return n === 1 ? unit[0] : `${n} ${unit[1]}`;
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
  /** What the step said, with its placeholders filled in (the sample values of the dry run). */
  output?: string;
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
export function simulate(def: Definition, entryKey: string, steps: Step[], words: SummaryWords = SUMMARY_WORDS.en): Simulation {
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
    const spoke = messages.length;
    /** The text of the last message this step added, filled in. */
    const output = () => {
      const m = messages.length > spoke ? messages.at(-1)! : null;
      return m ? (m.content ?? m.poll?.question ?? m.embeds?.[0]?.title ?? m.embeds?.[0]?.description ?? undefined) || undefined : undefined;
    };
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
      trace.push({ index, outcome: "stopped", note: summarize(step, undefined, words), vars: changesSince(was), said: messages.length, output: output() });
      break;
    }
    trace.push({ index, outcome: "ran", note: summarize(step, undefined, words), vars: changesSince(was), said: messages.length, output: output() });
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
