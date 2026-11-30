/**
 * What an edit did to a blueprint: which parts are new, changed or gone, and inside a part which
 * steps are new, changed (and which of their settings) or removed. The command editor marks the
 * circuit with it while the person reviews an AI edit.
 */

import { entries, getAt, type Entry } from "./model";
import type { Definition, Step } from "./types";

export type Change = "added" | "changed" | "removed";

export interface FieldChange {
  field: string;
  before?: unknown;
  after?: unknown;
}

export interface StepsDiff {
  /** One mark per step of the new list: null when it did not change. */
  marks: Array<Change | null>;
  /** For each changed step (by its index in the new list), the settings that differ. */
  fields: Map<number, FieldChange[]>;
  /** Steps of the old list that are gone. */
  removed: Step[];
}

const json = (v: unknown) => JSON.stringify(v ?? null);

/** The settings that differ between two versions of a step. */
export function fieldChanges(before: Step, after: Step): FieldChange[] {
  const a = before as Record<string, unknown>;
  const b = after as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => json(a[k]) !== json(b[k])).map((field) => ({ field, before: a[field], after: b[field] }));
}

/**
 * Lines up two step lists: the longest run of identical steps stays put; around it, a removed step
 * and an added one of the same kind are one changed step, and the rest are added or removed.
 */
export function diffSteps(before: Step[], after: Step[]): StepsDiff {
  const A = before.map(json);
  const B = after.map(json);
  const n = A.length;
  const m = B.length;
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = A[i] === B[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const marks: Array<Change | null> = new Array(m).fill(null);
  const fields = new Map<number, FieldChange[]>();
  const removed: Step[] = [];
  let gone: number[] = [];
  let added: number[] = [];
  const settle = () => {
    // Inside one gap, an old step and a new one of the same kind are the same step, edited.
    for (const j of added) {
      const k = gone.findIndex((i) => before[i].do === after[j].do);
      if (k >= 0) {
        const [i] = gone.splice(k, 1);
        marks[j] = "changed";
        fields.set(j, fieldChanges(before[i], after[j]));
      } else marks[j] = "added";
    }
    for (const i of gone) removed.push(before[i]);
    gone = [];
    added = [];
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) {
      settle();
      i++;
      j++;
    } else if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) added.push(j++);
    else gone.push(i++);
  }
  settle();
  return { marks, fields, removed };
}

export interface Review {
  /** A part's key in the new definition → how it changed (missing: unchanged). */
  parts: Map<string, Change>;
  /** Parts of the old definition that are gone, by title. */
  removedParts: Entry[];
  added: number;
  changed: number;
  removed: number;
}

/** Everything an edit did, counted in steps (a whole new or removed part counts its steps). */
export function reviewOf(before: Definition, after: Definition): Review {
  const old = new Map(entries(before).map((e) => [e.key, e]));
  const now = entries(after);
  const parts = new Map<string, Change>();
  let added = 0;
  let changed = 0;
  let removed = 0;
  for (const e of now) {
    const was = old.get(e.key);
    if (!was) {
      parts.set(e.key, "added");
      added += Math.max(e.steps.length, 1);
      continue;
    }
    const d = diffSteps(was.steps, e.steps);
    const a = d.marks.filter((x) => x === "added").length;
    const c = d.marks.filter((x) => x === "changed").length;
    added += a;
    changed += c;
    removed += d.removed.length;
    // The part's own settings (a command's name or options) count as one change.
    const shell = (def: Definition, key: string) => {
      const part = getAt(def, key);
      if (!part || typeof part !== "object") return "";
      const { steps: _s, subcommands: _c, components: _r, ...rest } = part as Record<string, unknown>;
      return json(rest);
    };
    const own = shell(before, was.key) !== shell(after, e.key);
    if (own) changed++;
    if (a || c || d.removed.length || own) parts.set(e.key, "changed");
  }
  const keys = new Set(now.map((e) => e.key));
  const removedParts = [...old.values()].filter((e) => !keys.has(e.key));
  for (const e of removedParts) removed += Math.max(e.steps.length, 1);
  return { parts, removedParts, added, changed, removed };
}
