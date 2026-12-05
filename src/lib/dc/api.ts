/**
 * KTG Bot's only door to Kitsuden: kon-dc's REST routes, with the browser's own session.
 *
 * No token ever reaches the page. The browser calls `<base>/api/dc/*` on KTG Bot's origin; its
 * server forwards those calls (and only those) to Kitsuden with the person's cookie
 * (hooks.server.ts). So every rule of Kitsuden applies as it does in the admin: who may edit
 * blueprints, who may switch modules on, which servers they see.
 */

import type {
  Activity,
  AssistantAnswer,
  AssistantTurn,
  Blueprint,
  BlueprintSummary,
  Definition,
  DiscordRef,
  EeBackup,
  EeEntry,
  EeGuard,
  EeImagine,
  EeLinked,
  EeLinkedSetup,
  EePages,
  EeQuarantined,
  Economy,
  EmojiIn,
  Generated,
  Guild,
  GuildEmoji,
  GuildModule,
  ImportResult,
  Item,
  ItemIn,
  LivePanel,
  Plan,
  Schedule,
  SlashCommand,
  Status,
  StepEntry,
  SyncedCommand,
  Template,
  Validation,
  Watchtower,
} from "./types";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** Everything KTG Bot does. The demo implements the same interface in memory. */
export interface DcApi {
  readonly mode: "live" | "demo";
  status(): Promise<Status>;
  guilds(): Promise<Guild[]>;
  blueprints(): Promise<BlueprintSummary[]>;
  blueprint(id: string): Promise<Blueprint>;
  createBlueprint(input: { name: string; description?: string | null; definition: Definition }): Promise<Blueprint>;
  saveBlueprint(id: string, patch: Partial<Pick<Blueprint, "name" | "description" | "status" | "definition">>): Promise<Blueprint>;
  steps(): Promise<StepEntry[]>;
  templates(): Promise<Template[]>;
  installTemplate(id: string, name?: string): Promise<Blueprint>;
  validate(definition: Definition): Promise<Validation>;
  /** Drafts a bot from a description, or with `base` edits that definition as asked. */
  generate(prompt: string, base?: Definition): Promise<Generated>;
  /** A published blueprint is a module named `blueprint-<id>`, switched on per server. */
  enableOnServer(guildId: string, blueprintId: string): Promise<void>;
  syncCommands(guildId: string): Promise<SyncedCommand[]>;
  deleteBlueprint(id: string): Promise<void>;

  // ── A server ──
  registerGuild(guildId: string, name: string): Promise<Guild>;
  guildModules(guildId: string): Promise<GuildModule[]>;
  /** Settings are checked by the module's own schema: a 422 carries what to fix. */
  setModule(guildId: string, moduleId: string, enabled: boolean, config?: Record<string, unknown>): Promise<void>;
  commands(guildId: string): Promise<SlashCommand[]>;
  panels(guildId: string): Promise<LivePanel[]>;
  postPanel(guildId: string, moduleId: string, panelId: string, channelId: string): Promise<string | null>;
  refreshPanels(guildId: string, moduleId?: string): Promise<number>;
  /** Takes a panel down: deletes its message in Discord. */
  removePanel(guildId: string, messageId: string): Promise<void>;
  plan(guildId: string): Promise<Plan>;
  /** Channels and roles for pickers; null when this Kitsuden cannot list them (then ids are typed). */
  channels(guildId: string): Promise<DiscordRef[] | null>;
  roles(guildId: string): Promise<DiscordRef[] | null>;
  /** The server's custom emojis; null when this Kitsuden cannot list them (an older kon-dc, no bot token). */
  emojis(guildId: string): Promise<GuildEmoji[] | null>;
  addEmoji(guildId: string, input: EmojiIn): Promise<GuildEmoji>;
  deleteEmoji(guildId: string, emojiId: string): Promise<void>;
  /** Asks the server assistant for a proposal; it saves nothing. */
  /** `signal`: the person pressed Stop; the request is cancelled and nothing is applied. */
  assistant(guildId: string, prompt: string, history: AssistantTurn[], signal?: AbortSignal): Promise<AssistantAnswer>;

  // ── Store, economy, activity ──
  items(guildId: string): Promise<Item[]>;
  saveItem(item: ItemIn): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  economy(guildId: string, currency?: string): Promise<Economy>;
  adjustBalance(guildId: string, userId: string, change: { currency: string; add?: number; set?: number; reason?: string }): Promise<number>;
  importLevels(guildId: string, rows: { userId: string; xp?: number; level?: number }[], source: string): Promise<{ members: number; skipped: number }>;
  activity(guildId: string, days?: number): Promise<Activity>;
  /** The bot's health in this server; null while the server has no Watchtower route (404). */
  watchtower(guildId: string): Promise<Watchtower | null>;
  /** "Revisar ahora": checks the bot's permissions again (the rest is recorded live), then reads it all. */
  watchtowerCheck(guildId: string): Promise<Watchtower | null>;
  /** The owner dismisses a problem (it comes back if it happens again). */
  resolveProblem(guildId: string, problemId: string): Promise<void>;
  schedules(guildId: string): Promise<Schedule[]>;
  cancelSchedule(guildId: string, id: string): Promise<void>;

  // ── kon-dc-ee, the paid edition (<base>/api/dc-ee): null while it is not installed here (404) ──
  /** Panic, the hottest members, whether a rescue code is set, the latest sweeps. */
  eeGuard(guildId: string): Promise<EeGuard | null>;
  /** Ban appeals and form answers, newest first; `pages` once this Kitsuden says where its public pages are. */
  eeEntries(guildId: string): Promise<{ entries: EeEntry[]; pages: EePages | null } | null>;
  eeImagine(guildId: string): Promise<EeImagine | null>;
  eeLinked(guildId: string): Promise<EeLinked | null>;
  /** Registers the server's numbers with Discord; a server's own bot needs its OAuth client secret once (409 without it). */
  eeLinkedSetup(guildId: string, clientSecret?: string): Promise<EeLinkedSetup>;
  eeBackups(guildId: string): Promise<EeBackup[] | null>;
  eeQuarantine(guildId: string): Promise<EeQuarantined[] | null>;

  // ── The whole bot ──
  exportBot(): Promise<unknown>;
  importBot(file: unknown): Promise<ImportResult>;
}

const seg = encodeURIComponent;

/** `onUnauthorized`: a call was refused with 401 (the session ended while the page was open). */
export function httpDcApi(base: string, fetcher: typeof fetch = fetch, onUnauthorized?: () => void): DcApi {
  /** kon-dc-ee's routes sit beside kon-dc's: `<base>/api/dc-ee`. */
  const eeBase = base.replace(/\/api\/dc$/, "/api/dc-ee");
  const call = <T>(method: string, path: string, body?: unknown, signal?: AbortSignal) => request<T>(base, method, path, body, signal);
  const ee = <T>(method: string, path: string, body?: unknown) => request<T>(eeBase, method, path, body);
  async function request<T>(root: string, method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const res = await fetcher(root + path, {
      method,
      signal,
      credentials: "include",
      headers: body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      // The server's reason is shown as it comes: it says what to change.
      const d = data as { error?: { message?: string } | string; message?: string } | null;
      const message = (typeof d?.error === "string" ? d.error : d?.error?.message) || d?.message || `HTTP ${res.status}`;
      if (res.status === 401) onUnauthorized?.();
      throw new ApiError(message, res.status);
    }
    return data as T;
  }
  const docs = <T>(path: string) => call<{ docs: T[] }>("GET", path).then((r) => r.docs);
  /** A route this Kitsuden may not have or cannot serve: 404 (an older kon-dc) and 409 (no bot token) are "not available". */
  const optional = <T>(p: Promise<T>) => p.catch((e: unknown) => (e instanceof ApiError && (e.status === 404 || e.status === 409) ? null : Promise.reject(e)));
  /** kon-dc-ee not installed: its routes are 404. Any other refusal (403: no license, no permission) is shown. */
  const installed = <T>(p: Promise<T>) => p.catch((e: unknown) => (e instanceof ApiError && e.status === 404 ? null : Promise.reject(e)));

  return {
    mode: "live",
    status: () => call<Status>("GET", "/status"),
    guilds: () => docs<Guild>("/guilds"),
    blueprints: () => docs<BlueprintSummary>("/blueprints"),
    blueprint: (id) => call<Blueprint>("GET", `/blueprints/${seg(id)}`),
    createBlueprint: (input) => call<Blueprint>("POST", "/blueprints", input),
    saveBlueprint: (id, patch) => call<Blueprint>("PATCH", `/blueprints/${seg(id)}`, patch),
    steps: () => call<StepEntry[] | { docs: StepEntry[] }>("GET", "/blueprints/steps").then((r) => (Array.isArray(r) ? r : r.docs)),
    templates: () => docs<Template>("/templates"),
    installTemplate: (id, name) => call<Blueprint>("POST", `/templates/${seg(id)}/install`, { name }),
    validate: (definition) => call<Validation>("POST", "/blueprints/validate", { definition }),
    generate: (prompt, base) => call<Generated>("POST", "/blueprints/generate", base ? { prompt, base } : { prompt }),
    enableOnServer: async (guildId, blueprintId) => {
      await call("PUT", `/guilds/${seg(guildId)}/modules/blueprint-${seg(blueprintId)}`, { enabled: true, config: {} });
    },
    syncCommands: (guildId) => call<{ synced: SyncedCommand[] }>("POST", `/guilds/${seg(guildId)}/commands/sync`).then((r) => r.synced),
    deleteBlueprint: async (id) => {
      await call("DELETE", `/blueprints/${seg(id)}`);
    },

    registerGuild: (guildId, name) => call<Guild>("PUT", `/guilds/${seg(guildId)}`, { name }),
    guildModules: (guildId) => docs<GuildModule>(`/guilds/${seg(guildId)}/modules`),
    setModule: async (guildId, moduleId, enabled, config) => {
      await call("PUT", `/guilds/${seg(guildId)}/modules/${seg(moduleId)}`, { enabled, config });
    },
    commands: (guildId) => docs<SlashCommand>(`/guilds/${seg(guildId)}/commands`),
    panels: (guildId) => docs<LivePanel>(`/guilds/${seg(guildId)}/panels`),
    postPanel: (guildId, moduleId, panelId, channelId) =>
      call<{ messageId: string | null }>("POST", `/guilds/${seg(guildId)}/panels`, { moduleId, panelId, channelId }).then((r) => r.messageId),
    removePanel: async (guildId, messageId) => {
      await call("DELETE", `/guilds/${seg(guildId)}/panels/${seg(messageId)}`);
    },
    refreshPanels: (guildId, moduleId) => call<{ panels: number }>("POST", `/guilds/${seg(guildId)}/panels/refresh`, moduleId ? { moduleId } : {}).then((r) => r.panels),
    plan: (guildId) => call<Plan>("GET", `/guilds/${seg(guildId)}/plan`),
    // Without them (an older kon-dc, or no bot token) the forms ask for ids.
    channels: (guildId) => optional(docs<DiscordRef>(`/guilds/${seg(guildId)}/channels`)),
    roles: (guildId) => optional(docs<DiscordRef>(`/guilds/${seg(guildId)}/roles`)),
    emojis: (guildId) => optional(docs<GuildEmoji>(`/guilds/${seg(guildId)}/emojis`)),
    addEmoji: (guildId, input) => call<GuildEmoji>("POST", `/guilds/${seg(guildId)}/emojis`, input),
    deleteEmoji: async (guildId, emojiId) => {
      await call("DELETE", `/guilds/${seg(guildId)}/emojis/${seg(emojiId)}`);
    },
    assistant: (guildId, prompt, history, signal) => call<AssistantAnswer>("POST", `/guilds/${seg(guildId)}/assistant`, { prompt, history }, signal),

    items: (guildId) => docs<Item>(`/items?guildId=${seg(guildId)}`),
    saveItem: (item) => call<Item>("PUT", "/items", item),
    deleteItem: async (id) => {
      await call("DELETE", `/items/${seg(id)}`);
    },
    economy: (guildId, currency) => call<Economy>("GET", `/guilds/${seg(guildId)}/economy${currency ? `?currency=${seg(currency)}` : ""}`),
    adjustBalance: (guildId, userId, change) =>
      call<{ balance: number }>("PUT", `/guilds/${seg(guildId)}/economy/${seg(userId)}`, change).then((r) => r.balance),
    importLevels: (guildId, rows, source) => call("POST", `/guilds/${seg(guildId)}/import/levels`, { rows, keep: "xp", overwrite: false, source }),
    activity: (guildId, days) => call<Activity>("GET", `/guilds/${seg(guildId)}/activity${days ? `?days=${days}` : ""}`),
    watchtower: (guildId) => optional(call<Watchtower>("GET", `/guilds/${seg(guildId)}/watchtower`)),
    // The check fails loudly (409: no bot token or application id; 400: Discord refused): the page says why.
    watchtowerCheck: async (guildId) => {
      await call("POST", `/guilds/${seg(guildId)}/permissions/check`);
      return optional(call<Watchtower>("GET", `/guilds/${seg(guildId)}/watchtower`));
    },
    resolveProblem: async (guildId, problemId) => {
      await call("POST", `/guilds/${seg(guildId)}/problems/${seg(problemId)}/resolve`);
    },
    // Soonest first: the agenda is read as "what comes next".
    schedules: async (guildId) => byRunAt(await docs<Schedule>(`/guilds/${seg(guildId)}/schedules`)),
    cancelSchedule: async (guildId, id) => {
      await call("DELETE", `/guilds/${seg(guildId)}/schedules/${seg(id)}`);
    },

    eeGuard: (guildId) => installed(ee<EeGuard>("GET", `/guilds/${seg(guildId)}/guard`)),
    eeEntries: (guildId) =>
      installed(ee<{ entries: EeEntry[]; pages?: EePages }>("GET", `/guilds/${seg(guildId)}/forms/entries?limit=50`)).then((r) => (r ? { entries: r.entries, pages: r.pages ?? null } : null)),
    eeImagine: (guildId) => installed(ee<EeImagine>("GET", `/guilds/${seg(guildId)}/imagine`)),
    eeLinked: (guildId) => installed(ee<EeLinked>("GET", `/guilds/${seg(guildId)}/linked-roles`)),
    eeLinkedSetup: (guildId, clientSecret) => ee<EeLinkedSetup>("PUT", `/guilds/${seg(guildId)}/linked-roles`, clientSecret ? { clientSecret } : {}),
    eeBackups: (guildId) => installed(ee<{ docs: EeBackup[] }>("GET", `/guilds/${seg(guildId)}/backups`)).then((r) => r?.docs ?? null),
    eeQuarantine: (guildId) => installed(ee<{ docs: EeQuarantined[] }>("GET", `/guilds/${seg(guildId)}/quarantine`)).then((r) => r?.docs ?? null),

    exportBot: () => call<unknown>("GET", "/export"),
    importBot: (file) => call<ImportResult>("POST", "/import", file),
  };
}

/** A bot's schedule, soonest first. */
export const byRunAt = (list: Schedule[]): Schedule[] => [...list].sort((a, b) => Date.parse(a.runAt) - Date.parse(b.runAt));

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
