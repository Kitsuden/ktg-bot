// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  /** The path KTG Bot is served under (KTG_BASE at build time), "" at the root. */
  const __KTG_BASE__: string;

  namespace App {
    interface Locals {
      locale: "en" | "es";
    }
  }
}

export {};
