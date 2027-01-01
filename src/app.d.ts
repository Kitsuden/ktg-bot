// See https://svelte.dev/docs/kit/types#app.d.ts
declare global {
  /** The path KTG Bot is served under (KTG_BASE at build time), "" at the root. */
  const __KTG_BASE__: string;

  namespace App {
    interface Locals {
      locale: import("#lib/i18n.ts").Locale;
    }
    /** In-memory history state: set by our own code, never by a link. */
    interface PageState {
      /** The home's ask bar hands its question to the agent's page this way. */
      ask?: string;
    }
  }
}

export {};
