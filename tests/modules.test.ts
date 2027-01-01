import { describe, expect, it } from "vitest";

import catalog from "#lib/dc/demo-modules.json";
import type { ModuleInfo } from "#lib/dc/types.ts";
import { LOCALES } from "#lib/i18n.ts";
import { EE_PANELS, eePlanOf, GROUPS, groupOf, hasSettings, iconOf, missingRequired, moduleText, privilegedOf, STARTERS } from "#lib/ktg/modules.ts";
import { localizeTitles, messageFields } from "#lib/ktg/schema.ts";

const MODULES = catalog as unknown as ModuleInfo[];
const FREE = new Set(MODULES.map((m) => m.id));
const GROUPED = GROUPS.flatMap((g) => g.modules);

describe("the groups of modules", () => {
  it("place every free module, each in one group", () => {
    expect(MODULES.map((m) => m.id).filter((id) => !GROUPED.includes(id))).toEqual([]);
    expect(GROUPED.filter((id, i) => GROUPED.indexOf(id) !== i)).toEqual([]);
  });

  it("groupOf and iconOf follow the groups; a custom bot is its own kind", () => {
    for (const group of GROUPS) for (const id of group.modules) {
      expect(groupOf(id)).toBe(group.id);
      expect(iconOf(id)).toBe(group.icon);
    }
    expect(groupOf("blueprint-abc")).toBe("custom");
    expect(iconOf("blueprint-abc")).toBe("slash");
  });

  it("the modules a new server is offered first all exist", () => {
    expect(STARTERS.filter((id) => !FREE.has(id))).toEqual([]);
  });
});

describe("a module's name and description", () => {
  it.each(["es", "pt"] as const)("every module has them in %s, not left in English", (locale) => {
    const untranslated = MODULES.filter((m) => {
      const text = moduleText(m, locale);
      return text.name === m.name && text.description === m.description;
    }).map((m) => m.id);
    expect(untranslated).toEqual([]);
  });

  it("the paid modules have them too, in Spanish and Portuguese (their English comes from the server)", () => {
    const paid = GROUPED.filter((id) => !FREE.has(id));
    expect(paid.length).toBeGreaterThan(0);
    for (const locale of ["es", "pt"] as const) for (const id of paid) {
      const text = moduleText({ id, name: "", description: "" }, locale);
      expect(text.name.trim() && text.description.trim(), `${locale}:${id}`).toBeTruthy();
    }
  });

  it("a module with no translation keeps what the server says", () => {
    for (const locale of LOCALES) expect(moduleText({ id: "blueprint-x", name: "My bot", description: "Mine" }, locale)).toEqual({ name: "My bot", description: "Mine" });
  });
});

describe("what a module needs", () => {
  it("privilegedOf names the gateway permissions to switch on by hand", () => {
    expect(privilegedOf(0)).toEqual([]);
    expect(privilegedOf(1 << 1)).toEqual(["members"]);
    expect(privilegedOf((1 << 1) | (1 << 8) | (1 << 15))).toEqual(["members", "presence", "content"]);
    // Bits that are not privileged (guilds, guild messages) ask for nothing.
    expect(privilegedOf(1 | (1 << 9))).toEqual([]);
  });

  it("missingRequired lists the required settings still empty", () => {
    const m = { configSchema: { type: "object", required: ["channelId", "roleIds", "text"] } as never };
    expect(missingRequired({ ...m, config: {} })).toEqual(["channelId", "roleIds", "text"]);
    expect(missingRequired({ ...m, config: { channelId: "", roleIds: [], text: null } })).toEqual(["channelId", "roleIds", "text"]);
    expect(missingRequired({ ...m, config: { channelId: "1", roleIds: ["2"], text: "hi" } })).toEqual([]);
    // 0 and false are answers, not gaps.
    expect(missingRequired({ configSchema: { required: ["n", "on"] } as never, config: { n: 0, on: false } })).toEqual([]);
    expect(missingRequired({ configSchema: {} as never, config: {} })).toEqual([]);
  });

  it("in the catalog, welcome cannot be switched on without its channel", () => {
    const welcome = MODULES.find((m) => m.id === "welcome")!;
    expect(missingRequired({ ...welcome, config: {} })).toContain("channelId");
    expect(hasSettings(welcome)).toBe(true);
    expect(hasSettings({ configSchema: { type: "object" } as never })).toBe(false);
  });
});

describe("the paid modules and their plan", () => {
  it("Plus covers the guard, Security Plus and pictures; Pro, the AI modules", () => {
    expect(["guard", "security-plus", "imagine"].map(eePlanOf)).toEqual(["plus", "plus", "plus"]);
    expect(["ai-commands", "ai-helpdesk", "ai-moderation", "ai-persona"].map(eePlanOf)).toEqual(["pro", "pro", "pro", "pro"]);
  });

  it("a free module needs no plan", () => {
    expect(MODULES.map((m) => eePlanOf(m.id)).filter(Boolean)).toEqual([]);
  });

  it("every paid module with a screen of its own is in a group", () => {
    expect([...EE_PANELS].filter((id) => !GROUPED.includes(id))).toEqual([]);
  });
});

describe("a module's settings form, in the panel's language", () => {
  const titlesOf = (schema: unknown): string[] => {
    const s = schema as { title?: string; properties?: Record<string, unknown>; items?: unknown };
    return [...(s.title ? [s.title] : []), ...Object.values(s.properties ?? {}).flatMap(titlesOf), ...(s.items && !Array.isArray(s.items) ? titlesOf(s.items) : [])];
  };

  it("English is left as the server wrote it", () => {
    for (const m of MODULES) expect(titlesOf(localizeTitles(m.configSchema as never, "en"))).toEqual(titlesOf(m.configSchema));
  });

  it.each(["es", "pt"] as const)("in %s, no setting of any free module keeps its English name", (locale) => {
    const left: string[] = [];
    for (const m of MODULES) {
      const before = titlesOf(m.configSchema);
      const after = titlesOf(localizeTitles(m.configSchema as never, locale));
      before.forEach((title, i) => {
        // A name that is the same word in both languages (Emoji, Total) is not a gap.
        if (after[i] === title && /[a-z]{4,} [a-z]{3,}/i.test(title)) left.push(`${m.id}: ${title}`);
      });
    }
    expect(left).toEqual([]);
  });

  it("does not change the schema it is given", () => {
    const welcome = MODULES.find((m) => m.id === "welcome")!;
    const copy = JSON.stringify(welcome.configSchema);
    localizeTitles(welcome.configSchema as never, "pt");
    expect(JSON.stringify(welcome.configSchema)).toBe(copy);
  });

  it("finds the messages the bot sends, to preview them", () => {
    const welcome = MODULES.find((m) => m.id === "welcome")!;
    expect(messageFields(welcome.configSchema as never).map((f) => f.key)).toContain("message");
  });
});
