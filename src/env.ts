/**
 * The studio's settings, read when the process starts (SvelteKit 3: `$app/env/private`).
 * Both are optional: with neither, the studio runs as an in-memory demo.
 */
import { defineEnvVars } from "@sveltejs/kit/env";

import { email, flag, line, origin, page } from "./lib/env-checks.ts";

export const variables = defineEnvVars({
  KITSUDEN_API_URL: {
    schema: origin("KITSUDEN_API_URL"),
    description: "Kitsuden's API as the studio's server reaches it (e.g. http://kitsuden_api:3000). Empty: demo mode.",
  },
  KTG_TERMS_URL: {
    schema: page("KTG_TERMS_URL"),
    description: "The deployment's terms of service page, linked at the foot of the sign-in. Empty: KTG Bot's own /legal/terms.",
  },
  KTG_PRIVACY_URL: {
    schema: page("KTG_PRIVACY_URL"),
    description: "The deployment's privacy policy page, linked at the foot of the sign-in. Empty: KTG Bot's own /legal/privacy.",
  },
  KTG_SITE: {
    schema: flag,
    description: "`on` serves the public home at / and the plans at /pricing (a hosted service). Off: / goes straight to the sign-in.",
  },
  KTG_OPERATOR_NAME: {
    schema: line(120),
    description: "Who runs this deployment (a person or a company), named in the terms and the privacy policy.",
  },
  KTG_CONTACT_EMAIL: {
    schema: email("KTG_CONTACT_EMAIL"),
    description: "Where people write about their data or the service; shown in the terms and the privacy policy.",
  },
});
