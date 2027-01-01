import { KTG_SITE } from "$app/env/private";
import { error } from "@sveltejs/kit";

import type { PageServerLoad } from "./$types";

/** The plans are the hosted service's: a deployment that serves no public site has no such page. */
export const load: PageServerLoad = () => {
  if (KTG_SITE !== true) error(404, "Not found");
  return {};
};
