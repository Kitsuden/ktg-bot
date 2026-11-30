// SvelteKit 3: the configuration goes in the plugin (there is no svelte.config.js).
//
// adapter-node gives one `node build` process: the page, and the proxy to kon-dc's routes
// (src/hooks.server.ts). Everything is a devDependency, so the build is self-contained and the
// image copies only `build/` (Dockerfile).
//
// KTG_BASE is the path the studio is served under (`/studio` next to Kitsuden behind one
// proxy); it is fixed at build time, as SvelteKit's base path is.
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

const base = (process.env.KTG_BASE ?? "").replace(/\/+$/, "") as "" | `/${string}`;

export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ out: "build", precompress: true }),
      paths: { base },
    }),
  ],
  // The proxy (hooks.server.ts) and the page's API client both need the base path.
  define: { __KTG_BASE__: JSON.stringify(base) },
});
