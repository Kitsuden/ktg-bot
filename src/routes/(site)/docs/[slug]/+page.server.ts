import { error } from "@sveltejs/kit";

import { catalogGroups } from "#lib/site/catalog.server.ts";
import { DOC_SLUGS, DOCS, isDocSlug } from "#lib/site/docs.ts";

import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = ({ params, locals }) => {
  if (!isDocSlug(params.slug)) error(404, "Not found");
  const pages = DOCS[locals.locale];
  const at = DOC_SLUGS.indexOf(params.slug);
  const link = (i: number) => (DOC_SLUGS[i] ? { slug: DOC_SLUGS[i], title: pages[DOC_SLUGS[i]].title } : null);
  return {
    slug: params.slug,
    doc: pages[params.slug],
    index: DOC_SLUGS.map((slug) => ({ slug, title: pages[slug].title })),
    previous: link(at - 1),
    next: link(at + 1),
    // The modules page lists the real catalog, so it cannot fall behind what the bot has.
    groups: params.slug === "modules" ? catalogGroups(locals.locale) : null,
  };
};
