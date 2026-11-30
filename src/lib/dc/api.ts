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
  Economy,
  Generated,
  Guild,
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
  plan(guildId: string): Promise<Plan>;
  /** Channels and roles for pickers; null when this Kitsuden cannot list them (then ids are typed). */
  channels(guildId: string): Promise<DiscordRef[] | null>;
  roles(guildId: string): Promise<DiscordRef[] | null>;
  /** Asks the server assistant for a proposal; it saves nothing. */
  assistant(guildId: string, prompt: string, history: AssistantTurn[]): Promise<AssistantAnswer>;

  // ── Store, economy, activity ──
  items(guildId: string): Promise<Item[]>;
  saveItem(item: ItemIn): Promise<Item>;
  deleteItem(id: string): Promise<void>;
  economy(guildId: string, currency?: string): Promise<Economy>;
  adjustBalance(guildId: string, userId: string, change: { currency: string; add?: number; set?: number; reason?: string }): Promise<number>;
  importLevels(guildId: string, rows: { userId: string; xp?: number; level?: number }[], source: string): Promise<{ members: number; skipped: number }>;
  activity(guildId: string, days?: number): Promise<Activity>;
  schedules(guildId: string): Promise<Schedule[]>;
  cancelSchedule(guildId: string, id: string): Promise<void>;

  // ── The whole bot ──
  exportBot(): Promise<unknown>;
  importBot(file: unknown): Promise<ImportResult>;
}

const seg = encodeURIComponent;

export function httpDcApi(base: string, fetcher: typeof fetch = fetch): DcApi {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetcher(base + path, {
      method,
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
      throw new ApiError(message, res.status);
    }
    return data as T;
  }
  const docs = <T>(path: string) => call<{ docs: T[] }>("GET", path).then((r) => r.docs);
  /** A route this Kitsuden may not have or cannot serve: 404 (an older kon-dc) and 409 (no bot token) are "not available". */
  const optional = <T>(p: Promise<T>) => p.catch((e: unknown) => (e instanceof ApiError && (e.status === 404 || e.status === 409) ? null : Promise.reject(e)));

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
    refreshPanels: (guildId, moduleId) => call<{ panels: number }>("POST", `/guilds/${seg(guildId)}/panels/refresh`, moduleId ? { moduleId } : {}).then((r) => r.panels),
    plan: (guildId) => call<Plan>("GET", `/guilds/${seg(guildId)}/plan`),
    // Without them (an older kon-dc, or no bot token) the forms ask for ids.
    channels: (guildId) => optional(docs<DiscordRef>(`/guilds/${seg(guildId)}/channels`)),
    roles: (guildId) => optional(docs<DiscordRef>(`/guilds/${seg(guildId)}/roles`)),
    assistant: (guildId, prompt, history) => call<AssistantAnswer>("POST", `/guilds/${seg(guildId)}/assistant`, { prompt, history }),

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
    schedules: (guildId) => docs<Schedule>(`/guilds/${seg(guildId)}/schedules`),
    cancelSchedule: async (guildId, id) => {
      await call("DELETE", `/guilds/${seg(guildId)}/schedules/${seg(id)}`);
    },

    exportBot: () => call<unknown>("GET", "/export"),
    importBot: (file) => call<ImportResult>("POST", "/import", file),
  };
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));
