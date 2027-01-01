import { describe, expect, it } from "vitest";

import { DEFAULT_LOCALE, fromAcceptLanguage, isLocale, localeOf, LOCALE_NAMES, LOCALES, pickLocale } from "#lib/i18n.ts";

describe("the languages", () => {
  it("are Spanish, English and Portuguese, each with its own name", () => {
    expect([...LOCALES].sort()).toEqual(["en", "es", "pt"]);
    expect(Object.keys(LOCALE_NAMES).sort()).toEqual(["en", "es", "pt"]);
    expect(DEFAULT_LOCALE).toBe("en");
  });

  it("isLocale refuses anything else", () => {
    expect(isLocale("pt")).toBe(true);
    for (const value of ["fr", "", "ES", null, undefined, 3, {}]) expect(isLocale(value)).toBe(false);
  });
});

describe("localeOf", () => {
  it("keeps the language of a regional tag", () => {
    expect(localeOf("pt-BR")).toBe("pt");
    expect(localeOf("es_419")).toBe("es");
    expect(localeOf(" EN-us ")).toBe("en");
  });

  it("is null for a language KTG Bot does not speak, and for nothing", () => {
    for (const tag of ["fr", "de-DE", "", null, undefined, "*"]) expect(localeOf(tag)).toBeNull();
  });
});

describe("fromAcceptLanguage", () => {
  it("takes the first language it speaks, in the browser's order", () => {
    expect(fromAcceptLanguage("pt-BR,pt;q=0.9,en;q=0.8")).toBe("pt");
    expect(fromAcceptLanguage("fr-FR,fr;q=0.9,es;q=0.8,en;q=0.7")).toBe("es");
  });

  it("orders by weight, not by position", () => {
    expect(fromAcceptLanguage("en;q=0.2,es;q=0.9")).toBe("es");
    expect(fromAcceptLanguage("en;q=0.5, pt;q=0.5")).toBe("en");
  });

  it("skips a language the browser refuses (q=0)", () => {
    expect(fromAcceptLanguage("es;q=0,pt;q=0.1")).toBe("pt");
    expect(fromAcceptLanguage("es;q=0")).toBeNull();
  });

  it("is null with nothing it speaks", () => {
    for (const header of ["fr,de;q=0.8", "*", "", null, undefined, ";;;,,"]) expect(fromAcceptLanguage(header)).toBeNull();
  });
});

describe("pickLocale", () => {
  it("prefers the address, then the saved choice, then the browser", () => {
    expect(pickLocale({ query: "pt", cookie: "es", acceptLanguage: "en" })).toBe("pt");
    expect(pickLocale({ query: null, cookie: "es", acceptLanguage: "en" })).toBe("es");
    expect(pickLocale({ acceptLanguage: "pt-BR" })).toBe("pt");
  });

  it("ignores a value it does not know and goes on to the next", () => {
    expect(pickLocale({ query: "xx", cookie: "es" })).toBe("es");
    expect(pickLocale({ query: "xx", cookie: "yy", acceptLanguage: "pt" })).toBe("pt");
  });

  it("falls back to English", () => {
    expect(pickLocale({})).toBe("en");
    expect(pickLocale({ query: "fr", cookie: "de", acceptLanguage: "it" })).toBe("en");
  });
});
