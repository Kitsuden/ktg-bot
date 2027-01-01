import { error } from "@sveltejs/kit";

import { SITE_COPY } from "#lib/site/copy.ts";
import { isLegalDoc, LEGAL_UPDATED, legalDoc } from "#lib/site/legal.ts";

import type { PageServerLoad } from "./$types";

/**
 * The terms and the privacy policy. Always served, also where the deployment links its own
 * (KTG_TERMS_URL, KTG_PRIVACY_URL): then nothing points here, and the page still says no more than
 * what the software does.
 */
export const load: PageServerLoad = async ({ params, locals, parent }) => {
  if (!isLegalDoc(params.doc)) error(404, "Not found");
  const { operator } = await parent();
  const t = SITE_COPY[locals.locale].legal;
  return {
    doc: legalDoc(params.doc, locals.locale, { operator: operator.name ?? t.operatorFallback, email: operator.email ?? t.contactFallback }),
    updated: LEGAL_UPDATED,
    // Terms that do not say who answers for the service are not finished: the page says so.
    incomplete: !operator.name || !operator.email,
  };
};
