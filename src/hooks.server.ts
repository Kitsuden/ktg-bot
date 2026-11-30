/**
 * KTG Bot's server does two things: it serves the page, and it forwards a short list of Kitsuden's
 * routes: `<base>/api/dc/*` (kon-dc), `<base>/api/dc-ee/*` (kon-dc-ee, when installed) and five of
 * the core's sign-in routes (`/api/auth/sign-in/email`, `/sign-in/username`,
 * `/two-factor/verify-totp`, `/get-session`, `/sign-out`), so the sign-in screen sets Kitsuden's session cookie on KTG Bot's own origin.
 * Nothing else goes through: not another kon's routes, not the rest of the core.
 *
 * It forwards the person's own cookie and holds no credential of its own, so Kitsuden decides
 * every call exactly as it does for the admin (session, role, RLS). Put KTG Bot's origin in
 * Kitsuden's ALLOWED_ORIGINS. With KITSUDEN_API_URL unset there is nothing to forward to: the page
 * runs as a demo, in memory.
 */

import { KITSUDEN_API_URL } from "$app/env/private";
import type { Handle } from "@sveltejs/kit/hooks";

const DC = `${__KTG_BASE__}/api/dc/`;
const DC_EE = `${__KTG_BASE__}/api/dc-ee/`;
const AUTH = `${__KTG_BASE__}/api/auth/`;
/** The only core routes forwarded, with the one method each takes. */
const AUTH_ROUTES = new Map([
  ["sign-in/email", "POST"],
  // better-auth's username plugin, when the core has it (a 404 otherwise).
  ["sign-in/username", "POST"],
  ["two-factor/verify-totp", "POST"],
  ["get-session", "GET"],
  ["sign-out", "POST"],
]);
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const FORWARD_REQUEST = ["cookie", "content-type", "accept", "accept-language", "origin", "user-agent", "if-match"];
// `location`: kon-dc-ee's sign-in with Discord answers with a redirect.
const FORWARD_RESPONSE = ["content-type", "set-cookie", "etag", "retry-after", "cache-control", "location"];
// A whole bot's export (POST /import) is the largest body: 5 MB.
const MAX_BODY = 5_000_000;

const problem = (status: number, message: string) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers: { "content-type": "application/json" } });

/** Forwards to `<mount><rest>` on Kitsuden: `mount` is /api/dc/, /api/dc-ee/ or /api/auth/. */
async function forward(request: Request, mount: string, rest: string, search: string): Promise<Response> {
  const target = KITSUDEN_API_URL;
  if (!target) return problem(404, "KTG Bot has no Kitsuden to talk to (KITSUDEN_API_URL is empty): it runs as a demo.");
  if (!METHODS.has(request.method)) return problem(405, "Method not allowed");
  // The path stays inside its mount: no dot segments, no encoded slashes or backslashes.
  if (/(^|\/)\.\.?(\/|$)|%2f|%5c|\\/i.test(rest)) return problem(400, "Bad path");

  const headers = new Headers();
  for (const name of FORWARD_REQUEST) {
    const v = request.headers.get(name);
    if (v) headers.set(name, v);
  }
  let body: ArrayBuffer | undefined;
  if (request.method !== "GET" && request.method !== "DELETE") {
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY) return problem(413, "The request is too large");
  }

  let res: Response;
  try {
    res = await fetch(new URL(`${mount}${rest}${search}`, target), { method: request.method, headers, body, redirect: "manual" });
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
  return new Response(res.body, { status: res.status, headers: out });
}

export const handle: Handle = async ({ event, resolve }) => {
  const { pathname, search } = event.url;
  if (pathname.startsWith(DC)) return forward(event.request, "/api/dc/", pathname.slice(DC.length), search);
  if (pathname.startsWith(DC_EE)) return forward(event.request, "/api/dc-ee/", pathname.slice(DC_EE.length), search);
  if (pathname.startsWith(AUTH)) {
    const rest = pathname.slice(AUTH.length);
    const method = AUTH_ROUTES.get(rest);
    if (!method) return problem(404, "Not found");
    if (event.request.method !== method) return problem(405, "Method not allowed");
    return forward(event.request, "/api/auth/", rest, search);
  }

  const asked = event.url.searchParams.get("lang") ?? event.request.headers.get("accept-language") ?? "";
  event.locals.locale = asked.toLowerCase().startsWith("es") ? "es" : "en";
  return resolve(event, {
    transformPageChunk: ({ html }) => html.replace("%lang%", event.locals.locale),
  });
};
