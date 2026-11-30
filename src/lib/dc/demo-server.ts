/**
 * The demo's servers: modules, commands, panels, store, economy, activity and plan, in memory.
 * The module catalog is kon-dc's real one (`demo-modules.json`, dumped from its registry), so the
 * forms are the server's own; the rest is a believable fighting-game community.
 */

import type { DcApi } from "./api";
import { demoAssistant } from "./demo-assistant";
import catalog from "./demo-modules.json";
import type {
  Activity,
  Blueprint,
  DayPoint,
  DiscordRef,
  Economy,
  Guild,
  GuildModule,
  Item,
  LivePanel,
  ModuleInfo,
  Plan,
  Ranked,
  Schedule,
  SlashCommand,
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

const MODULES = catalog as unknown as ModuleInfo[];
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

/** Commands each built-in module adds (what GET /guilds/:id/commands would list). */
const MODULE_COMMANDS: Record<string, string[]> = {
  economy: ["daily", "work", "pay", "shop", "buy", "inventory", "leaderboard", "economy"],
  leveling: ["rank", "levels", "levels-import"],
  moderation: ["warn", "warnings", "timeout", "kick", "ban", "purge", "slowmode"],
  giveaways: ["giveaway"],
  "role-menus": ["rolemenu"],
  reminders: ["remind"],
  birthdays: ["birthday"],
  suggestions: ["suggest"],
  polls: ["poll"],
  stats: ["stats", "top"],
  "temp-voice": ["voice"],
  tickets: ["ticket"],
  ai: ["ask"],
  profile: ["profile", "rep", "credits"],
  items: ["items"],
  invites: ["invites"],
  "temp-roles": ["temprole"],
  security: ["lockdown"],
  tags: ["tag", "tags"],
  embeds: ["embed"],
  afk: ["afk"],
  highlights: ["highlight"],
  games: ["coinflip", "dice", "rps", "blackjack", "slots"],
  pets: ["pet"],
  housing: ["house"],
  achievements: ["achievements"],
  counting: ["counting"],
};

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
        for (const name of MODULE_COMMANDS[id] ?? []) out.push({ name, description: `${id}`, type: 1 });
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
    assistant: async (guildId, prompt, history) => {
      await wait(1400);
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
    schedules: async () => clone(schedules),
    cancelSchedule: async (_guildId, id) => {
      const i = schedules.findIndex((s) => s.id === id);
      if (i >= 0) schedules.splice(i, 1);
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
