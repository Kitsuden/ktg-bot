/**
 * The demo's servers: modules, commands, panels, store, economy, activity and plan, in memory.
 * The module catalog is kon-dc's real one (`demo-modules.json`, dumped from its registry), so the
 * forms are the server's own; the rest is a believable fighting-game community.
 */

import { ApiError, byRunAt, type DcApi } from "./api";
import { demoAssistant } from "./demo-assistant";
import catalog from "./demo-modules.json";
import eeCatalog from "./demo-ee-modules.json";
import type {
  Activity,
  Blueprint,
  DayPoint,
  DiscordRef,
  EeBackup,
  EeEntry,
  EeLinked,
  EeQuarantined,
  Economy,
  Guild,
  GuildEmoji,
  GuildModule,
  Item,
  LivePanel,
  ModuleInfo,
  Plan,
  Ranked,
  Schedule,
  SlashCommand,
  WatchArea,
  WatchProblem,
  Watchtower,
} from "./types";

type ServerApi = Omit<
  DcApi,
  | "mode"
  | "status"
  | "guilds"
  | "blueprints"
  | "blueprint"
  | "createBlueprint"
  | "saveBlueprint"
  | "steps"
  | "templates"
  | "installTemplate"
  | "validate"
  | "generate"
  | "enableOnServer"
  | "syncCommands"
  | "deleteBlueprint"
>;

/** kon-dc's modules, then kon-dc-ee's paid ones (`demo-ee-modules.json`, dumped from its registry). */
const MODULES = [...catalog, ...eeCatalog] as unknown as ModuleInfo[];
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

export const DEMO_CHANNELS: DiscordRef[] = [
  { id: "100000000000000001", name: "bienvenida", kind: "text" },
  { id: "100000000000000002", name: "general", kind: "text" },
  { id: "100000000000000003", name: "roles", kind: "text" },
  { id: "100000000000000004", name: "subidas-de-nivel", kind: "text" },
  { id: "100000000000000005", name: "mod-log", kind: "text" },
  { id: "100000000000000006", name: "anuncios", kind: "text" },
  { id: "100000000000000007", name: "clips", kind: "text" },
  { id: "100000000000000008", name: "tickets", kind: "text" },
  { id: "100000000000000009", name: "Lobby de voz", kind: "voice" },
  { id: "100000000000000010", name: "Crea tu sala", kind: "voice" },
];

export const DEMO_ROLES: DiscordRef[] = [
  { id: "333333333333333301", name: "Tekken 8", color: "#ff5c5c" },
  { id: "333333333333333302", name: "2XKO", color: "#5ce1ff" },
  { id: "333333333333333303", name: "Street Fighter 6", color: "#ffd25c" },
  { id: "333333333333333304", name: "Miembro", color: "#9aa4c8" },
  { id: "333333333333333305", name: "Nivel 10", color: "#8f7bff" },
  { id: "333333333333333306", name: "Nivel 25", color: "#ff4fa3" },
  { id: "333333333333333307", name: "Staff", color: "#3df5a6" },
  { id: "333333333333333308", name: "Silenciado", color: "#6b6f86" },
];

/** A demo emoji's picture: a glyph on a coloured disc, as an SVG data URI (the demo has no CDN). */
const glyph = (text: string, color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${color}"/><text x="32" y="42" font-family="Arial,sans-serif" font-size="${text.length > 2 ? 20 : 28}" font-weight="700" text-anchor="middle" fill="#0b0d14">${text}</text></svg>`)}`;

const DEMO_EMOJIS: GuildEmoji[] = [
  { id: "880000000000000001", name: "gg", animated: false, available: true, imageUrl: glyph("GG", "#3df5a6") },
  { id: "880000000000000002", name: "hype", animated: false, available: true, imageUrl: glyph("!!", "#ff4fa3") },
  { id: "880000000000000003", name: "perfect", animated: false, available: true, imageUrl: glyph("KO", "#ffd25c") },
  { id: "880000000000000004", name: "lag", animated: false, available: false, imageUrl: glyph("ms", "#5ce1ff") },
];
const EMOJI_NAME = /^[A-Za-z0-9_]{2,32}$/;
const EMOJI_IMAGE = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;
/** A server with no boosts: 50 static and 50 animated emojis. */
const EMOJI_SLOTS = 50;

const MEMBERS = [
  ["400000000000000001", "nova"],
  ["400000000000000002", "kaiser_fgc"],
  ["400000000000000003", "Lumi"],
  ["400000000000000004", "rekka"],
  ["400000000000000005", "vortex"],
  ["400000000000000006", "maki.exe"],
  ["400000000000000007", "Daigo-fan"],
  ["400000000000000008", "punish_me"],
  ["400000000000000009", "okizeme"],
  ["400000000000000010", "frame_trap"],
  ["400000000000000011", "Sakura main"],
  ["400000000000000012", "chip_dmg"],
] as const;

/** Commands each built-in module adds (what GET /guilds/:id/commands would list): kon-dc's own
 * names. Two with a space are context menus; /rank-style only shows while member styles are on. */
const MODULE_COMMANDS: Record<string, string[]> = {
  achievements: ["achievements"],
  invites: ["invites"],
  "temp-roles": ["temprole"],
  ranks: ["ranks"],
  "role-tools": ["roleall"],
  counting: ["counting"],
  events: ["event"],
  birthdays: ["birthday"],
  nicknames: ["dehoist"],
  games: ["coinflip", "dice", "rps", "blackjack", "slots"],
  housing: ["house"],
  info: ["whois", "User info", "serverinfo", "avatar", "roleinfo", "channelinfo"],
  snipe: ["snipe", "editsnipe"],
  reports: ["report", "Report message"],
  "channel-tools": ["clone", "stealemoji"],
  items: ["items"],
  moderation: ["warn", "warnings", "clearwarnings", "timeout", "untimeout", "kick", "ban", "softban", "unban", "massban", "slowmode", "purge", "lock", "unlock", "note", "case"],
  tickets: ["tickets"],
  pets: ["pet"],
  fishing: ["fish"],
  quests: ["quests"],
  mail: ["mail"],
  profile: ["profile", "rep", "credits"],
  economy: ["balance", "daily", "work", "pay", "shop", "buy", "inventory", "leaderboard", "economy"],
  leveling: ["rank", "levels", "xp", "xp-reset", "levels-import"],
  giveaways: ["giveaway"],
  "role-menus": ["rolemenu"],
  reminders: ["remind"],
  polls: ["poll"],
  search: ["search", "youtube"],
  security: ["lockdown", "verify-panel"],
  stats: ["stats", "top"],
  tags: ["tag", "tags"],
  embeds: ["embed"],
  afk: ["afk"],
  highlights: ["highlight"],
  "temp-voice": ["voice"],
  characters: ["character"],
  ai: ["ask"],
  suggestions: ["suggest"],
};
/** Context menus: on a member (2) or on a message (3). */
const CONTEXT_MENUS: Record<string, number> = { "User info": 2, "Report message": 3 };

/** A seeded random, so the demo's charts are the same on every load. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

function activityFor(guildId: string, days: number): DayPoint[] {
  const rand = seeded(Number(guildId.slice(-4)) || 7);
  const out: DayPoint[] = [];
  const today = Math.floor(Date.now() / 86_400_000);
  for (let d = today - 89; d <= today; d++) {
    const date = new Date(d * 86_400_000);
    const weekend = date.getUTCDay() === 5 || date.getUTCDay() === 6;
    const trend = 1 + (d - today + 89) / 140;
    out.push({
      date: date.toISOString().slice(0, 10),
      messages: Math.round((420 + rand() * 260) * trend * (weekend ? 1.55 : 1)),
      voiceMinutes: Math.round((300 + rand() * 340) * trend * (weekend ? 2.1 : 1)),
    });
  }
  return out.slice(-days);
}

function ranked(values: number[]): Ranked[] {
  return MEMBERS.map(([userId, name], i) => ({ userId, name, value: values[i] ?? 0 })).sort((a, b) => b.value - a.value);
}

/** The few checks a module's settings get, as kon-dc's 422 would word them. */
function checkSettings(module: ModuleInfo, config: Record<string, unknown>) {
  const schema = module.configSchema as { required?: string[]; properties?: Record<string, { pattern?: string; title?: string }> };
  for (const key of schema.required ?? []) {
    const v = config[key];
    if (v === undefined || v === null || v === "") throw new Error(`Invalid settings for module "${module.id}": ${key} is required`);
  }
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    const v = config[key];
    if (typeof v === "string" && v !== "" && prop.pattern && !new RegExp(prop.pattern).test(v)) {
      throw new Error(`Invalid settings for module "${module.id}": ${prop.title ?? key} does not look right`);
    }
  }
}

export function demoServerApi(guilds: Guild[], blueprints: Blueprint[]): ServerApi {
  const W = DEMO_CHANNELS;
  /** Per server: moduleId → state. Arena Lab starts with a few modules on, the other bare. */
  const state = new Map<string, Map<string, { enabled: boolean; config: Record<string, unknown> }>>([
    [
      guilds[0].id,
      new Map<string, { enabled: boolean; config: Record<string, unknown> }>([
        ["welcome", { enabled: true, config: { channelId: W[0].id, message: "¡Bienvenido a Arena Lab, {{user.mention}}! Pásate por #roles y elige tu juego." } }],
        ["autorole", { enabled: true, config: { roleIds: [DEMO_ROLES[3].id] } }],
        ["leveling", { enabled: true, config: { announceChannelId: W[3].id } }],
        ["economy", { enabled: true, config: {} }],
        ["moderation", { enabled: true, config: { logChannelId: W[4].id } }],
        ["role-menus", { enabled: true, config: {} }],
        ["stats", { enabled: true, config: {} }],
        ["giveaways", { enabled: false, config: {} }],
        // The paid edition: Arena Lab is on Pro.
        ["guard", { enabled: true, config: { alertChannelId: W[4].id } }],
        ["security-plus", { enabled: true, config: { quarantineRoleId: DEMO_ROLES[7].id, alertChannelId: W[4].id } }],
        ["appeals", { enabled: true, config: { channelId: W[4].id } }],
        [
          "forms",
          {
            enabled: true,
            config: {
              forms: [
                { id: "staff", title: "Únete al staff", channelId: W[4].id, fields: [{ id: "why", label: "¿Por qué quieres moderar Arena Lab?", kind: "long" }] },
                { id: "friday-night", title: "Friday Night Fights", channelId: W[7].id, fields: [{ id: "game", label: "Juego", kind: "choice", choices: ["Tekken 8", "Street Fighter 6", "2XKO"] }] },
              ],
            },
          },
        ],
        ["imagine", { enabled: true, config: {} }],
      ]),
    ],
  ]);
  const of = (g: string) => {
    if (!state.has(g)) state.set(g, new Map());
    return state.get(g)!;
  };
  const available = (): ModuleInfo[] => [
    ...MODULES,
    ...blueprints
      .filter((b) => b.status === "published")
      .map((b) => ({ id: `blueprint-${b.id}`, name: b.name, description: b.description ?? "", intents: 0, events: [], configSchema: { type: "object", properties: {} }, panels: [] })),
  ];

  const panels: LivePanel[] = [
    { messageId: "700000000000000001", guildId: guilds[0].id, channelId: W[2].id, moduleId: "role-menus", panelId: "main", createdAt: now(), refreshedAt: now() },
  ];
  const plans = new Map<string, Plan>();
  /** Arena Lab starts with a few emojis; the other server has none. */
  const emojis = new Map<string, GuildEmoji[]>([[guilds[0].id, clone(DEMO_EMOJIS)]]);
  const emojisOf = (g: string) => emojis.get(g) ?? (emojis.set(g, []), emojis.get(g)!);
  let emojiSeq = 880000000000000100n;
  const snowflake = () => String(++emojiSeq);
  const items: Item[] = [
    item("rename-ticket", "Ticket de apodo", "Cambia tu apodo una vez", "🎫", "common", "consumable", 500),
    item("xp-boost", "Boost de XP ×2", "Una hora de XP doble", "⚡", "uncommon", "consumable", 1200),
    item("neon-frame", "Marco neón", "Un borde que brilla en tu /profile", "🟪", "rare", "background", 4000),
    item("vip-role", "Rol VIP", "Color propio y canal VIP", "💎", "epic", "role", 15000),
    item("golden-stick", "Palanca dorada", "Solo para quien ganó un torneo", "🕹️", "legendary", "badge", null),
    item("ramen", "Ramen", "Comida para tu mascota", "🍜", "common", "consumable", 80),
  ];
  function item(id: string, name: string, description: string, emoji: string, rarity: Item["rarity"], kind: Item["kind"], price: number | null): Item {
    return {
      id: crypto.randomUUID(),
      guildId: guilds[0].id,
      item: id,
      name,
      description,
      emoji,
      rarity,
      kind,
      imageUrl: "",
      color: "",
      price,
      currency: "coins",
      sellPrice: price ? Math.round(price / 2) : null,
      tradeable: kind !== "badge",
      stock: null,
      roleId: kind === "role" ? DEMO_ROLES[5].id : "",
      dropWeight: 1,
      enabled: true,
      sold: Math.round(Math.random() * 40),
      createdAt: now(),
      updatedAt: now(),
    };
  }

  const balances = new Map<string, Map<string, number[]>>([
    [
      guilds[0].id,
      new Map([
        ["coins", [1350, 8420, 2210, 640, 15900, 3100, 720, 4480, 980, 12040, 2600, 50]],
        ["xp", [24100, 61200, 18800, 4200, 88100, 30900, 9100, 41000, 7400, 70300, 22500, 600]],
        ["invites", [3, 11, 0, 1, 7, 2, 0, 4, 1, 9, 0, 0]],
      ]),
    ],
  ]);
  const wallet = (g: string) => {
    if (!balances.has(g)) balances.set(g, new Map([["coins", MEMBERS.map(() => 0)]]));
    return balances.get(g)!;
  };

  const schedules: Schedule[] = [
    { id: "s1", moduleId: "giveaways", key: "giveaway:end:700000000000000009", runAt: new Date(Date.now() + 3 * 3600_000).toISOString(), recurring: false, spec: null, payload: { prize: "Pase de batalla", channelId: W[5].id } },
    { id: "s2", moduleId: "scheduled-messages", key: "friday-lobby", runAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), recurring: true, spec: { at: "19:00", days: [5], timezone: "America/Lima" }, payload: { content: "Lobby de los viernes abierto 🥊" } },
    { id: "s3", moduleId: "birthdays", key: "birthdays:daily", runAt: new Date(Date.now() + 9 * 3600_000).toISOString(), recurring: true, spec: { everyMinutes: 1440 }, payload: {} },
  ];


  // ── Watchtower: Arena Lab with what a real server runs into; any other server all in order ──
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const watchProblems = new Map<string, WatchProblem[]>([
    [
      guilds[0].id,
      [
        {
          id: "wp-1",
          area: "permissions",
          source: `channel:${W[5].id}`,
          cause: "missing-permissions",
          severity: "critical",
          message: "The bot cannot send messages in #anuncios",
          hint: "Give the bot Send Messages and Embed Links in #anuncios",
          detail: { channelId: W[5].id, channelName: W[5].name, missing: ["Send Messages", "Embed Links"], usedBy: ["announcements", "feeds"] },
          count: 7,
          firstAt: ago(190),
          lastAt: ago(12),
          resolvedAt: null,
        },
        {
          id: "wp-2",
          area: "feeds",
          source: "feed:yt-arena",
          cause: "http-error",
          severity: "warning",
          message: "The YouTube feed answered 404",
          hint: "Check that the channel still exists and its address is right",
          detail: { feedId: "yt-arena", kind: "youtube", feedChannelId: W[6].id, status: 404 },
          count: 18,
          firstAt: ago(185),
          lastAt: ago(5),
          resolvedAt: null,
        },
        {
          id: "wp-3",
          area: "commands",
          source: "command:/clima",
          cause: "timeout",
          severity: "warning",
          message: "/clima timed out calling an external service",
          hint: "The weather service did not answer in time",
          detail: { moduleId: "blueprint-clima" },
          count: 12,
          firstAt: ago(300),
          lastAt: ago(40),
          resolvedAt: null,
        },
      ],
    ],
  ]);
  // Friday Night Fights: one problem of each source kind the page must put in words.
  const P = (id: string, area: WatchProblem["area"], source: string, cause: string, severity: WatchProblem["severity"], detail: WatchProblem["detail"], count: number, min: number): WatchProblem => ({
    id, area, source, cause, severity, message: `${source} ${cause}`, hint: null, detail, count, firstAt: ago(min * 3), lastAt: ago(min), resolvedAt: null,
  });
  watchProblems.set(guilds[1].id, [
    P("fp-1", "permissions", "guild:manage-roles", "missing-permissions", "critical", { missing: ["Manage Roles", "Administrator"] }, 4, 20),
    P("fp-2", "permissions", `panel:role-menus:main:${W[2].id}`, "missing-access", "critical", {}, 3, 25),
    P("fp-3", "permissions", `role:${DEMO_ROLES[6].id}`, "role-above-bot", "warning", { usedBy: ["autorole"] }, 6, 30),
    P("fp-4", "commands", "component:tickets:open", "unknown-channel", "warning", {}, 2, 35),
    P("fp-5", "commands", "modal:tickets:report", "step-failed", "warning", {}, 2, 50),
    P("fp-6", "schedule", "schedule:birthdays:birthdays:daily", "cannot-dm", "warning", {}, 5, 70),
    P("fp-7", "modules", "membership:vip", "role-managed", "warning", { roleId: DEMO_ROLES[4].id }, 1, 90),
    P("fp-8", "sync", "commands", "commands-out-of-sync", "warning", {}, 1, 120),
  ]);
  /** Friday Night Fights' "check now" fails: first 409 (no token yet), then 400 (Discord refuses). */
  const checks = new Map<string, number>();
  const problemsOf = (g: string) => {
    if (!watchProblems.has(g)) watchProblems.set(g, []);
    return watchProblems.get(g)!;
  };
  const permissionsCheckedAt = new Map<string, string>();
  const AREAS: WatchArea[] = ["connection", "commands", "permissions", "feeds", "schedule", "ai", "sync"];
  const watch = (g: string): Watchtower => {
    const list = problemsOf(g);
    const busy = g === guilds[0].id;
    const ok = busy ? 2961 : 412;
    const failed = list.reduce((n, x) => n + x.count, 0);
    const worst = (area: WatchArea) => {
      const mine = list.filter((x) => x.area === area);
      return { status: mine.some((x) => x.severity === "critical") ? "critical" : mine.length ? "warning" : area === "ai" && !busy ? "off" : "ok", problems: mine.length };
    };
    return {
      guildId: g,
      generatedAt: now(),
      status: list.some((x) => x.severity === "critical") ? "critical" : list.length ? "warning" : "ok",
      health: { percent: Math.round((ok / (ok + failed)) * 1000) / 10, ok, failed, windowHours: 24 },
      activeProblems: list.length,
      failedCommands24h: list.filter((x) => x.area === "commands").reduce((n, x) => n + x.count, 0),
      latencyMs: 41,
      gateway: {
        live: true,
        worker: "go",
        version: "0.6.0",
        reportedAt: ago(0.2),
        shardCount: 2,
        shard: 0,
        shards: [
          { id: 0, status: "ready", latencyMs: 38, reconnects: 1, guilds: 812, problem: null },
          { id: 1, status: "ready", latencyMs: 44, reconnects: 0, guilds: 798, problem: null },
        ],
        forwarded: 52310,
        dropped: 0,
        pending: 3,
        lastBatchOkAt: ago(0.1),
      },
      categories: AREAS.map((id) => ({ id, ...worst(id), note: null }) as Watchtower["categories"][number]),
      problems: clone(list),
      permissionsCheckedAt: permissionsCheckedAt.get(g) ?? ago(95),
      commandsSynced: true,
    };
  };

  // ── kon-dc-ee, the paid edition ──
  const M = (i: number) => MEMBERS[i][0];
  const nameOf = (i: number) => MEMBERS[i][1];
  const PUBLIC = "https://kitsuden.example/api/dc-ee";
  const entries: EeEntry[] = [
    entry("e-5", "form", "friday-night", 8, [["game", "Juego", "Street Fighter 6"]], "open", 40),
    entry("e-4", "appeal", "appeal", 11, [["why", "¿Por qué te banearon?", "Spam de enlaces, no era yo: me robaron la cuenta."], ["change", "¿Qué harás distinto?", "Ya activé la verificación en dos pasos."]], "open", 180),
    entry("e-3", "form", "staff", 5, [["why", "¿Por qué quieres moderar Arena Lab?", "Llevo dos años en los torneos del viernes y conozco a todos."]], "accepted", 60 * 20),
    entry("e-2", "form", "friday-night", 2, [["game", "Juego", "Tekken 8"]], "accepted", 60 * 26),
    entry("e-1", "appeal", "appeal", 9, [["why", "¿Por qué te banearon?", "Insulté en #general."], ["change", "¿Qué harás distinto?", "Nada, el mod se equivocó."]], "denied", 60 * 24 * 3),
  ];
  function entry(id: string, kind: EeEntry["kind"], formId: string, who: number, answers: [string, string, string][], status: EeEntry["status"], minutes: number): EeEntry {
    const decided = status !== "open";
    return {
      id,
      kind,
      formId,
      userId: M(who),
      userName: nameOf(who),
      answers: answers.map(([aid, label, value]) => ({ id: aid, label, value })),
      status,
      decidedBy: decided ? M(0) : null,
      decidedAt: decided ? ago(minutes - 30) : null,
      reason: status === "denied" ? "Sin cambio de actitud" : null,
      note: null,
      posted: true,
      createdAt: ago(minutes),
    };
  }
  /** Linked roles per server: Arena Lab uses the hosted bot; the other server has its own bot and no client secret yet. */
  const linked = new Map<string, EeLinked>(
    guilds.map((g, i) => [
      g.id,
      {
        applicationId: i === 0 ? "900000000000000777" : "900000000000000888",
        branded: i !== 0,
        registeredAt: null,
        clientSecretSet: i === 0,
        shareUrl: `${PUBLIC}/linked/verify/${i === 0 ? "900000000000000777" : "900000000000000888"}?guild=${g.id}`,
        connections: [],
      },
    ])
  );
  const backups: EeBackup[] = [
    { id: "b-3", label: null, automatic: true, createdAt: ago(60 * 5), roles: 8, channels: 10 },
    { id: "b-2", label: "Antes del torneo", automatic: false, createdAt: ago(60 * 30), roles: 8, channels: 10 },
    { id: "b-1", label: null, automatic: true, createdAt: ago(60 * 29), roles: 7, channels: 10 },
  ];
  const quarantined: EeQuarantined[] = [
    { userId: "400000000000000901", reason: "Raid: cuenta de 2 días sin avatar", by: null, at: ago(14), roles: 0 },
    { userId: M(10), reason: "Pidió revisión tras un aviso", by: M(1), at: ago(60 * 7), roles: 3 },
  ];
  const isArena = (g: string) => g === guilds[0].id;

  return {
    registerGuild: async (guildId, name) => {
      const g = guilds.find((x) => x.id === guildId);
      if (g) g.name = name;
      else guilds.push({ id: guildId, name, leftAt: null, createdAt: now() });
      return clone(guilds.find((x) => x.id === guildId)!);
    },
    guildModules: async (guildId) => {
      await wait(180);
      const s = of(guildId);
      return available().map((m): GuildModule => ({
        ...clone(m),
        // Role menus list one panel per menu in their settings, as kon-dc's panelsOf does.
        panels: m.id === "role-menus" ? ["main"] : clone(m.panels),
        enabled: s.get(m.id)?.enabled ?? false,
        config: clone(s.get(m.id)?.config ?? {}),
      }));
    },
    setModule: async (guildId, moduleId, enabled, config) => {
      await wait(320);
      const m = available().find((x) => x.id === moduleId);
      if (!m) throw new Error(`Module "${moduleId}" does not exist or is switched off here`);
      const cfg = config ?? of(guildId).get(moduleId)?.config ?? {};
      if (enabled) checkSettings(m, cfg);
      const plan = plans.get(guildId);
      if (enabled && ["security", "characters"].includes(moduleId) && !plan?.active) throw new Error(`"${m.name}" is a premium module: this server is on the free plan`);
      of(guildId).set(moduleId, { enabled, config: clone(cfg) });
    },
    commands: async (guildId) => {
      const out: SlashCommand[] = [];
      for (const [id, s] of of(guildId)) {
        if (!s.enabled) continue;
        for (const name of MODULE_COMMANDS[id] ?? []) out.push({ name, description: `${id}`, type: CONTEXT_MENUS[name] ?? 1 });
        const bp = blueprints.find((b) => `blueprint-${b.id}` === id);
        for (const c of bp?.definition.commands ?? []) out.push({ name: c.name, description: c.description, type: 1 });
      }
      return out;
    },
    panels: async (guildId) => clone(panels.filter((p) => p.guildId === guildId)),
    postPanel: async (guildId, moduleId, panelId, channelId) => {
      await wait(500);
      const messageId = String(700000000000000000n + BigInt(panels.length + 2));
      panels.unshift({ messageId, guildId, channelId, moduleId, panelId, createdAt: now(), refreshedAt: null });
      return messageId;
    },
    removePanel: async (guildId, messageId) => {
      await wait(300);
      const i = panels.findIndex((p) => p.guildId === guildId && p.messageId === messageId);
      if (i < 0) throw new Error("Panel not found");
      panels.splice(i, 1);
    },
    refreshPanels: async (guildId, moduleId) => {
      await wait(400);
      const mine = panels.filter((p) => p.guildId === guildId && (!moduleId || p.moduleId === moduleId));
      for (const p of mine) p.refreshedAt = now();
      return mine.length;
    },
    plan: async (guildId) =>
      clone(plans.get(guildId) ?? { plan: "free", until: null, source: null, active: false, premiumModules: ["characters", "security"], freeBlueprints: 3 }),
    channels: async () => clone(DEMO_CHANNELS),
    roles: async () => clone(DEMO_ROLES),
    emojis: async (guildId) => {
      await wait(200);
      return clone(emojisOf(guildId));
    },
    addEmoji: async (guildId, input) => {
      await wait(500);
      // kon-dc's own checks, worded as its 422 and Discord's 400 would be.
      if (!EMOJI_NAME.test(input.name)) throw new Error("name: 2 to 32 letters, digits or _");
      const list = emojisOf(guildId);
      let emoji: GuildEmoji;
      if ("image" in input) {
        const kind = EMOJI_IMAGE.exec(input.image)?.[1];
        if (!kind) throw new Error("image: a PNG, JPEG, GIF or WebP data URI");
        const b64 = input.image.slice(input.image.indexOf(",") + 1);
        if (Math.floor((b64.length * 3) / 4) > 256 * 1024) throw new Error("image: 256 KB at most");
        emoji = { id: snowflake(), name: input.name, animated: kind === "gif", available: true, imageUrl: input.image };
      } else {
        emoji = { id: snowflake(), name: input.name, animated: input.animated ?? false, available: true, imageUrl: `https://cdn.discordapp.com/emojis/${input.fromEmojiId}.${input.animated ? "gif" : "png"}?size=96` };
      }
      if (list.filter((e) => e.animated === emoji.animated).length >= EMOJI_SLOTS) throw new Error(`Maximum number of emojis reached (${EMOJI_SLOTS})`);
      list.push(emoji);
      return clone(emoji);
    },
    deleteEmoji: async (guildId, emojiId) => {
      await wait(250);
      const list = emojisOf(guildId);
      const i = list.findIndex((e) => e.id === emojiId);
      if (i >= 0) list.splice(i, 1);
    },
    assistant: async (guildId, prompt, history, signal) => {
      await wait(1400);
      signal?.throwIfAborted();
      return demoAssistant(prompt, history, of(guildId), available(), DEMO_CHANNELS, DEMO_ROLES, checkSettings);
    },

    items: async (guildId) => clone(items.filter((i) => i.guildId === guildId || i.guildId === null)),
    saveItem: async (input) => {
      await wait(250);
      const existing = items.find((i) => i.item === input.item && i.guildId === input.guildId);
      const next: Item = {
        ...(existing ?? { id: crypto.randomUUID(), sold: 0, createdAt: now() }),
        guildId: input.guildId,
        item: input.item,
        name: input.name,
        description: input.description ?? "",
        emoji: input.emoji ?? "",
        rarity: input.rarity ?? "common",
        kind: input.kind ?? "item",
        imageUrl: input.imageUrl ?? "",
        color: input.color ?? "",
        price: input.price ?? null,
        currency: input.currency ?? "coins",
        sellPrice: input.sellPrice ?? null,
        tradeable: input.tradeable ?? true,
        stock: input.stock ?? null,
        roleId: input.roleId ?? "",
        dropWeight: input.dropWeight ?? 1,
        enabled: input.enabled ?? true,
        updatedAt: now(),
      } as Item;
      if (existing) Object.assign(existing, next);
      else items.unshift(next);
      return clone(next);
    },
    deleteItem: async (id) => {
      const i = items.findIndex((x) => x.id === id);
      if (i >= 0) items.splice(i, 1);
    },
    economy: async (guildId, currency): Promise<Economy> => {
      await wait(150);
      const w = wallet(guildId);
      const cur = currency && w.has(currency) ? currency : "coins";
      const values = w.get(cur) ?? [];
      return {
        currency: cur,
        currencies: [...w].map(([c, v]) => ({ currency: c, members: v.filter((x) => x > 0).length, total: v.reduce((a, b) => a + b, 0) })),
        total: values.reduce((a, b) => a + b, 0),
        docs: ranked(values).filter((r) => r.value > 0),
      };
    },
    adjustBalance: async (guildId, userId, change) => {
      await wait(200);
      const w = wallet(guildId);
      if (!w.has(change.currency)) w.set(change.currency, MEMBERS.map(() => 0));
      const values = w.get(change.currency)!;
      const i = MEMBERS.findIndex(([id]) => id === userId);
      if (i < 0) throw new Error("That member has no balance in this server");
      values[i] = change.set !== undefined ? change.set : Math.max(0, values[i] + (change.add ?? 0));
      return values[i];
    },
    importLevels: async (_guildId, rows) => {
      await wait(700);
      return { members: rows.length, skipped: 0 };
    },
    activity: async (guildId, days = 30): Promise<Activity> => {
      await wait(200);
      const series = activityFor(guildId, days);
      const rand = seeded(days);
      return {
        days: series,
        totals: { messages: series.reduce((a, d) => a + d.messages, 0), voiceMinutes: series.reduce((a, d) => a + d.voiceMinutes, 0), members: 214 },
        topMessages: ranked(MEMBERS.map(() => Math.round(rand() * 900 + 40))).slice(0, 8),
        topVoice: ranked(MEMBERS.map(() => Math.round(rand() * 1400 + 20))).slice(0, 8),
      };
    },
    watchtower: async (guildId) => {
      await wait(250);
      return watch(guildId);
    },
    watchtowerCheck: async (guildId) => {
      await wait(900);
      if (guildId === guilds[1].id) {
        const n = (checks.get(guildId) ?? 0) + 1;
        checks.set(guildId, n);
        if (n % 2 === 1) throw new ApiError("The bot's token or application id is missing", 409);
        const list = problemsOf(guildId);
        if (!list.some((x) => x.source === "check")) list.unshift(P("fp-0", "permissions", "check", "missing-access", "critical", {}, 1, 0));
        throw new ApiError("Discord refused to list the channels or roles", 400);
      }
      permissionsCheckedAt.set(guildId, now());
      return watch(guildId);
    },
    resolveProblem: async (guildId, problemId) => {
      await wait(200);
      const list = problemsOf(guildId);
      const i = list.findIndex((x) => x.id === problemId);
      if (i >= 0) list.splice(i, 1);
    },

    schedules: async () => byRunAt(clone(schedules)),
    cancelSchedule: async (_guildId, id) => {
      const i = schedules.findIndex((s) => s.id === id);
      if (i >= 0) schedules.splice(i, 1);
    },

    eeGuard: async (guildId) => {
      await wait(220);
      if (!isArena(guildId)) return { panic: { active: false }, hottest: [], rescueKey: { set: false }, sweeps: [] };
      return {
        panic: { active: false },
        hottest: [
          { userId: M(7), heat: 74, at: ago(2) },
          { userId: M(11), heat: 41, at: ago(6) },
          { userId: M(4), heat: 18, at: ago(12) },
        ],
        rescueKey: { set: true, createdAt: ago(60 * 24 * 12), createdBy: M(0), usedAt: null, usedBy: null },
        sweeps: [
          { id: "sw-2", by: M(0), action: "ban", filters: { nameContains: "free nitro", youngerThanDays: 7 }, status: "done", targets: 23, done: 22, failed: 0, skipped: 1, createdAt: ago(60 * 26) },
          { id: "sw-1", by: M(1), action: "kick", filters: { noAvatar: true, noRoles: true }, status: "canceled", targets: 9, done: 3, failed: 0, skipped: 0, createdAt: ago(60 * 24 * 6) },
        ],
      };
    },
    eeEntries: async (guildId) => {
      await wait(200);
      const forms = (of(guildId).get("forms")?.config.forms as { id: string; title?: string; open?: boolean }[] | undefined) ?? [];
      return {
        entries: isArena(guildId) ? clone(entries) : [],
        pages: {
          appeals: of(guildId).get("appeals")?.enabled ? `${PUBLIC}/appeals/${guildId}` : null,
          forms: of(guildId).get("forms")?.enabled ? forms.map((f) => ({ id: f.id, title: f.title ?? null, open: f.open !== false, url: `${PUBLIC}/forms/${guildId}/${f.id}` })) : [],
        },
      };
    },
    eeImagine: async (guildId) => {
      await wait(160);
      const pro = isArena(guildId);
      return { licensed: true, configured: true, model: "flux-schnell", enabled: !!of(guildId).get("imagine")?.enabled, plan: pro ? "pro" : "free", perDay: pro ? 25 : 0, today: pro ? 7 : 0, priceUsd: 0.003 };
    },
    eeLinked: async (guildId) => {
      await wait(180);
      return clone(linked.get(guildId) ?? null);
    },
    eeLinkedSetup: async (guildId, clientSecret) => {
      await wait(700);
      const l = linked.get(guildId);
      if (!l?.applicationId) throw new ApiError("Set DISCORD_APPLICATION_ID", 503);
      if (l.branded && !l.clientSecretSet && !clientSecret) throw new ApiError("Give the branded application's OAuth client secret once (Developer Portal → OAuth2)", 409);
      if (clientSecret) l.clientSecretSet = true;
      l.registeredAt = now();
      return { metadata: ["level", "xp", "coins", "messages", "days"], verificationUrl: `${PUBLIC}/linked/verify/${l.applicationId}`, shareUrl: l.shareUrl, redirectUrl: `${PUBLIC}/linked/callback` };
    },
    eeBackups: async (guildId) => {
      await wait(170);
      return isArena(guildId) ? clone(backups) : [];
    },
    eeQuarantine: async (guildId) => {
      await wait(150);
      return isArena(guildId) ? clone(quarantined) : [];
    },

    exportBot: async () => ({
      format: "kon-dc/1",
      exportedAt: now(),
      blueprints: clone(blueprints),
      guilds: [...state].map(([guildId, mods]) => ({ guildId, modules: Object.fromEntries(mods) })),
    }),
    importBot: async (file) => {
      await wait(600);
      const f = file as { blueprints?: unknown[]; guilds?: { modules?: Record<string, unknown> }[] };
      if (!f || typeof f !== "object" || !Array.isArray(f.blueprints)) throw new Error("This is not a kon-dc export");
      return { blueprints: f.blueprints.length, guilds: f.guilds?.length ?? 0, modules: (f.guilds ?? []).reduce((n, g) => n + Object.keys(g.modules ?? {}).length, 0), skipped: [] };
    },
  };
}
