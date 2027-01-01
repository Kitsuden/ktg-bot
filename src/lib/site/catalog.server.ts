/**
 * The free modules, by group, in the page's language: what the home and the docs list. Read on the
 * server from the same catalog the demo uses (kon-dc's own list of modules), so the whole catalog
 * with its settings never travels to the browser for a public page.
 */

import catalog from "#lib/dc/demo-modules.json";
import type { ModuleInfo } from "#lib/dc/types.ts";
import type { Locale } from "#lib/i18n.ts";
import { GROUPS, moduleText, type GroupId } from "#lib/ktg/modules.ts";

export interface CatalogGroup {
  id: GroupId;
  icon: (typeof GROUPS)[number]["icon"];
  modules: { id: string; name: string; description: string }[];
}

const MODULES = catalog as unknown as Pick<ModuleInfo, "id" | "name" | "description">[];
const BY_ID = new Map(MODULES.map((m) => [m.id, m]));

/** How many modules a server gets at no cost. */
export const FREE_MODULES = MODULES.length;

export function catalogGroups(locale: Locale): CatalogGroup[] {
  return GROUPS.map((group) => ({
    id: group.id,
    icon: group.icon,
    // A group also names paid modules, which the catalog of free ones does not have.
    modules: group.modules.flatMap((id) => {
      const m = BY_ID.get(id);
      return m ? [{ id, ...moduleText(m, locale) }] : [];
    }),
  })).filter((group) => group.modules.length > 0);
}
