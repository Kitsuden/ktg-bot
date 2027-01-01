/**
 * How each of KTG Bot's settings is read from the environment (src/env.ts): what is accepted, what
 * a value becomes, and what is refused when the process starts. Plain functions, so they are tested.
 */

/** An http(s) origin, or nothing. A path or a query would be dropped, so they are refused. */
export function origin(name: string) {
  return (value: string | undefined): string | undefined => {
    if (!value) return undefined;
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${name} must be an http(s) URL`);
    if (url.pathname !== "/" || url.search) throw new Error(`${name} is an origin only, e.g. http://kitsuden_api:3000`);
    return url.origin;
  };
}

/** A full http(s) URL (a page, so a path is fine), or nothing. */
export function page(name: string) {
  return (value: string | undefined): string | undefined => {
    if (!value) return undefined;
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${name} must be an http(s) URL`);
    return url.href;
  };
}

/** `on`, `true`, `1` or `yes` switch it on; anything else, and nothing, leaves it off. */
export function flag(value: string | undefined): boolean {
  return /^(on|true|1|yes)$/i.test((value ?? "").trim());
}

/** One line of plain text, or nothing. */
export function line(max: number) {
  return (value: string | undefined): string | undefined => {
    const text = (value ?? "").replace(/\s+/g, " ").trim();
    return text ? text.slice(0, max) : undefined;
  };
}

/** An email address to write to, or nothing. */
export function email(name: string) {
  return (value: string | undefined): string | undefined => {
    const text = (value ?? "").trim();
    if (!text) return undefined;
    if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(text)) throw new Error(`${name} must be an email address`);
    return text;
  };
}
