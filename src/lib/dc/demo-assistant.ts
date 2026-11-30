/**
 * The demo's server assistant. A real Kitsuden asks a model (POST /guilds/:g/assistant); the demo
 * reads the request with plain rules so the screen can be tried offline. It answers in the same
 * shape: a reply, the questions it needs answered first, and changes checked against each module.
 */

import type { AssistantAnswer, AssistantChange, AssistantQuestion, AssistantTurn, DiscordRef, ModuleInfo } from "./types";

type State = Map<string, { enabled: boolean; config: Record<string, unknown> }>;

interface Intent {
  moduleId: string;
  match: RegExp;
  why: [es: string, en: string];
  /** The settings to propose, or a question when a channel or role is missing. */
  build: (c: Ctx) => Record<string, unknown> | AssistantQuestion;
}

interface Ctx {
  prompt: string;
  en: boolean;
  current: Record<string, unknown>;
  /** Text channels named in the request (#name), in the order they appear. */
  channels: DiscordRef[];
  voice: DiscordRef[];
  roles: DiscordRef[];
}

const ask = (c: Ctx, id: string, kind: "channel" | "role", es: string, en: string): AssistantQuestion => ({ id, kind, text: c.en ? en : es });

/** A channel named in the request, preferring one whose name hints at the job. */
function channelFor(c: Ctx, hint?: RegExp): string | undefined {
  return (hint ? c.channels.find((ch) => hint.test(ch.name)) : undefined)?.id ?? c.channels[0]?.id;
}

const INTENTS: Intent[] = [
  {
    moduleId: "welcome",
    match: /bienven|saluda|nuevos miembros|welcome|greet|new members/i,
    why: ["saluda a cada miembro nuevo", "greets every new member"],
    build: (c) => {
      const channelId = channelFor(c, /bienven|welcome|general/i) ?? (c.current.channelId as string | undefined);
      if (!channelId) return ask(c, "welcome-channel", "channel", "¿En qué canal saludo a los miembros nuevos?", "Which channel should greet new members?");
      const quoted = /["“]([^"”]{4,300})["”]/.exec(c.prompt)?.[1];
      return { channelId, ...(quoted ? { message: quoted } : {}) };
    },
  },
  {
    moduleId: "autorole",
    match: /rol(es)? (al entrar|autom[aá]tico)|autorol|auto-?role|role (on|when) (join|they join)/i,
    why: ["da un rol al entrar", "gives a role on join"],
    build: (c) =>
      c.roles.length ? { roleIds: c.roles.map((r) => r.id) } : ask(c, "autorole-role", "role", "¿Qué rol doy a quien entra?", "Which role should people get when they join?"),
  },
  {
    moduleId: "leveling",
    match: /nivel|niveles|\bxp\b|level/i,
    why: ["XP por mensajes y avisos de subida de nivel", "XP for messages and level-up notices"],
    build: (c) => {
      const announceChannelId = channelFor(c, /nivel|level/i);
      return announceChannelId ? { announceChannelId } : {};
    },
  },
  { moduleId: "economy", match: /econom|monedas|dinero|coins|money|currency/i, why: ["monedas, /daily y /work", "coins, /daily and /work"], build: () => ({}) },
  {
    moduleId: "tickets",
    match: /ticket|soporte|support/i,
    why: ["un botón que abre un hilo privado por miembro", "a button that opens a private thread per member"],
    build: (c) => {
      const logChannelId = channelFor(c, /log|ticket|staff/i);
      return logChannelId ? { logChannelId } : {};
    },
  },
  { moduleId: "giveaways", match: /sorteo|giveaway/i, why: ["sorteos con botón para participar", "giveaways with a join button"], build: () => ({}) },
  {
    moduleId: "automod",
    match: /spam|automod|insult|groser|invitaci|enlaces|links|invites|swear/i,
    why: ["bloquea invitaciones y spam", "blocks invites and spam"],
    build: (c) => {
      const alertChannelId = channelFor(c, /mod|log|staff/i);
      return { blockInvites: true, blockSpam: true, ...(alertChannelId ? { alertChannelId } : {}) };
    },
  },
  {
    moduleId: "logs",
    match: /registro|auditor|\blogs?\b/i,
    why: ["registra entradas, salidas, baneos y ediciones", "logs joins, leaves, bans and edits"],
    build: (c) => {
      const channelId = channelFor(c, /log|registro|mod/i);
      return channelId ? { channelId } : ask(c, "logs-channel", "channel", "¿En qué canal dejo los registros?", "Which channel should get the logs?");
    },
  },
  {
    moduleId: "birthdays",
    match: /cumple|birthday/i,
    why: ["felicita los cumpleaños", "wishes happy birthday"],
    build: (c) => {
      const channelId = channelFor(c, /cumple|birthday|general/i);
      return channelId ? { channelId } : ask(c, "birthdays-channel", "channel", "¿En qué canal felicito los cumpleaños?", "Which channel should get the birthday wishes?");
    },
  },
  {
    moduleId: "suggestions",
    match: /sugerenc|suggestion/i,
    why: ["un canal de sugerencias con votos", "a suggestions channel with votes"],
    build: (c) => {
      const channelId = channelFor(c, /suger|suggest/i);
      return channelId ? { channelId } : ask(c, "suggestions-channel", "channel", "¿Qué canal recibe las sugerencias?", "Which channel takes suggestions?");
    },
  },
  {
    moduleId: "starboard",
    match: /starboard|destacad|mejores mensajes|best messages/i,
    why: ["guarda los mensajes con más estrellas", "keeps the most-starred messages"],
    build: (c) => {
      const channelId = channelFor(c, /star|destac|clips/i);
      return channelId ? { channelId } : ask(c, "starboard-channel", "channel", "¿En qué canal guardo los mensajes destacados?", "Which channel keeps the starred messages?");
    },
  },
  {
    moduleId: "temp-voice",
    match: /salas? de voz|voz temporal|temp(orary)? voice|voice rooms?/i,
    why: ["cada quien crea su sala de voz", "everyone gets their own voice room"],
    build: (c) =>
      c.voice[0] ? { hubChannelId: c.voice[0].id } : ask(c, "temp-voice-hub", "channel", "¿Qué canal de voz crea las salas al entrar?", "Which voice channel creates rooms when joined?"),
  },
  { moduleId: "polls", match: /encuesta|poll/i, why: ["encuestas con /poll", "polls with /poll"], build: () => ({}) },
  { moduleId: "role-menus", match: /men[uú] de roles|elija su (juego|rol)|elegir (su|tu) (juego|rol)|role menu|pick (a|their) role/i, why: ["un menú para elegir roles", "a menu to pick roles"], build: () => ({}) },
];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function demoAssistant(
  prompt: string,
  history: AssistantTurn[],
  state: State,
  modules: ModuleInfo[],
  channels: DiscordRef[],
  roles: DiscordRef[],
  check: (m: ModuleInfo, config: Record<string, unknown>) => void
): AssistantAnswer {
  // When the last reply asked questions, the new prompt holds the answers and the request is the
  // message before it; otherwise the new prompt is a request of its own.
  const last = history[history.length - 1];
  const answering = last?.role === "assistant" && last.text.includes("\n- ");
  const text = [answering ? (history[history.length - 2]?.text ?? "") : "", prompt].join("\n").trim();
  const lower = text.toLowerCase();
  const en = /\b(the|and|members|channel|with|when|please)\b/i.test(text) && !/\b(el|la|los|las|con|cuando|canal)\b/i.test(text);
  const named = (list: DiscordRef[], mark: string) => list.filter((x) => lower.includes(`${mark}${x.name.toLowerCase()}`));
  const ctxBase = {
    prompt: text,
    en,
    channels: named(channels, "#").filter((c) => c.kind !== "voice" && c.kind !== "category"),
    voice: named(channels, "#").filter((c) => c.kind === "voice"),
    roles: named(roles, "@"),
  };

  const questions: AssistantQuestion[] = [];
  const changes: AssistantChange[] = [];
  const already: string[] = [];
  for (const intent of INTENTS) {
    if (!intent.match.test(text)) continue;
    const module = modules.find((m) => m.id === intent.moduleId);
    if (!module) continue;
    const before = { enabled: state.get(module.id)?.enabled ?? false, config: state.get(module.id)?.config ?? {} };
    const built = intent.build({ ...ctxBase, current: before.config });
    if ("kind" in built && "text" in built) {
      questions.push(built as AssistantQuestion);
      continue;
    }
    const config = { ...before.config, ...(built as Record<string, unknown>) };
    if (before.enabled && same(config, before.config)) {
      already.push(module.name);
      continue;
    }
    const problems: { path: string; message: string }[] = [];
    try {
      check(module, config);
    } catch (e) {
      problems.push({ path: "(settings)", message: e instanceof Error ? e.message : String(e) });
    }
    changes.push({ id: `c${changes.length + 1}`, kind: "module", moduleId: module.id, moduleName: module.name, enabled: true, config, before, why: intent.why[en ? 1 : 0], problems });
  }

  // What no module covers becomes a custom command to draft.
  const slash = /\/([a-z0-9_-]{2,32})/i.exec(text)?.[1];
  if ((slash || /comando|command/i.test(text)) && !questions.length) {
    const name = slash ? `/${slash}` : en ? "Custom command" : "Comando propio";
    changes.push({ id: `c${changes.length + 1}`, kind: "command", name, prompt: text.trim(), why: en ? "no module does this" : "ningún módulo lo hace" });
  }

  if (questions.length) {
    return {
      reply: en ? "Before I propose anything I need one thing:" : "Antes de proponer nada necesito saber una cosa:",
      questions: questions.slice(0, 3),
      changes: [],
      attempts: 1,
    };
  }
  if (!changes.length) {
    const done = already.length ? (en ? `${already.join(", ")} already does that. ` : `${already.join(", ")} ya lo hace. `) : "";
    return {
      reply: `${done}${en ? "Tell me what the server needs: greet new members, levels, tickets, block spam, logs, a custom /command…" : "Cuéntame qué necesita el servidor: saludar a los nuevos, niveles, tickets, frenar el spam, registros, un /comando propio…"}`,
      questions: [],
      changes: [],
      attempts: 1,
    };
  }
  const n = changes.length;
  return {
    reply: en
      ? `I propose ${n} change${n === 1 ? "" : "s"}. Nothing is live until you apply ${n === 1 ? "it" : "them"}.`
      : `Te propongo ${n} cambio${n === 1 ? "" : "s"}. Nada se aplica hasta que lo apruebes.`,
    questions: [],
    changes,
    attempts: 1,
  };
}
