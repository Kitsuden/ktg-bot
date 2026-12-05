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
      // Scripts only from this origin, plus the nonces SvelteKit gives its own inline scripts (and
      // app.html's theme script, via %sveltekit.nonce%). 'wasm-unsafe-eval' lets the 3D robot's
      // mesh decoder (meshopt, WebAssembly) run; it does not allow eval(). The rest of the policy
      // (frame-ancestors, base-uri…) goes in the same header.
      csp: {
        mode: "auto",
        directives: {
          "script-src": ["self", "wasm-unsafe-eval"],
          "object-src": ["none"],
          "base-uri": ["self"],
          "form-action": ["self"],
          "frame-ancestors": ["none"],
        },
      },
    }),
  ],
  // The proxy (hooks.server.ts) and the page's API client both need the base path.
  define: { __KTG_BASE__: JSON.stringify(base) },
});
