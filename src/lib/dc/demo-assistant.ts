/**
 * The demo's server assistant. A real Kitsuden asks a model (POST /guilds/:g/assistant); the demo
 * reads the request with plain rules so the screen can be tried offline. It answers in the same
 * shape: a reply, the questions it needs answered first, and changes checked against each module.
 */

import type { Locale } from "#lib/i18n.ts";
import { moduleText } from "#lib/ktg/modules.ts";

import type {
  AssistantAnswer,
  AssistantChange,
  AssistantQuestion,
  AssistantTurn,
  DiscordRef,
  ModuleInfo,
} from "./types";

type State = Map<string, { enabled: boolean; config: Record<string, unknown> }>;

interface Intent {
  moduleId: string;
  match: RegExp;
  why: [es: string, en: string];
  /** What to do next when the module is already on: where its own setup lives. */
  next?: [es: string, en: string];
  /** Slash commands the module brings: asking for one is asking for the module, not a new command. */
  commands?: string[];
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

const ask = (
  c: Ctx,
  id: string,
  kind: "channel" | "role" | "text",
  es: string,
  en: string,
): AssistantQuestion => ({ id, kind, text: c.en ? en : es });

/** A channel named in the request, preferring one whose name hints at the job. */
function channelFor(c: Ctx, hint?: RegExp): string | undefined {
  return (
    (hint ? c.channels.find((ch) => hint.test(ch.name)) : undefined)?.id ??
    c.channels[0]?.id
  );
}

/** Profile links in the request, as feeds kon-dc reads: TikTok, X, Instagram, Kick, Twitch, YouTube, Steam. */
function profileLinks(text: string): { id: string; kind: string; source: string }[] {
  const out: { id: string; kind: string; source: string }[] = [];
  const add = (kind: string, source: string, key: string) => {
    const id = `${kind}-${key.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.slice(0, 40).replace(/-+$/, "");
    if (!out.some((f) => f.id === id)) out.push({ id, kind, source });
  };
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?tiktok\.com\/@([\w.]{2,24})/gi)) add("tiktok", `@${m[1]}`, m[1]);
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?instagram\.com\/([\w.]{1,30})/gi)) add("instagram", m[1], m[1]);
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{1,15})/gi)) add("x", m[1], m[1]);
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?kick\.com\/([\w-]{2,25})/gi)) add("kick", m[1], m[1]);
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?twitch\.tv\/(\w{3,25})/gi)) add("twitch", m[1], m[1]);
  for (const m of text.matchAll(/https?:\/\/(?:www\.)?youtube\.com\/channel\/(UC[\w-]{22})/gi)) add("youtube", m[1], m[1]);
  for (const m of text.matchAll(/https?:\/\/store\.steampowered\.com\/app\/(\d{1,10})/gi)) add("steam", m[1], m[1]);
  return out;
}

const INTENTS: Intent[] = [
  {
    moduleId: "welcome",
    match: /bienven|saluda|nuevos miembros|boas-vindas|novos membros|welcome|greet|new members/i,
    why: ["saluda a cada miembro nuevo", "greets every new member"],
    build: (c) => {
      const channelId =
        channelFor(c, /bienven|boas-vindas|welcome|general/i) ??
        (c.current.channelId as string | undefined);
      if (!channelId)
        return ask(
          c,
          "welcome-channel",
          "channel",
          "¿En qué canal saludo a los miembros nuevos?",
          "Which channel should greet new members?",
        );
      const quoted = /["“]([^"”]{4,300})["”]/.exec(c.prompt)?.[1];
      return { channelId, ...(quoted ? { message: quoted } : {}) };
    },
  },
  {
    moduleId: "autorole",
    match:
      /rol(es)? (al entrar|autom[aá]tico)|autorol|auto-?role|role (on|when) (join|they join)/i,
    why: ["da un rol al entrar", "gives a role on join"],
    build: (c) =>
      c.roles.length
        ? { roleIds: c.roles.map((r) => r.id) }
        : ask(
            c,
            "autorole-role",
            "role",
            "¿Qué rol doy a quien entra?",
            "Which role should people get when they join?",
          ),
  },
  {
    moduleId: "leveling",
    match: /nivel|niveles|n[ií]ve(l|is)|\bxp\b|level/i,
    why: [
      "XP por mensajes y avisos de subida de nivel",
      "XP for messages and level-up notices",
    ],
    build: (c) => {
      const announceChannelId = channelFor(c, /n[ií]ve(l|is)|level/i);
      return announceChannelId ? { announceChannelId } : {};
    },
  },
  {
    moduleId: "economy",
    match: /econom|monedas|dinero|moedas|dinheiro|coins|money|currency/i,
    why: ["monedas, /daily y /work", "coins, /daily and /work"],
    build: () => ({}),
  },
  {
    moduleId: "tickets",
    match: /ticket|soporte|suporte|support/i,
    why: [
      "un botón que abre un hilo privado por miembro",
      "a button that opens a private thread per member",
    ],
    build: (c) => {
      const logChannelId = channelFor(c, /log|ticket|staff/i);
      return logChannelId ? { logChannelId } : {};
    },
  },
  {
    moduleId: "giveaways",
    match: /sorteo|sorteio|giveaway/i,
    why: ["sorteos con botón para participar", "giveaways with a join button"],
    build: () => ({}),
  },
  {
    moduleId: "automod",
    match: /spam|automod|insult|groser|invitaci|enlaces|convites|links|invites|swear/i,
    why: ["bloquea invitaciones y spam", "blocks invites and spam"],
    build: (c) => {
      const alertChannelId = channelFor(c, /mod|log|staff/i);
      return {
        blockInvites: true,
        blockSpam: true,
        ...(alertChannelId ? { alertChannelId } : {}),
      };
    },
  },
  {
    moduleId: "logs",
    match: /registr[eo]|auditor|\blogs?\b/i,
    why: [
      "registra entradas, salidas, baneos y ediciones",
      "logs joins, leaves, bans and edits",
    ],
    build: (c) => {
      const channelId = channelFor(c, /log|registro|mod/i);
      return channelId
        ? { channelId }
        : ask(
            c,
            "logs-channel",
            "channel",
            "¿En qué canal dejo los registros?",
            "Which channel should get the logs?",
          );
    },
  },
  {
    moduleId: "birthdays",
    match: /cumple|anivers[aá]rio|birthday/i,
    why: ["felicita los cumpleaños", "wishes happy birthday"],
    build: (c) => {
      const channelId = channelFor(c, /cumple|birthday|general/i);
      return channelId
        ? { channelId }
        : ask(
            c,
            "birthdays-channel",
            "channel",
            "¿En qué canal felicito los cumpleaños?",
            "Which channel should get the birthday wishes?",
          );
    },
  },
  {
    moduleId: "suggestions",
    match: /sugerenc|sugest[aãõ]|suggestion/i,
    why: [
      "un canal de sugerencias con votos",
      "a suggestions channel with votes",
    ],
    build: (c) => {
      const channelId = channelFor(c, /suger|suggest/i);
      return channelId
        ? { channelId }
        : ask(
            c,
            "suggestions-channel",
            "channel",
            "¿Qué canal recibe las sugerencias?",
            "Which channel takes suggestions?",
          );
    },
  },
  {
    moduleId: "starboard",
    match: /starboard|destacad|mejores mensajes|best messages/i,
    why: [
      "guarda los mensajes con más estrellas",
      "keeps the most-starred messages",
    ],
    build: (c) => {
      const channelId = channelFor(c, /star|destac|clips/i);
      return channelId
        ? { channelId }
        : ask(
            c,
            "starboard-channel",
            "channel",
            "¿En qué canal guardo los mensajes destacados?",
            "Which channel keeps the starred messages?",
          );
    },
  },
  {
    moduleId: "temp-voice",
    match: /salas? de voz|voz temporal|temp(orary)? voice|voice rooms?/i,
    why: [
      "cada quien crea su sala de voz",
      "everyone gets their own voice room",
    ],
    build: (c) =>
      c.voice[0]
        ? { hubChannelId: c.voice[0].id }
        : ask(
            c,
            "temp-voice-hub",
            "channel",
            "¿Qué canal de voz crea las salas al entrar?",
            "Which voice channel creates rooms when joined?",
          ),
  },
  {
    moduleId: "polls",
    match: /encuesta|enquete|poll/i,
    why: ["encuestas con /poll", "polls with /poll"],
    build: () => ({}),
  },
  {
    moduleId: "role-menus",
    match:
      /men[uú] de roles|elija su (juego|rol)|elegir (su|tu) (juego|rol)|seg[uú]n (el |los |qu[eé] )?jueg|qu[eé] juegos? juega|roles? (de|por) (cada )?jueg|separ\w*.{0,40}jueg|role menu|pick (a|their) role|roles? (per|by) game|which games?/i,
    why: ["un menú para elegir roles", "a menu to pick roles"],
    next: [
      "Crea un rol por juego y ponlos en un panel de Paneles: cada miembro pulsa los juegos que juega y recibe esos roles.",
      "Make one role per game and put them on a panel in Panels: each member clicks the games they play and gets those roles.",
    ],
    build: () => ({}),
  },
  {
    moduleId: "stat-channels",
    match: /contador(es)? de (miembros|usuarios|seguidores)|canal(es)? de estad[ií]stic|cu[aá]ntos miembros|member count|stat(s|istics)? channels?|counter channel/i,
    why: [
      "un canal de voz que muestra cuántos miembros hay",
      "a voice channel that shows how many members there are",
    ],
    build: (c) =>
      c.voice[0]
        ? { counters: [{ id: "members", channelId: c.voice[0].id, metric: "members" }] }
        : ask(
            c,
            "stat-channels-channel",
            "channel",
            "¿Qué canal de voz renombro con el número de miembros? Mejor uno cerrado, solo para mostrarlo.",
            "Which voice channel should I rename with the member count? A locked one works best.",
          ),
  },
  {
    moduleId: "search",
    match: /buscar en (la )?(web|internet|google|youtube)|b[uú]squeda|\/search|\/youtube|web search|search (the web|youtube)/i,
    why: ["/search y /youtube sin salir de Discord", "/search and /youtube without leaving Discord"],
    commands: ["search", "youtube"],
    build: () => ({}),
  },
  {
    moduleId: "feeds",
    match: /tiktok|instagram|kick\.com|\bkick\b.{0,25}(vivo|live|stream)|twitch|steam|\bx\b.{0,20}(post|public)|twitter|youtube.{0,30}(video|subid|nuevo)|alertas? (sociales|de redes)|social alerts?|en vivo|stream(s|ing)? alert/i,
    why: [
      "avisa de publicaciones nuevas y de quien sale en vivo",
      "posts new uploads and who goes live",
    ],
    next: [
      "Añade cada cuenta en Alertas sociales: elige la red (TikTok, X, Instagram, YouTube, Twitch, Kick, Steam…), pega el enlace del perfil y el canal donde se publica.",
      "Add each account in Social alerts: pick the network (TikTok, X, Instagram, YouTube, Twitch, Kick, Steam…), paste the profile link and the channel to post in.",
    ],
    build: (c) => {
      const found = profileLinks(c.prompt);
      const channelId = channelFor(c, /anunc|clip|social|stream|directo|noticia|news/i);
      if (!found.length)
        return ask(
          c,
          "feeds-links",
          "text",
          "¿De qué cuentas aviso? Pega el enlace de cada perfil (TikTok, X, Instagram, Kick, Twitch, un canal de YouTube o un juego de Steam).",
          "Which accounts should I follow? Paste each profile link (TikTok, X, Instagram, Kick, Twitch, a YouTube channel or a Steam game).",
        );
      if (!channelId)
        return ask(c, "feeds-channel", "channel", "¿En qué canal publico las alertas?", "Which channel gets the alerts?");
      const before = (c.current.feeds as { id: string }[] | undefined) ?? [];
      const fresh = found.filter((f) => !before.some((b) => b.id === f.id));
      return { feeds: [...before, ...fresh.map((f) => ({ ...f, channelId }))] };
    },
  },
];

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

export function demoAssistant(
  prompt: string,
  history: AssistantTurn[],
  state: State,
  modules: ModuleInfo[],
  channels: DiscordRef[],
  roles: DiscordRef[],
  check: (m: ModuleInfo, config: Record<string, unknown>) => void,
): AssistantAnswer {
  // When the last reply asked questions, the new prompt holds the answers and the request is the
  // message before it; otherwise the new prompt is a request of its own.
  const last = history[history.length - 1];
  const answering = last?.role === "assistant" && last.text.includes("\n- ");
  const text = [
    answering ? (history[history.length - 2]?.text ?? "") : "",
    prompt,
  ]
    .join("\n")
    .trim();
  const lower = text.toLowerCase();
  // The request's language, by its small words. The demo's own sentences exist in Spanish and
  // English only: a Portuguese request is answered in English, with the modules' Portuguese names.
  const pt =
    /\b(os|um|uma|em|quem|quando|membros|novos|boas|convites|mensagens|sorteios?|crie|não|botão)\b|(?<![.\w])com\b(?!\/)/i.test(text) &&
    !/\b(el|los|las|con|cuando)\b/i.test(text);
  const en =
    pt ||
    (/\b(the|and|members|channel|with|when|please)\b/i.test(text) &&
      !/\b(el|la|los|las|con|cuando|canal)\b/i.test(text));
  const lang: Locale = pt ? "pt" : en ? "en" : "es";
  const named = (list: DiscordRef[], mark: string) =>
    list.filter((x) => lower.includes(`${mark}${x.name.toLowerCase()}`));
  const ctxBase = {
    prompt: text,
    en,
    channels: named(channels, "#").filter(
      (c) => c.kind !== "voice" && c.kind !== "category",
    ),
    voice: named(channels, "#").filter((c) => c.kind === "voice"),
    roles: named(roles, "@"),
  };

  const questions: AssistantQuestion[] = [];
  const changes: AssistantChange[] = [];
  const already: { name: string; next?: string }[] = [];
  for (const intent of INTENTS) {
    if (!intent.match.test(text)) continue;
    const module = modules.find((m) => m.id === intent.moduleId);
    if (!module) continue;
    const before = {
      enabled: state.get(module.id)?.enabled ?? false,
      config: state.get(module.id)?.config ?? {},
    };
    const built = intent.build({ ...ctxBase, current: before.config });
    if ("kind" in built && "text" in built) {
      questions.push(built as AssistantQuestion);
      continue;
    }
    const config = { ...before.config, ...(built as Record<string, unknown>) };
    if (before.enabled && same(config, before.config)) {
      already.push({
        name: moduleText(module, lang).name,
        next: intent.next?.[en ? 1 : 0],
      });
      continue;
    }
    const problems: { path: string; message: string }[] = [];
    try {
      check(module, config);
    } catch (e) {
      problems.push({
        path: "(settings)",
        message: e instanceof Error ? e.message : String(e),
      });
    }
    changes.push({
      id: `c${changes.length + 1}`,
      kind: "module",
      moduleId: module.id,
      moduleName: module.name,
      enabled: true,
      config,
      before,
      why: intent.why[en ? 1 : 0],
      problems,
    });
  }

  // What no module covers becomes a custom command to draft.
  // A /command starts a word: the slashes of a link (https://www…) are not one.
  const typed = /(?:^|[\s("'«])\/([a-z0-9_-]{2,32})\b/i.exec(text)?.[1];
  const builtIn = INTENTS.some((i) => i.match.test(text) && i.commands?.includes(typed?.toLowerCase() ?? ""));
  const slash = builtIn ? undefined : typed;
  if ((slash || (!builtIn && /comando|command/i.test(text))) && !questions.length) {
    const name = slash ? `/${slash}` : en ? "Custom command" : "Comando propio";
    changes.push({
      id: `c${changes.length + 1}`,
      kind: "command",
      name,
      prompt: text.trim(),
      why: en ? "no module does this" : "ningún módulo lo hace",
    });
  }

  if (questions.length) {
    return {
      reply: en
        ? "Before I propose anything I need one thing:"
        : "Antes de proponer nada necesito saber una cosa:",
      questions: questions.slice(0, 3),
      changes: [],
      attempts: 1,
    };
  }
  if (!changes.length) {
    // Already on: say which module does it and what to do there, not the generic prompt.
    const names = already.map((a) => `«${a.name}»`).join(", ");
    const steps = already.flatMap((a) => (a.next ? [a.next] : [])).join(" ");
    return {
      reply: already.length
        ? en
          ? `${names} ${already.length === 1 ? "is" : "are"} already on in this server. ${steps}`.trim()
          : `${names} ya ${already.length === 1 ? "está activo" : "están activos"} en este servidor. ${steps}`.trim()
        : en
          ? "Tell me what the server needs: greet new members, levels, tickets, block spam, logs, a custom /command…"
          : "Cuéntame qué necesita el servidor: saludar a los nuevos, niveles, tickets, frenar el spam, registros, un /comando propio…",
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
