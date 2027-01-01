import { KITSUDEN_API_URL, KTG_CONTACT_EMAIL, KTG_OPERATOR_NAME, KTG_PRIVACY_URL, KTG_SITE, KTG_TERMS_URL } from "$app/env/private";

import type { LayoutServerLoad } from "./$types";

/** Live when there is a Kitsuden to forward to; the page never sees its address. */
export const load: LayoutServerLoad = ({ locals }) => ({
  mode: KITSUDEN_API_URL ? ("live" as const) : ("demo" as const),
  locale: locals.locale,
  /** Whether this deployment serves the public home and the plans (KTG_SITE). */
  site: KTG_SITE === true,
  /**
   * The deployment's legal pages, linked at the foot of the sign-in and of every public page: its
   * own (KTG_TERMS_URL, KTG_PRIVACY_URL) or, without them, KTG Bot's /legal pages.
   */
  legal: {
    terms: KTG_TERMS_URL ?? `${__KTG_BASE__}/legal/terms`,
    privacy: KTG_PRIVACY_URL ?? `${__KTG_BASE__}/legal/privacy`,
  },
  /** Who runs the deployment, as the legal pages name them; null when not set. */
  operator: { name: KTG_OPERATOR_NAME ?? null, email: KTG_CONTACT_EMAIL ?? null },
});
