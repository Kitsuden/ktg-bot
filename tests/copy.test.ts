import { describe, expect, it } from "vitest";

import { LOCALES } from "#lib/i18n.ts";
import { COPY as APP_COPY } from "#lib/ktg/copy.ts";
import { EE_COPY } from "#lib/ktg/ee-copy.ts";
import { SETTING_HELP_ES } from "#lib/ktg/setting-help.es.ts";
import { SETTING_HELP_PT } from "#lib/ktg/setting-help.pt.ts";
import { SETTING_DEFAULTS_ES, SETTING_TITLES_ES } from "#lib/ktg/setting-titles.es.ts";
import { SETTING_DEFAULTS_PT, SETTING_TITLES_PT } from "#lib/ktg/setting-titles.pt.ts";
import { SITE_COPY } from "#lib/site/copy.ts";
import { COPY as STUDIO_COPY } from "#lib/studio/copy.ts";
import { STEP_WORDS_ES } from "#lib/studio/step-words.es.ts";
import { STEP_WORDS_PT } from "#lib/studio/step-words.pt.ts";

import { shapeOf, textsOf } from "./shape.ts";

/** The placeholders a text carries (`{name}`, `{{user}}`): a translation must keep them all. */
const placeholders = (text: string) => (text.match(/\{\{?[a-zA-Z0-9_.|:-]+\}?\}/g) ?? []).sort();

/**
 * English is what Discord and kon-dc already speak, so a table that only renames their words (a
 * permission's name) is empty in English. There, the other languages are compared with each other.
 */
function likeEnglish(value: unknown, english: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value) || !english || typeof english !== "object") return value;
  if (Object.keys(english).length === 0) return {};
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, likeEnglish(v, (english as Record<string, unknown>)[k])]));
}

const TREES = { "the panel": APP_COPY, "the command editor": STUDIO_COPY, "the paid screens": EE_COPY, "the public pages": SITE_COPY };

describe.each(Object.entries(TREES))("%s, in every language", (_name, tree) => {
  it("has the three languages", () => {
    expect(Object.keys(tree).sort()).toEqual([...LOCALES].sort());
  });

  it.each(["es", "pt"] as const)("%s says the same things as English", (locale) => {
    expect(shapeOf(likeEnglish(tree[locale], tree.en))).toEqual(shapeOf(tree.en));
  });

  it("Spanish and Portuguese translate the same words", () => {
    // Also inside the tables English leaves empty (names Discord already gives in English).
    expect(shapeOf(tree.pt)).toEqual(shapeOf(tree.es));
  });

  it("a text is left blank in every language or in none", () => {
    // A blank is sometimes meant (a field with no help line): then no language has one there.
    const blank = (locale: (typeof LOCALES)[number]) => textsOf(tree[locale]).filter(({ text }) => text.trim() === "").map((e) => e.path).sort();
    expect(blank("es")).toEqual(blank("en"));
    expect(blank("pt")).toEqual(blank("en"));
  });
});

describe("Portuguese is a translation, not a copy of Spanish", () => {
  it.each(Object.entries(TREES))("%s", (_name, tree) => {
    const es = textsOf(tree.es);
    const pt = new Map(textsOf(tree.pt).map(({ path, text }) => [path, text]));
    // Short words are often the same in both (Plus, Pro, Discord, "Canal"): only sentences count.
    const sentences = es.filter(({ text }) => text.length >= 20);
    const same = sentences.filter(({ path, text }) => pt.get(path) === text);
    expect(sentences.length).toBeGreaterThan(5);
    expect(same.length / sentences.length).toBeLessThan(0.15);
  });
});

describe("the settings' names and help", () => {
  const tables = [
    ["titles", SETTING_TITLES_ES, SETTING_TITLES_PT],
    ["default messages", SETTING_DEFAULTS_ES, SETTING_DEFAULTS_PT],
    ["help", SETTING_HELP_ES, SETTING_HELP_PT],
  ] as const;

  it.each(tables)("%s: Portuguese covers what Spanish covers", (_name, es, pt) => {
    expect(Object.keys(es).filter((key) => !(key in pt))).toEqual([]);
  });

  it.each(tables)("%s: no translation is empty", (_name, es, pt) => {
    for (const table of [es, pt]) expect(Object.entries(table).filter(([, text]) => !text.trim()).map(([key]) => key)).toEqual([]);
  });

  it("a default message keeps its placeholders in every language", () => {
    for (const [english, spanish] of Object.entries(SETTING_DEFAULTS_ES)) expect(placeholders(spanish), english).toEqual(placeholders(english));
    for (const [english, portuguese] of Object.entries(SETTING_DEFAULTS_PT)) expect(placeholders(portuguese), english).toEqual(placeholders(english));
  });

  it("every step of the command editor has its words in Spanish and Portuguese", () => {
    expect(Object.keys(STEP_WORDS_PT).sort()).toEqual(Object.keys(STEP_WORDS_ES).sort());
    for (const words of [STEP_WORDS_ES, STEP_WORDS_PT]) for (const [step, w] of Object.entries(words)) expect(w.label.trim() && w.description.trim(), step).toBeTruthy();
  });
});

describe("the words KTG Bot never shows", () => {
  // Kitsuden is where the bot runs; its internals (kons, the core) are not the person's concern.
  const INTERNAL = /\bkons?\b|\bn[úu]cleo\b|\bcore\b/i;

  it.each(Object.entries(TREES))("%s", (_name, tree) => {
    const found = LOCALES.flatMap((locale) => textsOf(tree[locale]).filter(({ text }) => INTERNAL.test(text)).map(({ path }) => `${locale}:${path}`));
    expect(found).toEqual([]);
  });

  it("the settings' and the steps' translations", () => {
    const tables = { SETTING_TITLES_ES, SETTING_TITLES_PT, SETTING_HELP_ES, SETTING_HELP_PT, STEP_WORDS_ES, STEP_WORDS_PT };
    // The key is the server's English text; only what the person reads (the value) counts.
    const found = Object.entries(tables).flatMap(([name, table]) => textsOf(Object.values(table)).filter(({ text }) => INTERNAL.test(text)).map(({ text }) => `${name}: ${text.slice(0, 60)}`));
    expect(found).toEqual([]);
  });
});
