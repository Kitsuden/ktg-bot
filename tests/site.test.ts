import { describe, expect, it } from "vitest";

import { LOCALES } from "#lib/i18n.ts";
import { catalogGroups, FREE_MODULES } from "#lib/site/catalog.server.ts";
import { longDate, SITE_COPY } from "#lib/site/copy.ts";
import { DOC_SLUGS, DOCS, INSTALL_COMMAND, isDocSlug, type Block, type DocPage } from "#lib/site/docs.ts";
import { inline } from "#lib/site/inline.ts";
import { isLegalDoc, LEGAL_DOCS, LEGAL_UPDATED, legalDoc } from "#lib/site/legal.ts";
import { IMAGES_PER_DAY, MEMBERSHIP_FEE_PERCENT, PLANS, price } from "#lib/site/plans.ts";

import { textsOf } from "./shape.ts";

const kind = (block: Block) => Object.keys(block)[0];
/** A page's outline: how many sections, and which kind of block each has, in order. */
const outline = (page: DocPage) => page.sections.map((s) => s.blocks.map((b) => ("list" in b ? `list/${b.list.length}` : "steps" in b ? `steps/${b.steps.length}` : kind(b))));
const codeOf = (page: DocPage) => page.sections.flatMap((s) => s.blocks.flatMap((b) => ("code" in b ? [b.code] : [])));
const codeSpans = (page: DocPage) => textsOf(page).flatMap(({ text }) => inline(text).filter((p) => p.kind === "code").map((p) => p.value)).sort();

describe("the docs", () => {
  it("have every page in every language", () => {
    for (const locale of LOCALES) expect(Object.keys(DOCS[locale]).sort()).toEqual([...DOC_SLUGS].sort());
  });

  it.each(DOC_SLUGS)("%s has the same outline in the three languages", (slug) => {
    expect(outline(DOCS.es[slug])).toEqual(outline(DOCS.en[slug]));
    expect(outline(DOCS.pt[slug])).toEqual(outline(DOCS.en[slug]));
  });

  it.each(DOC_SLUGS)("%s names the same settings and addresses in the three languages", (slug) => {
    // `KTG_ORIGIN`, `/api/dc/interactions`, `.env`: code is not translated.
    expect(codeSpans(DOCS.es[slug])).toEqual(codeSpans(DOCS.en[slug]));
    expect(codeSpans(DOCS.pt[slug])).toEqual(codeSpans(DOCS.en[slug]));
  });

  it("no page has an empty title, lead, heading or text", () => {
    for (const locale of LOCALES) expect(textsOf(DOCS[locale]).filter(({ text }) => !text.trim()).map((t) => `${locale}:${t.path}`)).toEqual([]);
  });

  it("the install page gives the one-line install of the latest release, the same in every language", () => {
    expect(INSTALL_COMMAND).toBe("curl -fsSL https://github.com/Kitsuden/ktg-bot/releases/latest/download/install.sh | sh");
    for (const locale of LOCALES) expect(codeOf(DOCS[locale]["self-host"])).toEqual([INSTALL_COMMAND]);
  });

  it("isDocSlug knows only the pages there are", () => {
    expect(isDocSlug("start")).toBe(true);
    for (const value of ["", "Start", "legal", "../start", "__proto__"]) expect(isDocSlug(value)).toBe(false);
  });
});

describe("the legal pages", () => {
  const fill = { operator: "Example Labs S.A.", email: "hello@example.test" };

  it.each(LEGAL_DOCS)("%s has the same outline in the three languages", (doc) => {
    const pages = LOCALES.map((locale) => legalDoc(doc, locale, fill));
    for (const page of pages) expect(outline(page)).toEqual(outline(pages[0]));
  });

  it.each(LEGAL_DOCS)("%s names who runs the service and how to write to them, and leaves no placeholder", (doc) => {
    for (const locale of LOCALES) {
      const text = textsOf(legalDoc(doc, locale, fill)).map((t) => t.text).join("\n");
      expect(text).toContain(fill.operator);
      expect(text).toContain(fill.email);
      expect(text).not.toMatch(/\{[a-z]+\}/);
    }
  });

  it("the privacy policy says what is kept of messages, and that data is not sold", () => {
    expect(textsOf(legalDoc("privacy", "en", fill)).map((t) => t.text).join("\n")).toMatch(/not sold/);
    expect(textsOf(legalDoc("privacy", "es", fill)).map((t) => t.text).join("\n")).toMatch(/No se venden datos/);
    expect(textsOf(legalDoc("privacy", "pt", fill)).map((t) => t.text).join("\n")).toMatch(/não são vendidos/);
  });

  it("filling in a name does not change the source text", () => {
    legalDoc("terms", "en", { operator: "First", email: "first@example.test" });
    const second = textsOf(legalDoc("terms", "en", { operator: "Second", email: "second@example.test" })).map((t) => t.text).join("\n");
    expect(second).toContain("Second");
    expect(second).not.toContain("First");
  });

  it("has a real date, written in each language", () => {
    expect(LEGAL_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(LEGAL_UPDATED))).toBe(false);
    expect(longDate("2027-01-01", "en")).toBe("January 1, 2027");
    expect(longDate("2027-01-01", "es")).toBe("1 de enero de 2027");
    expect(longDate("2027-01-01", "pt")).toBe("1 de janeiro de 2027");
  });

  it("isLegalDoc knows only terms and privacy", () => {
    expect(LEGAL_DOCS.every(isLegalDoc)).toBe(true);
    for (const value of ["", "cookies", "Terms", "constructor"]) expect(isLegalDoc(value)).toBe(false);
  });
});

describe("the plans", () => {
  it("are Free, Plus at $5 and Pro at $12, and a year costs ten months", () => {
    expect(PLANS.map((p) => [p.id, p.monthly, p.yearly])).toEqual([
      ["free", 0, 0],
      ["plus", 5, 50],
      ["pro", 12, 120],
    ]);
    for (const plan of PLANS) expect(plan.yearly).toBe(plan.monthly * 10);
  });

  it("only Pro has a trial, of seven days", () => {
    expect(PLANS.filter((p) => p.trialDays > 0).map((p) => [p.id, p.trialDays])).toEqual([["pro", 7]]);
  });

  it("the page names each plan, with features, in every language", () => {
    for (const locale of LOCALES) {
      const plans = SITE_COPY[locale].pricing.plans;
      expect(Object.keys(plans).sort()).toEqual(PLANS.map((p) => p.id).sort());
      for (const plan of PLANS) expect(plans[plan.id].features.length).toBeGreaterThanOrEqual(5);
    }
  });

  it("the page states the same figures the plans have", () => {
    for (const locale of LOCALES) {
      const p = SITE_COPY[locale].pricing;
      expect(p.plans.plus.features.join(" ")).toContain(String(IMAGES_PER_DAY.plus));
      expect(p.plans.pro.features.join(" ")).toContain(String(IMAGES_PER_DAY.pro));
      expect(p.trial(7)).toContain("7");
      const fee = p.notes.map((n) => (typeof n === "function" ? n(MEMBERSHIP_FEE_PERCENT) : n)).join(" ");
      expect(fee).toContain(`${MEMBERSHIP_FEE_PERCENT}`);
    }
  });

  it("a price is written as US dollars, with no cents", () => {
    expect(price(5, "en")).toBe("$5");
    expect(price(120, "en")).toBe("$120");
    for (const locale of LOCALES) expect(price(12, locale)).toMatch(/12/);
    for (const locale of LOCALES) expect(price(12, locale)).toMatch(/\$/);
  });
});

describe("the catalog the public pages list", () => {
  it("puts every free module in exactly one group", () => {
    for (const locale of LOCALES) {
      const ids = catalogGroups(locale).flatMap((g) => g.modules.map((m) => m.id));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBe(FREE_MODULES);
    }
  });

  it("names every group on the home page, in every language", () => {
    for (const locale of LOCALES) {
      const words = SITE_COPY[locale].home.groups;
      for (const group of catalogGroups(locale)) expect(words[group.id].title.trim() && words[group.id].body.trim(), group.id).toBeTruthy();
    }
  });

  it("gives each module a name and a description", () => {
    for (const locale of LOCALES) for (const group of catalogGroups(locale)) for (const m of group.modules) expect(m.name.trim() && m.description.trim(), `${locale}:${m.id}`).toBeTruthy();
  });
});

describe("inline", () => {
  it("leaves plain text alone", () => {
    expect(inline("Nothing special here.")).toEqual([{ kind: "text", value: "Nothing special here." }]);
  });

  it("marks what is between backticks as code", () => {
    expect(inline("Set `KTG_ORIGIN` in `.env`.")).toEqual([
      { kind: "text", value: "Set " },
      { kind: "code", value: "KTG_ORIGIN" },
      { kind: "text", value: " in " },
      { kind: "code", value: ".env" },
      { kind: "text", value: "." },
    ]);
  });

  it("links a bare address, without the full stop after it", () => {
    expect(inline("Open https://discord.com/developers/applications.")).toEqual([
      { kind: "text", value: "Open " },
      { kind: "link", value: "https://discord.com/developers/applications" },
      { kind: "text", value: "." },
    ]);
  });

  it("does not link an address inside code, nor anything that is not http(s)", () => {
    expect(inline("`https://bot.example.com/api`").map((p) => p.kind)).toEqual(["code"]);
    expect(inline("javascript:alert(1) ftp://x.test").map((p) => p.kind)).toEqual(["text"]);
  });

  it("never returns markup: a tag stays text", () => {
    expect(inline('<img src=x onerror="a()">')).toEqual([{ kind: "text", value: '<img src=x onerror="a()">' }]);
  });
});
