import { KITSUDEN_API_URL, KTG_PRIVACY_URL, KTG_TERMS_URL } from "$app/env/private";

import type { LayoutServerLoad } from "./$types";

/** Live when there is a Kitsuden to forward to; the page never sees its address. */
export const load: LayoutServerLoad = ({ locals }) => ({
  mode: KITSUDEN_API_URL ? ("live" as const) : ("demo" as const),
  locale: locals.locale,
  /** The deployment's legal pages, linked at the foot of the sign-in when set. */
  legal: { terms: KTG_TERMS_URL ?? null, privacy: KTG_PRIVACY_URL ?? null },
});
