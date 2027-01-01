import { KTG_PRIVACY_URL, KTG_SITE, KTG_TERMS_URL } from "$app/env/private";

import { LOCALES } from "#lib/i18n.ts";
import { DOC_SLUGS } from "#lib/site/docs.ts";
import { LEGAL_UPDATED } from "#lib/site/legal.ts";

import type { RequestHandler } from "./$types";

const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Every public page this deployment serves, each with its three languages. */
export const GET: RequestHandler = ({ url }) => {
  const root = `${url.origin}${__KTG_BASE__}`;
  const pages: { path: string; lastmod?: string }[] = [
    ...(KTG_SITE === true ? [{ path: "/" }, { path: "/pricing" }] : []),
    ...DOC_SLUGS.map((slug) => ({ path: `/docs/${slug}` })),
    // A deployment that links its own legal pages does not offer these.
    ...(KTG_TERMS_URL ? [] : [{ path: "/legal/terms", lastmod: LEGAL_UPDATED }]),
    ...(KTG_PRIVACY_URL ? [] : [{ path: "/legal/privacy", lastmod: LEGAL_UPDATED }]),
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...pages.map(({ path, lastmod }) => {
      const loc = escape(`${root}${path}`);
      const alternates = LOCALES.map((code) => `<xhtml:link rel="alternate" hreflang="${code}" href="${loc}?lang=${code}"/>`).join("");
      return `<url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}${alternates}<xhtml:link rel="alternate" hreflang="x-default" href="${loc}"/></url>`;
    }),
    "</urlset>",
    "",
  ].join("\n");
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
};
