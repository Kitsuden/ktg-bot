import { KITSUDEN_API_URL } from "$app/env/private";

import type { LayoutServerLoad } from "./$types";

/** Live when there is a Kitsuden to forward to; the page never sees its address. */
export const load: LayoutServerLoad = ({ locals }) => ({
  mode: KITSUDEN_API_URL ? ("live" as const) : ("demo" as const),
  locale: locals.locale,
});
