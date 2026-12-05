/**
 * The studio's settings, read when the process starts (SvelteKit 3: `$app/env/private`).
 * Both are optional: with neither, the studio runs as an in-memory demo.
 */
import { defineEnvVars } from "@sveltejs/kit/env";

/** An http(s) origin, or nothing. A path or a query would be dropped, so they are refused. */
function origin(name: string) {
  return (value: string | undefined): string | undefined => {
    if (!value) return undefined;
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${name} must be an http(s) URL`);
    if (url.pathname !== "/" || url.search) throw new Error(`${name} is an origin only, e.g. http://kitsuden_api:3000`);
    return url.origin;
  };
}

/** A full http(s) URL (a page, so a path is fine), or nothing. */
function page(name: string) {
  return (value: string | undefined): string | undefined => {
    if (!value) return undefined;
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`${name} must be an http(s) URL`);
    return url.href;
  };
}

export const variables = defineEnvVars({
  KITSUDEN_API_URL: {
    schema: origin("KITSUDEN_API_URL"),
    description: "Kitsuden's API as the studio's server reaches it (e.g. http://kitsuden_api:3000). Empty: demo mode.",
  },
  KTG_TERMS_URL: {
    schema: page("KTG_TERMS_URL"),
    description: "The deployment's terms of service page, linked at the foot of the sign-in. Empty: no link.",
  },
  KTG_PRIVACY_URL: {
    schema: page("KTG_PRIVACY_URL"),
    description: "The deployment's privacy policy page, linked at the foot of the sign-in. Empty: no link.",
  },
});
