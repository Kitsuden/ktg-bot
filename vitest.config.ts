// The panel's own tests (`pnpm test`): the parts that are plain TypeScript, with no browser and no
// SvelteKit. Components are covered by `pnpm check`, the build and the smoke test in CI.
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __KTG_BASE__: JSON.stringify("") },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
