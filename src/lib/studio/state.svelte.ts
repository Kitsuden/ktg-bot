/**
 * The builder's state: the bot being edited, the entry and step on the canvas, the server's check,
 * a dry run, and the AI draft. Components read it and call its methods; only this file writes.
 */

import { ApiError, messageOf, type DcApi } from "#lib/dc/api.ts";
import { diffSteps, reviewOf, type StepsDiff } from "#lib/dc/diff.ts";
import { addPart, entries, getAt, newStep, ownerOf, setAt, simulate, SUMMARY_WORDS, type Section, type Simulation, type SummaryWords } from "#lib/dc/model.ts";
import type { Blueprint, BlueprintSummary, Definition, Generated, Guild, Problem, Step, StepEntry, Template, Validation } from "#lib/dc/types.ts";

import { COPY, type Copy } from "./copy";
import { STEP_WORDS_ES } from "./step-words.es.ts";
import { STEP_WORDS_PT } from "./step-words.pt.ts";

const snapshot = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export type LoadState = { kind: "loading" } | { kind: "ready" } | { kind: "signin" } | { kind: "error"; message: string };

export class Studio {
  readonly api: DcApi;
  // A starting value so the derived fields below type-check; the constructor sets the real one.
  readonly t: Copy = COPY.en;

  load = $state<LoadState>({ kind: "loading" });
  bots = $state<BlueprintSummary[]>([]);
  templates = $state<Template[]>([]);
  guilds = $state<Guild[]>([]);
  catalog = $state<StepEntry[]>([]);

  bot = $state<Blueprint | null>(null);
  def = $state<Definition>({});
  #savedJson = $state("{}");
  saving = $state(false);

  validation = $state<Validation | null>(null);
  checking = $state(false);

  entryKey = $state<string | null>(null);
  stepIndex = $state<number | null>(null);
  side = $state<"preview" | "inspect" | "trace">("preview");
  /** Bumped when steps move or the selection changes: the step form starts over from the data. */
  rev = $state(0);
  paletteOpen = $state(false);
  /** Where the palette inserts: after this index, or at the end. */
  insertAt = $state<number | null>(null);

  sim = $state<Simulation | null>(null);
  /** The step the dry run's signal is on: -1 the entry itself, `steps.length` done, null idle. */
  pulse = $state<number | null>(null);

  /** A finished run looked at step by step: the position in its trace, or null for the whole run. */
  replay = $state<number | null>(null);

  draft = $state<Generated | null>(null);
  generating = $state(false);
  /** An AI edit under review: the definition before it. The canvas shows the edit, marked. */
  review = $state<{ before: Definition; prompt: string } | null>(null);
  /** The definition before the last edit that was kept, for one Undo. */
  kept = $state<Definition | null>(null);

  readonly byDo = $derived(new Map(this.catalog.map((s) => [s.do, s])));
  readonly problems: Problem[] = $derived(this.validation?.problems ?? []);
  readonly entries = $derived(entries(this.def, this.problems, this.t.triggerTitles));
  readonly entry = $derived(this.entries.find((e) => e.key === this.entryKey) ?? this.entries[0] ?? null);
  readonly steps: Step[] = $derived(this.entry?.steps ?? []);
  readonly step: Step | null = $derived(this.stepIndex == null ? null : (this.steps[this.stepIndex] ?? null));
  readonly dirty = $derived(JSON.stringify(this.def) !== this.#savedJson);
  readonly running = $derived(this.pulse != null && this.pulse < this.steps.length && this.replay == null);
  /** What the AI edit under review changed, over the whole bot. */
  readonly changes = $derived(this.review ? reviewOf(this.review.before, this.def) : null);
  /** The open part's steps against the same part before the edit. */
  readonly stepChanges: StepsDiff | null = $derived.by(() => {
    if (!this.review || !this.entry) return null;
    const was = entries(this.review.before).find((e) => e.key === this.entry!.key);
    return diffSteps(was?.steps ?? [], this.steps);
  });

  /** The words step summaries are written with, in the panel's language. */
  readonly words: SummaryWords = SUMMARY_WORDS.en;

  constructor(api: DcApi, t: Copy) {
    this.api = api;
    this.t = t;
    this.words = t === COPY.es ? SUMMARY_WORDS.es : t === COPY.pt ? SUMMARY_WORDS.pt : SUMMARY_WORDS.en;
  }

  /** kon-dc names its steps in English: in Spanish and Portuguese the catalog takes that language's step words. */
  #localize(catalog: StepEntry[]): StepEntry[] {
    const words = this.t === COPY.es ? STEP_WORDS_ES : this.t === COPY.pt ? STEP_WORDS_PT : null;
    if (!words) return catalog;
    return catalog.map((s) => (words[s.do] ? { ...s, ...words[s.do] } : s));
  }

  async start(botId?: string | null) {
    this.load = { kind: "loading" };
    try {
      const [bots, catalog, templates] = await Promise.all([this.api.blueprints(), this.api.steps(), this.api.templates()]);
      this.bots = bots;
      this.catalog = this.#localize(catalog);
      this.templates = templates;
      this.guilds = await this.api.guilds().catch(() => []);
      const first = bots.find((b) => b.id === botId) ?? bots[0];
      if (first) await this.open(first.id);
      this.load = { kind: "ready" };
    } catch (e) {
      this.load = e instanceof ApiError && (e.status === 401 || e.status === 403) ? { kind: "signin" } : { kind: "error", message: messageOf(e) };
    }
  }

  async open(id: string) {
    this.rev++;
    const bot = await this.api.blueprint(id);
    this.#take(bot);
    this.entryKey = this.entries[0]?.key ?? null;
    this.stepIndex = null;
    this.side = "preview";
    this.sim = null;
    this.pulse = null;
    this.replay = null;
    this.draft = null;
    this.review = null;
    this.kept = null;
  }

  #take(bot: Blueprint) {
    this.bot = bot;
    this.def = snapshot(bot.definition);
    this.#savedJson = JSON.stringify(this.def);
    const i = this.bots.findIndex((b) => b.id === bot.id);
    if (i >= 0) this.bots[i] = bot;
    else this.bots = [bot, ...this.bots];
  }

  async newBot(name: string) {
    const bot = await this.api.createBlueprint({ name, definition: { commands: [{ name: "hello", description: "Say hello", steps: [{ do: "reply", content: "Hello, {{user.mention}}!", ephemeral: true }] }] } });
    this.bots = [bot, ...this.bots];
    await this.open(bot.id);
  }

  async fromTemplate(id: string) {
    const bot = await this.api.installTemplate(id);
    this.bots = [bot, ...this.bots];
    await this.open(bot.id);
  }

  // ── Checking ──

  async check() {
    const def = snapshot(this.def);
    this.checking = true;
    try {
      const v = await this.api.validate(def);
      // An answer for an older definition is dropped: the next check is on its way.
      if (JSON.stringify(def) === JSON.stringify(this.def)) this.validation = v;
    } catch {
      // The check is advisory: saving shows the server's reason anyway.
    } finally {
      this.checking = false;
    }
  }

  // ── Editing ──

  /** Puts `value` at `path` inside the definition (undefined removes it). */
  set(path: string, value: unknown) {
    this.def = setAt(this.def, path, value);
    this.sim = null;
    this.pulse = null;
    this.replay = null;
  }

  get(path: string): unknown {
    return getAt(this.def, path);
  }

  select(key: string) {
    this.rev++;
    this.entryKey = key;
    this.stepIndex = null;
    this.side = "preview";
    this.sim = null;
    this.pulse = null;
  }

  pick(index: number | null) {
    this.rev++;
    this.stepIndex = index;
    this.side = "inspect";
  }

  inspectEntry() {
    this.stepIndex = null;
    this.side = "inspect";
  }

  #steps(next: Step[]) {
    if (!this.entry) return;
    this.set(`${this.entry.key}.steps`, next);
  }

  openPalette(after: number | null = null) {
    this.insertAt = after;
    this.paletteOpen = true;
  }

  addStep(kind: string) {
    const entry = this.byDo.get(kind);
    if (!entry || !this.entry) return;
    const steps = [...this.steps];
    const at = this.insertAt == null ? steps.length : this.insertAt + 1;
    steps.splice(at, 0, newStep(entry));
    this.#steps(steps);
    this.insertAt = null;
    this.paletteOpen = false;
    this.pick(at);
  }

  updateStep(index: number, step: Step) {
    const steps = [...this.steps];
    steps[index] = step;
    this.#steps(steps);
  }

  removeStep(index: number) {
    this.rev++;
    this.#steps(this.steps.filter((_, i) => i !== index));
    if (this.stepIndex === index) this.stepIndex = null;
    else if (this.stepIndex != null && this.stepIndex > index) this.stepIndex -= 1;
  }

  duplicateStep(index: number) {
    const steps = [...this.steps];
    steps.splice(index + 1, 0, snapshot(steps[index]));
    this.#steps(steps);
    this.pick(index + 1);
  }

  moveStep(from: number, to: number) {
    this.rev++;
    if (to < 0 || to >= this.steps.length || from === to) return;
    const steps = [...this.steps];
    const [moved] = steps.splice(from, 1);
    steps.splice(to, 0, moved);
    this.#steps(steps);
    if (this.stepIndex === from) this.stepIndex = to;
  }

  addPart(section: Section) {
    const { def, key } = addPart(this.def, section);
    this.def = def;
    this.select(key);
    this.inspectEntry();
  }

  /** Removes the selected entry's part (a command, a whole panel, a form, an automation). */
  removeEntry() {
    if (!this.entry) return;
    const owner = ownerOf(this.entry.key);
    const isSub = this.entry.kind === "subcommand";
    const path = isSub ? this.entry.key : owner;
    this.set(path, undefined);
    this.entryKey = this.entries[0]?.key ?? null;
    this.stepIndex = null;
  }

  // ── Dry run ──

  async simulate() {
    if (!this.entry || this.running) return;
    this.replay = null;
    this.sim = simulate(snapshot(this.def), this.entry.key, snapshot(this.steps), this.words);
    this.side = "preview";
    const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const last = this.sim.trace.at(-1)?.index ?? -1;
    if (still) {
      this.pulse = this.steps.length;
      return;
    }
    // The signal walks the bus: the entry, then each step the run reached, one beat each.
    for (let i = -1; i <= last; i++) {
      this.pulse = i;
      await new Promise((r) => setTimeout(r, i < 0 ? 380 : 460));
      if (this.pulse !== i) return; // edited meanwhile
    }
    this.pulse = this.steps.length;
  }

  /** Looks at the finished run as it was after one step (a position in its trace). */
  replayTo(position: number | null) {
    if (!this.sim) return;
    const line = position == null ? null : this.sim.trace[Math.max(0, Math.min(position, this.sim.trace.length - 1))];
    this.replay = line ? this.sim.trace.indexOf(line) : null;
    this.pulse = line ? line.index : this.steps.length;
  }

  outcomeOf(index: number) {
    if (this.pulse == null || !this.sim) return null;
    if (index > this.pulse) return "pending";
    return this.sim.trace.find((l) => l.index === index)?.outcome ?? (index <= this.pulse ? "unreached" : "pending");
  }

  // ── AI draft ──

  /**
   * Asks the AI. With a bot open, it edits that bot: the canvas shows the edit marked (new,
   * changed, removed) until the person keeps or discards it. With nothing open yet, it drafts a
   * bot to replace or add.
   */
  async generate(prompt: string) {
    this.generating = true;
    this.draft = null;
    const editing = this.entries.length > 0 && !this.review;
    try {
      if (editing) {
        const before = snapshot(this.def);
        const answer = await this.api.generate(prompt, before);
        if (answer.definition && !answer.problems.length) {
          this.rev++;
          this.review = { before, prompt };
          this.kept = null;
          this.def = snapshot(answer.definition);
          this.sim = null;
          this.pulse = null;
          this.replay = null;
          // Open the first part the edit touched.
          const first = this.entries.find((e) => this.changes?.parts.has(e.key));
          if (first) this.entryKey = first.key;
          this.stepIndex = null;
        } else this.draft = answer;
        return;
      }
      this.draft = await this.api.generate(prompt);
    } catch (e) {
      this.draft = { definition: null, problems: [{ path: "", message: messageOf(e) }], attempts: 0 };
    } finally {
      this.generating = false;
    }
  }

  applyDraft(how: "replace" | "merge") {
    this.rev++;
    const d = this.draft?.definition;
    if (!d) return;
    if (how === "replace") this.def = snapshot(d);
    else {
      const next = snapshot(this.def);
      for (const s of ["commands", "panels", "modals", "triggers"] as const) {
        const add = (d[s] as unknown[] | undefined) ?? [];
        if (add.length) (next[s] as unknown[]) = [...((next[s] as unknown[] | undefined) ?? []), ...snapshot(add)];
      }
      this.def = next;
    }
    this.draft = null;
    this.entryKey = this.entries[0]?.key ?? null;
  }

  /** Keeps the AI edit under review; one Undo can still put the bot back. */
  keepReview() {
    if (!this.review) return;
    this.kept = this.review.before;
    this.review = null;
  }

  /** Drops the AI edit under review: the bot goes back to how it was. */
  discardReview() {
    if (!this.review) return;
    this.#restore(this.review.before);
    this.review = null;
  }

  undoKept() {
    if (!this.kept) return;
    this.#restore(this.kept);
    this.kept = null;
  }

  #restore(def: Definition) {
    this.rev++;
    this.def = snapshot(def);
    this.sim = null;
    this.pulse = null;
    this.replay = null;
    this.stepIndex = null;
    if (!this.entries.some((e) => e.key === this.entryKey)) this.entryKey = this.entries[0]?.key ?? null;
  }

  // ── Saving and publishing ──

  async save() {
    if (!this.bot || this.saving) return;
    this.saving = true;
    try {
      this.#take(await this.api.saveBlueprint(this.bot.id, { definition: snapshot(this.def) }));
    } finally {
      this.saving = false;
    }
  }

  async markPublished() {
    if (!this.bot) return;
    const bot = await this.api.saveBlueprint(this.bot.id, { status: "published" });
    this.bot = bot;
    const i = this.bots.findIndex((b) => b.id === bot.id);
    if (i >= 0) this.bots[i] = bot;
  }
}
