/**
 * KTG Bot's state above the pages: who is signed in, the servers, the one open, its modules and
 * plan. The sections read it and call its methods; each section keeps its own page data.
 *
 * The account: `start()` asks who is signed in with the servers, so no page draws without a session.
 * A call refused with 401 while working (the session ran out, or was closed from another device)
 * brings the sign-in back over the page, which stays as it was: `expired()`. Signing back in as
 * the same person picks up where they were; as someone else, the page reloads. Signing out closes the session on the server,
 * forgets what this browser kept about the account, and reloads, so nothing of it stays in memory.
 */

import { getContext, setContext } from "svelte";

import { ApiError, messageOf, type DcApi } from "#lib/dc/api.ts";
import type { Account, AuthApi } from "#lib/dc/auth.ts";
import type { DiscordRef, Guild, GuildModule, Plan, Status } from "#lib/dc/types.ts";

import { COPY, type AppCopy, type Locale } from "./copy.ts";

type Load = { kind: "loading" } | { kind: "ready" } | { kind: "signin" } | { kind: "error"; message: string };

/**
 * kon-dc-ee's paid features, and the server plan that first includes each (dc-ee.common.ts
 * PLAN_FEATURES): Plus ($5) is a server's own bot, Security Plus and the audit log; Pro ($12) adds AI.
 * `hosted` and `marketplace` belong to the operator's platform license, not to a server's plan.
 */
export const EE_FEATURES = [
  ["branded-bots", "plus"],
  ["security-plus", "plus"],
  ["audit-log", "plus"],
  ["ai-builder", "pro"],
  ["ai-modules", "pro"],
  ["ai-credits", "pro"],
  ["ai-byok", "pro"],
  ["hosted", "platform"],
  ["marketplace", "platform"],
] as const;
export type EeFeature = (typeof EE_FEATURES)[number][0];
export type EeTier = (typeof EE_FEATURES)[number][1];

/** GET /api/dc-ee/license: what this installation's kon-dc-ee license includes. */
export interface EeLicense {
  valid: boolean;
  tier: string;
  features: string[];
  expiresAt: string | null;
  isDevelopment?: boolean;
}

export class Ktg {
  readonly api: DcApi;
  readonly auth: AuthApi;
  readonly locale: Locale;
  readonly t: AppCopy;
  readonly base: string;

  load = $state<Load>({ kind: "loading" });
  /** Who is signed in; null before `start()` and after the session ends. */
  account = $state<Account | null>(null);
  /** The sign-in came back because the session ended while working (not on the first visit). */
  sessionEnded = $state(false);
  /** Whose session ended: signing back in as someone else reloads, so no page keeps their data. */
  private endedFor: string | null = null;
  status = $state<Status | null>(null);
  guilds = $state<Guild[]>([]);
  guildId = $state<string | null>(null);
  modules = $state<GuildModule[]>([]);
  modulesLoading = $state(false);
  plan = $state<Plan | null>(null);
  channels = $state<DiscordRef[] | null>(null);
  roles = $state<DiscordRef[] | null>(null);
  /**
   * kon-dc-ee's license: undefined while asking, null when kon-dc-ee is not installed here (the MIT
   * kon-dc alone: its paid features are simply not there).
   */
  license = $state<EeLicense | null | undefined>(undefined);
  /** Modules switched on or off since the server's slash commands were last pushed. */
  unsynced = $state(false);
  syncing = $state(false);
  /**
   * Work in progress that the top bar shows while it runs (the agent thinking, a long save):
   * `const done = app.working("agent", t.working)`, then `done()`. Publishing commands is shown
   * from `syncing` on its own.
   */
  work = $state<{ id: string; label: string }[]>([]);

  guild = $derived(this.guilds.find((g) => g.id === this.guildId) ?? null);
  /** Built-in modules only: blueprints are listed under "Comandos propios". */
  builtIn = $derived(this.modules.filter((m) => !m.id.startsWith("blueprint-")));
  onCount = $derived(this.builtIn.filter((m) => m.enabled).length);

  constructor(api: DcApi, auth: AuthApi, locale: Locale, base: string) {
    this.api = api;
    this.auth = auth;
    this.locale = locale;
    this.t = COPY[locale];
    this.base = base;
  }

  /** A link inside the app, under the open server. */
  href(path = "", guildId = this.guildId) {
    // With no server open, the way in: the list of servers (`/` is the public home).
    if (!guildId) return `${this.base}/servers`;
    return `${this.base}/${guildId}${path ? `/${path}` : ""}`;
  }

  async start() {
    this.load = { kind: "loading" };
    try {
      const account = await this.auth.account();
      if (!account) {
        this.account = null;
        this.load = { kind: "signin" };
        return;
      }
      if (this.sessionEnded && account.id !== this.endedFor) {
        location.reload();
        return;
      }
      const [status, guilds] = await Promise.all([this.api.status(), this.api.guilds()]);
      this.account = account;
      this.sessionEnded = false;
      this.status = status;
      this.guilds = guilds.filter((g) => !g.leftAt);
      this.load = { kind: "ready" };
      void this.loadLicense();
    } catch (e) {
      this.load = e instanceof ApiError && (e.status === 401 || e.status === 403) ? { kind: "signin" } : { kind: "error", message: messageOf(e) };
    }
  }

  /** A call was refused with 401 while working: the sign-in comes back over the page, which stays. */
  expired() {
    if (this.load.kind !== "ready") return;
    this.endedFor = this.account?.id ?? null;
    this.account = null;
    this.sessionEnded = true;
    this.load = { kind: "signin" };
  }

  /** Closes the session here and on the server, forgets this browser's copy of the account, reloads. */
  async signOut() {
    await this.auth.signOut();
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith("ktg-agent-")) localStorage.removeItem(key);
    } catch {
      /* storage blocked: nothing kept */
    }
    location.replace(`${this.base}/login`);
  }

  /** The demo shows a hosted install on the Pro tier, so locked features are visible. */
  async loadLicense() {
    if (this.api.mode === "demo") {
      this.license = { valid: true, tier: "pro", features: EE_FEATURES.filter(([, tier]) => tier === "plus" || tier === "pro").map(([f]) => f), expiresAt: null };
      return;
    }
    try {
      const res = await fetch(`${this.base}/api/dc-ee/license`, { credentials: "same-origin" });
      this.license = res.ok ? ((await res.json()) as EeLicense) : null;
    } catch {
      this.license = null;
    }
  }

  /** Whether kon-dc-ee's license includes a paid feature. */
  has(feature: EeFeature) {
    return !!this.license?.valid && this.license.features.includes(feature);
  }

  /** Opens a server: its modules, plan, channels and roles. */
  async openGuild(id: string) {
    if (this.guildId === id && this.modules.length) return;
    this.guildId = id;
    this.modules = [];
    this.plan = null;
    this.modulesLoading = true;
    try {
      const [modules, plan, channels, roles] = await Promise.all([
        this.api.guildModules(id),
        this.api.plan(id).catch(() => null),
        this.api.channels(id).catch(() => null),
        this.api.roles(id).catch(() => null),
      ]);
      if (this.guildId !== id) return;
      this.modules = modules;
      this.plan = plan;
      this.channels = channels;
      this.roles = roles;
    } finally {
      this.modulesLoading = false;
    }
  }

  async reloadModules() {
    if (!this.guildId) return;
    this.modules = await this.api.guildModules(this.guildId);
  }

  module(id: string) {
    return this.modules.find((m) => m.id === id) ?? null;
  }

  /** Switches a module on or off with the settings it has. Throws the server's reason. */
  async toggle(id: string, enabled: boolean) {
    const m = this.module(id);
    if (!m || !this.guildId) return;
    const before = m.enabled;
    m.enabled = enabled;
    try {
      await this.api.setModule(this.guildId, id, enabled, m.config);
      this.unsynced = true;
    } catch (e) {
      m.enabled = before;
      throw e;
    }
  }

  /** Saves a module's settings (and turns it on when asked). */
  async saveModule(id: string, config: Record<string, unknown>, enabled?: boolean) {
    const m = this.module(id);
    if (!m || !this.guildId) return;
    const on = enabled ?? m.enabled;
    await this.api.setModule(this.guildId, id, on, config);
    m.config = config;
    if (m.enabled !== on) this.unsynced = true;
    m.enabled = on;
  }

  /** Marks work in progress until the returned function is called. */
  working(id: string, label: string) {
    this.work = [...this.work.filter((w) => w.id !== id), { id, label }];
    return () => {
      this.work = this.work.filter((w) => w.id !== id);
    };
  }

  /** Pushes the server's slash commands to Discord. */
  async sync() {
    if (!this.guildId) return 0;
    this.syncing = true;
    try {
      const synced = await this.api.syncCommands(this.guildId);
      this.unsynced = false;
      return synced.length;
    } finally {
      this.syncing = false;
    }
  }

  isPremiumOnly(id: string) {
    return !!this.plan && !this.plan.active && this.plan.premiumModules.includes(id);
  }
}

const KEY = Symbol("ktg");
export const provideKtg = (app: Ktg) => setContext(KEY, app);
export const useKtg = () => getContext<Ktg>(KEY);
