import { KTG_SITE } from "$app/env/private";
import { redirect } from "@sveltejs/kit";

import { catalogGroups, FREE_MODULES } from "#lib/site/catalog.server.ts";

import type { PageServerLoad } from "./$types";

/** Kitsuden's session cookie, or the one of a sign-in with Discord: someone who is already in. */
const SESSION = /(^|;\s*)((__Secure-)?better-auth\.session_token|dc_ee_session)=/;

/**
 * `/` is the public home only where the deployment serves one (KTG_SITE) and for someone who is not
 * signed in. Otherwise it is the way in, as it always was: the list of servers, behind the sign-in.
 */
export const load: PageServerLoad = ({ request, locals }) => {
  if (KTG_SITE !== true || SESSION.test(request.headers.get("cookie") ?? "")) redirect(307, `${__KTG_BASE__}/servers`);
  return {
    modules: FREE_MODULES,
    // Three names a group, enough to say what it is about; the docs list them all.
    groups: catalogGroups(locals.locale).map((g) => ({ id: g.id, icon: g.icon, names: g.modules.slice(0, 3).map((m) => m.name), more: Math.max(0, g.modules.length - 3) })),
  };
};
