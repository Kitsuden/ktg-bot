import type { RequestHandler } from "./$types";

/**
 * The public pages may be indexed; the app behind the sign-in and the API may not (the app's pages
 * also say `noindex` themselves).
 */
export const GET: RequestHandler = ({ url }) => {
  const base = __KTG_BASE__;
  const body = ["User-agent: *", `Disallow: ${base}/api/`, `Disallow: ${base}/servers`, `Disallow: ${base}/login`, `Allow: ${base}/`, "", `Sitemap: ${url.origin}${base}/sitemap.xml`, ""].join("\n");
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
};
