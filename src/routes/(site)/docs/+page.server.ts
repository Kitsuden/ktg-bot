import { redirect } from "@sveltejs/kit";

import { DOC_SLUGS } from "#lib/site/docs.ts";

import type { PageServerLoad } from "./$types";

/** The docs have no cover: they open on their first page. */
export const load: PageServerLoad = () => redirect(307, `${__KTG_BASE__}/docs/${DOC_SLUGS[0]}`);
