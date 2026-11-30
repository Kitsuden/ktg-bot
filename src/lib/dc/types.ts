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
