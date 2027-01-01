/**
 * The languages KTG Bot speaks, and how one is chosen for a request: `?lang=`, then the choice the
 * person made before (a cookie), then the browser's `Accept-Language`, then English.
 */

export const LOCALES = ["es", "en", "pt"] as const;
export type Locale = (typeof LOCALES)[number];

/** Each language in its own words, for the switch. */
export const LOCALE_NAMES: Record<Locale, string> = { es: "Español", en: "English", pt: "Português" };

/** The word for "language" in each language, over the switch. */
export const LANGUAGE_WORD: Record<Locale, string> = { es: "Idioma", en: "Language", pt: "Idioma" };

/** Where the choice is kept. Not a secret: the page's own switch may read it. */
export const LOCALE_COOKIE = "ktg-lang";
export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** `pt-BR` → pt, `es_419` → es; a language KTG Bot does not speak → null. */
export function localeOf(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const language = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(language) ? language : null;
}

/** The first language of an `Accept-Language` header that KTG Bot speaks, by the browser's own order. */
export function fromAcceptLanguage(header: string | null | undefined): Locale | null {
  if (!header) return null;
  const wanted = header
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)?.[1]).find((v) => v !== undefined);
      const weight = q === undefined ? 1 : Number(q);
      return { tag: tag ?? "", weight: Number.isFinite(weight) ? weight : 0, index };
    })
    .filter((w) => w.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  for (const w of wanted) {
    const locale = localeOf(w.tag);
    if (locale) return locale;
  }
  return null;
}

export function pickLocale(input: { query?: string | null; cookie?: string | null; acceptLanguage?: string | null }): Locale {
  return localeOf(input.query) ?? localeOf(input.cookie) ?? fromAcceptLanguage(input.acceptLanguage) ?? DEFAULT_LOCALE;
}
