/**
 * KTG Bot's server does two things: it serves the page, and it forwards a short list of Kitsuden's
 * routes: `<base>/api/dc/*` (kon-dc), `<base>/api/dc-ee/*` (kon-dc-ee, when installed) and the
 * core's account routes in AUTH_ROUTES (sign-in, second factor, the session, the account page,
 * sign-out), so the sign-in screen sets Kitsuden's session cookie on KTG Bot's own origin, and the
 * core's two first-run routes in SYSTEM_ROUTES, so the first administrator is created from KTG Bot's
 * own sign-in screen with the one-time token from the API's log. Nothing else goes through: not
 * another kon's routes, not the rest of the core.
 *
 * It forwards the person's own cookie and holds no credential of its own, so Kitsuden decides
 * every call exactly as it does for the admin (session, role, RLS). Put KTG Bot's origin in
 * Kitsuden's ALLOWED_ORIGINS. With KITSUDEN_API_URL unset there is nothing to forward to: the page
 * runs as a demo, in memory.
 *
 * Hardening:
 * - The visitor's address goes to Kitsuden as `X-Forwarded-For`, REPLACING whatever the browser
 *   sent. Without it every request came from KTG Bot's container: the core counted all sign-in
 *   attempts against one address (one person could lock everyone out, and no one was limited
 *   alone) and took the calls for internal ones, which its rate limit skips. Behind a proxy, set
 *   adapter-node's ADDRESS_HEADER and XFF_DEPTH so the address is the visitor's, not the proxy's.
 * - A write from another site is refused before it is forwarded (Origin, Sec-Fetch-Site).
 * - Every answer carries headers that keep the page out of frames and keep referrers and sniffing
 *   in check; account answers are never cached.
 */

import { KITSUDEN_API_URL } from "$app/env/private";
import type { Handle } from "@sveltejs/kit/hooks";

import { LOCALE_COOKIE, localeOf, pickLocale } from "#lib/i18n.ts";

type RequestEvent = Parameters<Handle>[0]["event"];
type Resolve = Parameters<Handle>[0]["resolve"];

const DC = `${__KTG_BASE__}/api/dc/`;
const DC_EE = `${__KTG_BASE__}/api/dc-ee/`;
const AUTH = `${__KTG_BASE__}/api/auth/`;
const SYSTEM = `${__KTG_BASE__}/api/system/`;
/**
 * The core's first run: whether an administrator exists, and creating the first one. The core
 * guards the second itself: it needs the one-time token from the API's log (on any non-loopback
 * install), refuses once an administrator exists, and rate-limits it like a sign-in.
 */
const SYSTEM_ROUTES = new Map([
  ["init-check", "GET"],
  ["setup", "POST"],
]);
/** The only core routes forwarded, with the one method each takes. */
const AUTH_ROUTES = new Map([
  ["sign-in/email", "POST"],
  // better-auth's username plugin, when the core has it (a 404 otherwise).
  ["sign-in/username", "POST"],
  ["two-factor/verify-totp", "POST"],
  ["two-factor/verify-backup-code", "POST"],
  ["get-session", "GET"],
  ["sign-out", "POST"],
  // The account page: the person's own name, password and devices. better-auth answers each one
  // for the session's own user only.
  ["list-accounts", "GET"],
  ["update-user", "POST"],
  ["change-password", "POST"],
  ["list-sessions", "GET"],
  ["revoke-session", "POST"],
  ["revoke-other-sessions", "POST"],
]);
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);
const FORWARD_REQUEST = ["cookie", "content-type", "accept", "accept-language", "origin", "user-agent", "if-match"];
// `location`: kon-dc-ee's sign-in with Discord answers with a redirect.
const FORWARD_RESPONSE = ["content-type", "set-cookie", "etag", "retry-after", "cache-control", "location"];
// A whole bot's export (POST /import) is the largest body: 5 MB.
const MAX_BODY = 5_000_000;

/** On every answer: no frames, no sniffing, no full referrers, no powerful features. */
const SECURITY_HEADERS: Record<string, string> = {
  // Pages get SvelteKit's fuller policy (vite.config.ts, with script-src and nonces), which this
  // one does not overwrite; it covers the rest (the proxy's answers).
  "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'",
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

const problem = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/** A write that a page on another site started: the browser says so in Origin or Sec-Fetch-Site. */
function crossSite(event: RequestEvent): boolean {
  if (SAFE.has(event.request.method)) return false;
  const site = event.request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const origin = event.request.headers.get("origin");
  return !!origin && origin !== event.url.origin;
}

/** The visitor's address as adapter-node resolved it (ADDRESS_HEADER / XFF_DEPTH behind a proxy). */
function visitor(event: RequestEvent): string | null {
  try {
    return event.getClientAddress();
  } catch {
    return null;
  }
}

/** Forwards to `<mount><rest>` on Kitsuden: `mount` is /api/dc/, /api/dc-ee/, /api/auth/ or /api/system/. */
async function forward(event: RequestEvent, mount: string, rest: string): Promise<Response> {
  const { request } = event;
  const target = KITSUDEN_API_URL;
  if (crossSite(event)) return problem(403, "Cross-site request refused");
  if (!target) return problem(404, "KTG Bot has no Kitsuden to talk to (KITSUDEN_API_URL is empty): it runs as a demo.");
  if (!METHODS.has(request.method)) return problem(405, "Method not allowed");
  // The path stays inside its mount: no dot segments, no encoded slashes or backslashes.
  if (/(^|\/)\.\.?(\/|$)|%2f|%5c|\\/i.test(rest)) return problem(400, "Bad path");

  const headers = new Headers();
  for (const name of FORWARD_REQUEST) {
    const v = request.headers.get(name);
    if (v) headers.set(name, v);
  }
  // Replaces, never appends: what the browser wrote in X-Forwarded-For is not passed on. Without
  // an address the core would take the call for an internal one and skip its rate limit, so the
  // call is refused here instead (a misset ADDRESS_HEADER / XFF_DEPTH shows up as a 503, not as a
  // quietly unlimited sign-in).
  const ip = visitor(event);
  if (!ip) return problem(503, "The visitor's address could not be resolved (check ADDRESS_HEADER and XFF_DEPTH)");
  headers.set("x-forwarded-for", ip);

  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "DELETE") {
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY) return problem(413, "The request is too large");
  }

  let res: Response;
  try {
    res = await fetch(new URL(`${mount}${rest}${event.url.search}`, target), { method: request.method, headers, body, redirect: "manual" });
  } catch {
    return problem(502, "Kitsuden did not answer. Is the API up?");
  }
  const out = new Headers();
  for (const name of FORWARD_RESPONSE) {
    if (name === "set-cookie") for (const c of res.headers.getSetCookie()) out.append("set-cookie", c);
    else {
      const v = res.headers.get(name);
      if (v) out.set(name, v);
    }
  }
  // Who is signed in, their sessions and devices, the first run: never kept by a cache.
  if (mount === "/api/auth/" || mount === "/api/system/") out.set("cache-control", "no-store");
  return new Response(res.body, { status: res.status, headers: out });
}

/**
 * Pages the kons serve for people in a browser (the member page, the hosted owner page, kon-dc-ee's
 * ban appeal and form pages, its linked-roles consent): KTG Bot never uses them, and served from
 * here they would run on the same origin as the staff session without the page's own CSP (only
 * FORWARD_RESPONSE's headers pass). KTG links to them on Kitsuden's own address. Sign-in and the
 * JSON routes stay: /api/dc-ee/onboard/login|callback|me|logout and the rest of the API.
 */
const PAGES = /^(member(\/|$)|onboard\/?$|onboard\/(page|forms)\.js$|appeals(\/|$)|forms(\/|$)|linked(\/|$))/;

async function route(event: RequestEvent, resolve: Resolve): Promise<Response> {
  const { pathname } = event.url;
  if (pathname.startsWith(DC) || pathname.startsWith(DC_EE)) {
    const mount = pathname.startsWith(DC) ? DC : DC_EE;
    const rest = pathname.slice(mount.length);
    // Tested decoded (and lowercased): the core decodes the path, so `%6Dember` is `member`.
    let plain = rest;
    try {
      plain = decodeURIComponent(rest);
    } catch {
      return problem(400, "Bad path");
    }
    if (PAGES.test(plain.toLowerCase().replace(/^\/+/, ""))) return problem(404, "Not found");
    return forward(event, mount === DC ? "/api/dc/" : "/api/dc-ee/", rest);
  }
  for (const [prefix, mount, routes] of [
    [AUTH, "/api/auth/", AUTH_ROUTES],
    [SYSTEM, "/api/system/", SYSTEM_ROUTES],
  ] as const) {
    if (!pathname.startsWith(prefix)) continue;
    // Exact routes only: the rest of the core's account and system routes stay out.
    const rest = pathname.slice(prefix.length);
    const method = routes.get(rest);
    if (!method) return problem(404, "Not found");
    if (event.request.method !== method) return problem(405, "Method not allowed");
    return forward(event, mount, rest);
  }

  // The language: `?lang=` (a choice, kept in a cookie from then on), the cookie, the browser's own.
  const asked = event.url.searchParams.get("lang");
  event.locals.locale = pickLocale({
    query: asked,
    cookie: event.cookies.get(LOCALE_COOKIE),
    acceptLanguage: event.request.headers.get("accept-language"),
  });
  if (localeOf(asked) && event.cookies.get(LOCALE_COOKIE) !== event.locals.locale) {
    // Readable by the page (it holds no secret), a year, this site only.
    event.cookies.set(LOCALE_COOKIE, event.locals.locale, {
      path: __KTG_BASE__ || "/",
      maxAge: 31_536_000,
      sameSite: "lax",
      httpOnly: false,
      secure: event.url.protocol === "https:",
    });
  }
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace("%lang%", event.locals.locale),
  });
}

export const handle: Handle = async ({ event, resolve }) => {
  const res = await route(event, resolve);
  // Over HTTPS (ORIGIN https://…, or a proxy that says so), the browser keeps to HTTPS for two years.
  if (event.url.protocol === "https:" && !res.headers.has("strict-transport-security")) {
    try {
      res.headers.set("strict-transport-security", "max-age=63072000; includeSubDomains");
    } catch {
      // An immutable answer keeps its own headers.
    }
  }
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    try {
      if (!res.headers.has(name)) res.headers.set(name, value);
    } catch {
      // An immutable answer (a static file) keeps its own headers.
    }
  }
  return res;
};
