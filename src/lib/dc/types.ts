/**
 * What the studio reads from kon-dc's REST routes (`/api/dc/*`), only the fields it uses.
 *
 * The studio imports nothing from the kon: these types mirror the routes' answers, and the server
 * stays the judge of a blueprint (`POST /blueprints/validate`). That keeps the image buildable from
 * this folder alone, and lets the kon change its internals without touching the studio.
 */

import type { JsonSchema } from "tallao";

/** A step of a blueprint: `do` names it, the rest are its settings. `if` guards it. */
export type Step = { do: string; if?: Guard } & Record<string, unknown>;

export interface Guard {
  left: string;
  op: GuardOp;
  right?: string;
}

export const GUARD_OPS = [
  "eq",
  "neq",
  "contains",
  "starts_with",
  "ends_with",
  "gt",
  "gte",
  "lt",
  "lte",
  "empty",
  "not_empty",
  "in",
  "not_in",
] as const;
export type GuardOp = (typeof GUARD_OPS)[number];

export const TRIGGERS = [
  "member_join",
  "member_leave",
  "message",
  "reaction_add",
  "reaction_remove",
  "voice_join",
  "voice_leave",
  "item_used",
  "role_add",
  "role_remove",
  "schedule",
  "kon_event",
] as const;
export type TriggerOn = (typeof TRIGGERS)[number];

export interface Command {
  name: string;
  description: string;
  options?: Array<Record<string, unknown>>;
  subcommands?: Array<{ name: string; description: string; steps?: Step[] } & Record<string, unknown>>;
  steps?: Step[];
  access?: { roles?: string[] };
}

export interface Component {
  type: "button" | "link" | "select" | string;
  id?: string;
  label?: string;
  placeholder?: string;
  style?: string;
  url?: string;
  emoji?: string;
  options?: Array<{ label: string; value: string }>;
  steps?: Step[];
}

export interface Panel {
  id: string;
  content?: string;
  embeds?: Embed[];
  components?: Component[][];
  refreshOn?: string[];
}

export interface Modal {
  id: string;
  title: string;
  inputs: Array<{ id: string; label: string; style?: "short" | "paragraph"; required?: boolean }>;
  steps?: Step[];
}

export interface Trigger {
  on: TriggerOn;
  event?: string;
  /** Narrows when it runs. `roleId`: role_add / role_remove only for that role. */
  match?: { roleId?: string } & Record<string, unknown>;
  schedule?: { everyMinutes?: number; at?: string; days?: string[]; timezone?: string };
  steps?: Step[];
}

export interface Embed {
  title?: string;
  description?: string;
  color?: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  footer?: string;
  image?: string;
  thumbnail?: string;
}

export interface Definition {
  commands?: Command[];
  panels?: Panel[];
  modals?: Modal[];
  triggers?: Trigger[];
  [key: string]: unknown;
}

export type BlueprintStatus = "draft" | "published";

export interface Blueprint {
  id: string;
  name: string;
  description: string | null;
  status: BlueprintStatus;
  revision: number;
  definition: Definition;
  createdAt: string;
  updatedAt: string;
}

export type BlueprintSummary = Omit<Blueprint, "definition"> & { definition?: Definition };

export const STEP_CATEGORIES = ["Messages", "Discord", "Rewards", "Flow and data", "Kons and AI"] as const;
export type StepCategory = (typeof STEP_CATEGORIES)[number];

/** One step of the catalog (`GET /blueprints/steps`). */
export interface StepEntry {
  do: string;
  label: string;
  category: StepCategory;
  description: string;
  example: Step;
  formSchema: JsonSchema;
  /** Fields that stay JSON (a whole message, a list of steps). */
  jsonFields: string[];
  /** Fields typed as text and stored as numbers. */
  numberFields: string[];
}

export interface Problem {
  path: string;
  message: string;
}

export interface Validation {
  valid: boolean;
  problems: Problem[];
  summary: { commands: number; triggers: number; modals: number; panels: number; components: number } | null;
}

export interface Generated {
  definition: Definition | null;
  problems: Problem[];
  attempts: number;
}

export interface Template {
  id: string;
  name: string;
  description: string;
  needs: { kons: string[]; scopes: string[] };
}

export interface Guild {
  id: string;
  name: string;
  leftAt: string | null;
  createdAt: string;
}

export interface Status {
  configured: { publicKey: boolean; applicationId: boolean; botToken: boolean; kitsudenApi: boolean; builderAgent?: boolean };
  /** What to paste as "Interactions Endpoint URL" in the Developer Portal. */
  interactionsUrl?: string;
  inviteUrl: string | null;
  disabledModules?: string[];
  /** Counters since the API started (interactions, gateway events, the worker's last batch…). */
  stats?: Record<string, unknown>;
}

export interface SyncedCommand {
  name: string;
  description: string;
}

// ── Servers: modules, commands, panels, plan (GET /modules, /guilds/:id/…) ──────────────────

/** A module a server can switch on: built-in, or a published blueprint (`blueprint-<id>`). */
export interface ModuleInfo {
  id: string;
  name: string;
  description: string;
  /** Gateway intents it needs (a bitfield; 2, 256 and 32768 are privileged). */
  intents: number;
  events: string[];
  /** JSON Schema of its settings. */
  configSchema: Record<string, unknown>;
  /** Live panels it can post. */
  panels: string[];
}

export interface GuildModule extends ModuleInfo {
  enabled: boolean;
  config: Record<string, unknown>;
}

/** What a server's slash commands will be (GET /guilds/:id/commands). */
export interface SlashCommand {
  name: string;
  description: string;
  /** 1 slash command, 2 user context menu, 3 message context menu. */
  type: number;
  options?: { name: string; description: string; type: number; required?: boolean }[];
}

export interface LivePanel {
  messageId: string;
  guildId: string;
  channelId: string;
  moduleId: string;
  panelId: string;
  createdAt: string;
  refreshedAt: string | null;
}

export interface Plan {
  plan: "free" | "premium";
  until: string | null;
  source: string | null;
  active: boolean;
  premiumModules: string[];
  freeBlueprints: number | null;
}

/** A channel or a role, for pickers. kon-dc has no route for them yet: the live API may lack it. */
/** A channel or a role of a server (GET /guilds/:g/channels and /roles). */
export interface DiscordRef {
  id: string;
  name: string;
  /** Channels only. */
  kind?: "text" | "voice" | "category" | "announcement" | "stage" | "forum" | "media" | "other";
  /** Channels: the category they sit in. */
  parentId?: string | null;
  position?: number;
  /** Roles: `#rrggbb`, or null for none. */
  color?: string | null;
  /** Roles: belongs to an integration, cannot be given by hand. */
  managed?: boolean;
}

/** A server's custom emoji (GET /guilds/:g/emojis). Its picture is on Discord's CDN. */
export interface GuildEmoji {
  id: string;
  name: string;
  animated: boolean;
  /** False when the server lost the boosts that paid for its slot. */
  available: boolean;
  /** Demo only: there is no CDN behind a demo emoji, so it carries its own picture. */
  imageUrl?: string;
}

/** A new emoji: a PNG, JPEG, GIF or WebP data URI up to 256 KB, or another emoji's id to copy. */
export type EmojiIn = { name: string; image: string } | { name: string; fromEmojiId: string; animated?: boolean };

/** Where Discord serves an emoji's picture. */
export const emojiUrl = (e: Pick<GuildEmoji, "id" | "animated" | "imageUrl">, size = 96) =>
  e.imageUrl ?? `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? "gif" : "png"}?size=${size}`;

// ── The server assistant (POST /guilds/:g/assistant) ─────────────────────────────────────────

export interface AssistantTurn {
  role: "user" | "assistant";
  text: string;
}

export interface AssistantQuestion {
  id: string;
  text: string;
  kind: "channel" | "role" | "text" | "choice";
  options?: string[];
}

export type AssistantChange =
  | {
      id: string;
      kind: "module";
      moduleId: string;
      moduleName: string;
      enabled: boolean;
      config: Record<string, unknown>;
      before: { enabled: boolean; config: Record<string, unknown> };
      why: string | null;
      problems: Problem[];
    }
  | { id: string; kind: "command"; name: string; prompt: string; why: string | null };

export interface AssistantAnswer {
  reply: string;
  questions: AssistantQuestion[];
  changes: AssistantChange[];
  attempts: number;
}

// ── The item catalog ─────────────────────────────────────────────────────────────────────────

export const ITEM_RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export const ITEM_KINDS = ["item", "consumable", "role", "badge", "background", "pet", "furniture"] as const;
export type Rarity = (typeof ITEM_RARITIES)[number];
export type ItemKind = (typeof ITEM_KINDS)[number];

export interface ItemIn {
  guildId: string | null;
  item: string;
  name: string;
  description?: string | null;
  emoji?: string | null;
  rarity?: Rarity;
  kind?: ItemKind;
  imageUrl?: string | null;
  color?: string | null;
  price?: number | null;
  currency?: string;
  sellPrice?: number | null;
  tradeable?: boolean;
  stock?: number | null;
  roleId?: string | null;
  dropWeight?: number;
  enabled?: boolean;
}

export interface Item extends Required<Omit<ItemIn, "guildId">> {
  guildId: string | null;
  id: string;
  sold: number;
  createdAt: string;
  updatedAt: string;
}

// ── Economy, activity, schedules (dc.manage.ts) ──────────────────────────────────────────────

export interface Ranked {
  userId: string;
  name: string | null;
  value: number;
}

export interface Economy {
  currency: string;
  currencies: { currency: string; members: number; total: number }[];
  total: number;
  docs: Ranked[];
}

export interface DayPoint {
  date: string;
  messages: number;
  voiceMinutes: number;
}

export interface Activity {
  days: DayPoint[];
  totals: { messages: number; voiceMinutes: number; members: number };
  topMessages: Ranked[];
  topVoice: Ranked[];
}

export interface Schedule {
  id: string;
  moduleId: string;
  key: string;
  runAt: string;
  recurring: boolean;
  spec: Record<string, unknown> | null;
  payload: Record<string, unknown>;
}

export interface ImportResult {
  blueprints: number;
  guilds: number;
  modules: number;
  skipped: string[];
}

// ── Watchtower: the bot's health in one server (GET /guilds/:id/watchtower) ──────────────────
// kon-dc's shape as of 2026-12-03 (PR kitsuden-kons#23). Everything but permissions is recorded
// live as the bot runs; permissions are checked on demand (POST /permissions/check) and by the GET
// itself when the last check is older than 6 h.

/** The seven areas, always all seven and in this order: one tile each. */
export type WatchArea = "connection" | "commands" | "permissions" | "feeds" | "schedule" | "ai" | "sync";
export type WatchStatus = "ok" | "warning" | "critical" | "off" | "unknown";
/**
 * What went wrong: kon-dc's stable codes. KTG writes the words for each; `message`/`hint` (English,
 * from the server) are the fallback for a cause KTG does not know yet.
 */
export type WatchCause =
  | "missing-permissions"
  | "missing-access"
  | "unknown-channel"
  | "unknown-role"
  | "unknown-message"
  | "role-above-bot"
  | "role-managed"
  | "cannot-dm"
  | "bad-token"
  | "rate-limited"
  | "discord-down"
  | "discord-error"
  | "not-found"
  | "http-error"
  | "timeout"
  | "not-configured"
  | "step-failed"
  | "kon-call-failed"
  | "gateway-down"
  | "gateway-blocked"
  | "commands-out-of-sync"
  | "failed";

export interface WatchProblem {
  id: string;
  /** A paid membership's role reports under "modules", which has no tile. */
  area: WatchArea | "modules";
  /**
   * What failed: "command:/name[ sub]", "component:<module>:<id>", "modal:…", "module:<id>:<event>",
   * "schedule:<module>:<key>", "panel:<module>:<panel>:<channel>", "feed:<id>", "channel:<id>",
   * "role:<id>", "guild:manage-roles", "check", "commands", "membership:<tierId>".
   */
  source: string;
  cause: WatchCause | string;
  severity: "warning" | "critical";
  message: string;
  hint: string | null;
  /** Facts for the words; every key optional. Names are not resolved: use channels() and roles(). */
  detail: {
    channelId?: string;
    roleId?: string;
    userId?: string;
    moduleId?: string;
    /** Discord's numeric error code. */
    code?: number;
    /** HTTP status. */
    status?: number;
    /** Permission names missing, e.g. ["Send Messages", "Embed Links"], or ["Manage Roles"] for "guild:manage-roles". */
    missing?: string[];
    /** Permission problems: the channel's name at the last check, and the modules that use it. */
    channelName?: string;
    usedBy?: string[];
    /** Feed problems. */
    feedId?: string;
    kind?: string;
    feedChannelId?: string;
    [key: string]: unknown;
  };
  count: number;
  firstAt: string;
  lastAt: string;
  resolvedAt: string | null;
}

export interface WatchShard {
  id: number;
  status: "ready" | "connecting" | "blocked" | "stopped";
  latencyMs: number | null;
  /** Since the worker started (not a 24 h window). */
  reconnects: number;
  guilds: number;
  problem: string | null;
}

export interface Watchtower {
  guildId: string;
  generatedAt: string;
  status: "ok" | "warning" | "critical";
  /** Commands, events, schedules, feeds, panel redraws and AI runs in the window; percent null with none. */
  health: { percent: number | null; ok: number; failed: number; windowHours: number };
  activeProblems: number;
  failedCommands24h: number;
  /** Heartbeat to Discord, the shards' average. */
  latencyMs: number | null;
  gateway: {
    /** A worker reported in the last 90 s. */
    live: boolean;
    worker: "go" | "api" | null;
    version: string | null;
    reportedAt: string | null;
    shardCount: number;
    /** This server's shard. */
    shard: number | null;
    shards: WatchShard[];
    forwarded: number;
    dropped: number;
    pending: number;
    lastBatchOkAt: string | null;
  };
  categories: { id: WatchArea; status: WatchStatus; problems: number; note: string | null }[];
  /** Open only, critical first then newest, at most 50. */
  problems: WatchProblem[];
  permissionsCheckedAt: string | null;
  /** Discord has what the modules declare; null: never synced from here. */
  commandsSynced: boolean | null;
}

// ── kon-dc-ee (the paid edition): read from <base>/api/dc-ee, absent when it is not installed ──

/** GET /api/dc-ee/guilds/:g/guard: panic, the hottest members, the rescue code (never the code) and the latest sweeps. */
export interface EeGuard {
  panic: { active: boolean; since?: string; until?: string | null; by?: string | null; reason?: string; channels?: number; invitesPaused?: boolean };
  hottest: { userId: string; heat: number; at: string }[];
  rescueKey: { set: boolean; createdAt?: string; createdBy?: string | null; usedAt?: string | null; usedBy?: string | null };
  sweeps: EeSweep[];
}

export interface EeSweep {
  id: string;
  by: string | null;
  action: "kick" | "ban" | "timeout" | "quarantine";
  filters: Record<string, unknown>;
  status: "pending" | "running" | "done" | "canceled" | "expired";
  targets: number;
  done: number;
  failed: number;
  skipped: number;
  createdAt: string;
}

/** A ban appeal or a form answer (GET /api/dc-ee/guilds/:g/forms/entries). */
export interface EeEntry {
  id: string;
  kind: "appeal" | "form";
  formId: string | null;
  userId: string;
  userName: string | null;
  answers: { id: string; label: string; value: string }[];
  status: "open" | "accepted" | "denied";
  decidedBy: string | null;
  decidedAt: string | null;
  reason: string | null;
  note: string | null;
  posted: boolean;
  createdAt: string;
}

/** The public pages members open, when this Kitsuden says where they are. */
export interface EePages {
  appeals?: string | null;
  /** Every form in the module's settings; `open` false: it takes no answers now. */
  forms?: { id: string; title?: string | null; open?: boolean; url: string }[];
}

/** GET /api/dc-ee/guilds/:g/imagine: today's pictures against the plan's daily number. */
export interface EeImagine {
  licensed: boolean;
  configured: boolean;
  model: string | null;
  enabled: boolean;
  plan: string;
  perDay: number;
  today: number;
  priceUsd: number | null;
}

/** GET /api/dc-ee/guilds/:g/linked-roles. */
export interface EeLinked {
  applicationId: string | null;
  branded: boolean;
  registeredAt: string | null;
  clientSecretSet: boolean;
  shareUrl: string | null;
  connections: { userId: string; userName: string | null; values: Record<string, number> | null; pushedAt: string | null; active: boolean; error: string | null }[];
}

/** PUT /api/dc-ee/guilds/:g/linked-roles: registers the numbers with Discord. */
export interface EeLinkedSetup {
  metadata: unknown[];
  verificationUrl: string;
  shareUrl: string | null;
  redirectUrl: string;
}

/** A Security Plus backup (GET /api/dc-ee/guilds/:g/backups). */
export interface EeBackup {
  id: string;
  label: string | null;
  automatic: boolean;
  createdAt: string;
  roles: number;
  channels: number;
}

/** A member Security Plus holds in quarantine (GET /api/dc-ee/guilds/:g/quarantine). */
export interface EeQuarantined {
  userId: string;
  reason: string | null;
  by: string | null;
  at: string;
  roles: number;
}
