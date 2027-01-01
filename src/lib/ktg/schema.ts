/**
 * A module's settings schema, made friendlier for SchemaForm: Discord ids become pickers when the
 * server's channels and roles are known, long texts get a textarea, and titles lose " id".
 */

import type { JsonSchema } from "tallao";

import type { DiscordRef } from "#lib/dc/types.ts";
import type { Locale } from "#lib/i18n.ts";

import { SETTING_HELP_ES, SETTING_HELP_HIDDEN } from "./setting-help.es.ts";
import { SETTING_HELP_PT } from "./setting-help.pt.ts";
import { SETTING_DEFAULTS_ES, SETTING_TITLES_ES } from "./setting-titles.es.ts";
import { SETTING_DEFAULTS_PT, SETTING_TITLES_PT } from "./setting-titles.pt.ts";

const SNOWFLAKE = /\\d\{15,20\}|\[0-9\]\{15,20\}/;
const isId = (s: JsonSchema | undefined) => !!s && s.type === "string" && !!s.pattern && SNOWFLAKE.test(s.pattern);

/**
 * Which list a field of ids picks from, by its name. A channel whose help suggests a voice channel
 * (a statistics counter: any channel can be renamed) picks from every channel, voice first.
 */
function kindOf(key: string, s?: JsonSchema): "channel" | "voice" | "role" | "category" | "any" | null {
  const k = key.toLowerCase();
  if (k.includes("role")) return "role";
  if (k.includes("category") || k.includes("parent")) return "category";
  if (k.includes("voice") || k.includes("hub") || k.includes("lobby")) return "voice";
  if (k.includes("channel")) return s?.description && /voice channel|canal de voz/i.test(s.description) ? "any" : "channel";
  return null;
}

/** Words the pickers use, in the panel's language. */
export interface PickerWords {
  /** Said after a voice channel's name, instead of an emoji as icon. */
  voice: string;
}

function options(kind: NonNullable<ReturnType<typeof kindOf>>, channels: DiscordRef[] | null, roles: DiscordRef[] | null, words: PickerWords) {
  // Roles an integration manages cannot be given by hand: they are left out of pickers.
  if (kind === "role") return roles?.filter((r) => !r.managed).map((r) => ({ const: r.id, title: `@${r.name}` })) ?? null;
  if (!channels) return null;
  const label = (c: DiscordRef) => (c.kind === "voice" || c.kind === "stage" ? `${c.name} (${words.voice})` : `#${c.name}`);
  if (kind === "any") {
    const spoken = (c: DiscordRef) => (c.kind === "voice" || c.kind === "stage" ? 0 : 1);
    return channels
      .filter((c) => c.kind !== "category")
      .sort((a, b) => spoken(a) - spoken(b))
      .map((c) => ({ const: c.id, title: label(c) }));
  }
  const want = kind === "voice" ? ["voice", "stage"] : kind === "category" ? ["category"] : ["text", "announcement", "forum", "media"];
  const list = channels.filter((c) => want.includes(c.kind ?? "text"));
  return (list.length ? list : channels).map((c) => ({ const: c.id, title: label(c) }));
}

/** Names for choices kon-dc stores as words, keyed by the setting's English title: [en, es, pt]. */
const CHOICES: Record<string, Record<string, [string, string, string]>> = {
  Kind: {
    rss: ["RSS", "RSS", "RSS"],
    youtube: ["YouTube", "YouTube", "YouTube"],
    reddit: ["Reddit", "Reddit", "Reddit"],
    bluesky: ["Bluesky", "Bluesky", "Bluesky"],
    twitch: ["Twitch (going live)", "Twitch (en vivo)", "Twitch (ao vivo)"],
    kick: ["Kick (going live)", "Kick (en vivo)", "Kick (ao vivo)"],
    steam: ["Steam (a game's news)", "Steam (noticias de un juego)", "Steam (notícias de um jogo)"],
    tiktok: ["TikTok", "TikTok", "TikTok"],
    x: ["X (Twitter)", "X (Twitter)", "X (Twitter)"],
    instagram: ["Instagram", "Instagram", "Instagram"],
  },
  "What it counts": {
    members: ["Members", "Miembros", "Membros"],
    humans: ["People (no bots)", "Personas (sin bots)", "Pessoas (sem bots)"],
    bots: ["Bots", "Bots", "Bots"],
    online: ["Online", "Conectados", "Online"],
    boosts: ["Boosts", "Boosts", "Impulsos"],
    role: ["Members of a role", "Miembros de un rol", "Membros de um cargo"],
    youtube: ["YouTube subscribers", "Suscriptores de YouTube", "Inscritos no YouTube"],
    bluesky: ["Bluesky followers", "Seguidores de Bluesky", "Seguidores no Bluesky"],
  },
  "Safe search": {
    strict: ["Strict", "Estricta", "Estrita"],
    moderate: ["Moderate", "Moderada", "Moderada"],
  },
  Answers: {
    name: ["When its name is said", "Cuando dicen su nombre", "Quando dizem o nome dele"],
    every: ["Every message in its channels", "Todos los mensajes de sus canales", "Todas as mensagens dos canais dele"],
  },
  "Condition": {
    "messages": ["Messages", "Mensajes", "Mensagens"],
    "voice-minutes": ["Voice minutes", "Minutos de voz", "Minutos de voz"],
    "level": ["Level", "Nivel", "Nível"],
    "coins": ["Coins", "Monedas", "Moedas"],
    "daily-streak": ["Daily streak", "Racha diaria", "Sequência diária"],
    "pet-level": ["Pet level", "Nivel de mascota", "Nível do mascote"],
  },
  "Announce unlocks": {
    "channel": ["In a channel", "En un canal", "Em um canal"],
    "dm": ["By DM", "Por mensaje directo", "Por mensagem direta"],
    "off": ["Off", "No avisar", "Não avisar"],
  },
  "A wrong number": {
    "reset": ["Start over", "Reiniciar la cuenta", "Reiniciar a contagem"],
    "warn": ["Warn only", "Solo avisar", "Só avisar"],
  },
  "Mode": {
    "normal": ["Normal", "Normal", "Normal"],
    "verify": ["Verify", "Verificar", "Verificar"],
    "drop": ["Drop", "Quitar", "Retirar"],
    "reversed": ["Reversed", "Invertido", "Invertido"],
    "unique": ["Unique", "Único", "Único"],
    "limit": ["Limit", "Límite", "Limite"],
    "temporary": ["Temporary", "Temporal", "Temporário"],
  },
  "Honeypot action": {
    "softban": ["Softban", "Softban", "Softban"],
    "ban": ["Ban", "Banear", "Banir"],
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "timeout": ["Timeout", "Aislar", "Castigo"],
  },
  "Do": {
    "timeout": ["Timeout", "Aislar", "Castigo"],
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "ban": ["Ban", "Banear", "Banir"],
  },
  "Who gets reaction XP": {
    "reactor": ["Who reacts", "Quien reacciona", "Quem reage"],
    "author": ["Who wrote the message", "Quien escribió el mensaje", "Quem escreveu a mensagem"],
  },
  "Style": {
    "buttons": ["Buttons", "Botones", "Botões"],
    "select": ["Menu", "Menú", "Menu"],
  },
  "Punishment": {
    "strip": ["Take the roles", "Quitar los roles", "Tirar os cargos"],
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "ban": ["Ban", "Banear", "Banir"],
  },
  "Join gate action": {
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "ban": ["Ban", "Banear", "Banir"],
    "quarantine": ["Quarantine", "Cuarentena", "Quarentena"],
  },
  "Weekly post day": {
    "mon": ["Monday", "Lunes", "Segunda-feira"],
    "tue": ["Tuesday", "Martes", "Terça-feira"],
    "wed": ["Wednesday", "Miércoles", "Quarta-feira"],
    "thu": ["Thursday", "Jueves", "Quinta-feira"],
    "fri": ["Friday", "Viernes", "Sexta-feira"],
    "sat": ["Saturday", "Sábado", "Sábado"],
    "sun": ["Sunday", "Domingo", "Domingo"],
  },
  "Weekly ranking by": {
    "messages": ["Messages", "Mensajes", "Mensagens"],
    "voice": ["Voice minutes", "Minutos de voz", "Minutos de voz"],
  },
  "Match": {
    "exact": ["Exactly", "Exacto", "Exata"],
    "contains": ["Contains", "Contiene", "Contém"],
    "starts_with": ["Starts with", "Empieza por", "Começa com"],
    "word": ["As a word", "Como palabra", "Como palavra"],
  },
  "Staff permission": {
    "administrator": ["Administrator", "Administrador", "Administrador"],
    "manage_channels": ["Manage Channels", "Gestionar canales", "Gerenciar canais"],
    "manage_guild": ["Manage Server", "Gestionar servidor", "Gerenciar servidor"],
    "manage_messages": ["Manage Messages", "Gestionar mensajes", "Gerenciar mensagens"],
    "manage_nicknames": ["Manage Nicknames", "Gestionar apodos", "Gerenciar apelidos"],
    "manage_roles": ["Manage Roles", "Gestionar roles", "Gerenciar cargos"],
    "manage_expressions": ["Manage Expressions", "Gestionar expresiones", "Gerenciar expressões"],
    "manage_events": ["Manage Events", "Gestionar eventos", "Gerenciar eventos"],
    "manage_threads": ["Manage Threads", "Gestionar hilos", "Gerenciar tópicos"],
    "kick_members": ["Kick Members", "Expulsar miembros", "Expulsar membros"],
    "ban_members": ["Ban Members", "Banear miembros", "Banir membros"],
    "moderate_members": ["Timeout Members", "Aislar miembros", "Castigar membros"],
  },
  "Remembers per": {
    "member": ["Member", "Miembro", "Membro"],
    "channel": ["Channel", "Canal", "Canal"],
  },
  "What happens to who joins during panic": {
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "quarantine": ["Quarantine", "Cuarentena", "Quarentena"],
  },
  "What happens to suspicious joiners in a raid": {
    "quarantine": ["Quarantine", "Cuarentena", "Quarentena"],
    "kick": ["Kick", "Expulsar", "Expulsar"],
    "ban": ["Ban", "Banear", "Banir"],
  },
};

/** The override tables of each language the server does not write in: English needs none. */
const OVERRIDES: Record<Locale, { titles: Record<string, string>; help: Record<string, string>; defaults: Record<string, string> } | null> = {
  en: null,
  es: { titles: SETTING_TITLES_ES, help: SETTING_HELP_ES, defaults: SETTING_DEFAULTS_ES },
  pt: { titles: SETTING_TITLES_PT, help: SETTING_HELP_PT, defaults: SETTING_DEFAULTS_PT },
};
/** Where each language sits in a `CHOICES` pair. */
const CHOICE_AT: Record<Locale, 0 | 1 | 2> = { en: 0, es: 1, pt: 2 };

const title = (s: JsonSchema, key: string) => (s.title ?? key).replace(/\s+ids?$/i, "").replace(/\bid\b\s*$/i, "").trim() || s.title;

/**
 * The settings' names and help texts in the panel's language: kon-dc writes them in English. A
 * text with no translation stays as it is.
 */
export function localizeTitles(schema: JsonSchema, locale: Locale): JsonSchema {
  const own = OVERRIDES[locale];
  const at = CHOICE_AT[locale];
  const walk = (s: JsonSchema): JsonSchema => {
    const out: JsonSchema = { ...s };
    // A choice whose values are words (members, strict…) gets names a person reads.
    const names = s.title ? CHOICES[s.title] : undefined;
    if (names && Array.isArray(s.enum) && !s.oneOf) out.oneOf = s.enum.map((v) => ({ const: v, title: names[String(v)]?.[at] ?? String(v) }));
    // A help text that only repeats the title is not shown, in any language.
    if (s.description && SETTING_HELP_HIDDEN.has(s.description)) delete out.description;
    if (!own) {
      if (s.properties) out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, walk(v)]));
      if (s.items && !Array.isArray(s.items)) out.items = walk(s.items);
      return out;
    }
    // A default message is the text the form starts with and saves: in the panel's language.
    if (typeof s.default === "string" && own.defaults[s.default]) out.default = own.defaults[s.default];
    if (s.title && own.titles[s.title]) out.title = own.titles[s.title];
    if (s.description && own.help[s.description]) out.description = own.help[s.description];
    if (s.properties) out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, walk(v)]));
    if (s.items && !Array.isArray(s.items)) out.items = walk(s.items);
    return out;
  };
  return walk(schema);
}

export function dress(schema: JsonSchema, channels: DiscordRef[] | null, roles: DiscordRef[] | null, key = "", words: PickerWords = { voice: "voz" }): JsonSchema {
  const s: JsonSchema = { ...schema };
  if (s.type === "object" && s.properties) {
    s.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, dress(v, channels, roles, k, words)]));
    return s;
  }
  const kind = kindOf(key, s);
  if (isId(s) && kind) {
    const oneOf = options(kind, channels, roles, words);
    if (oneOf) {
      const { pattern: _p, ...rest } = s;
      return { ...rest, title: title(s, key), oneOf, enum: oneOf.map((o) => o.const) };
    }
  }
  if (s.type === "array" && s.items) {
    if (isId(s.items) && kind) {
      const oneOf = options(kind, channels, roles, words);
      if (oneOf) {
        const { pattern: _p, ...items } = s.items;
        return { ...s, title: title(s, key), items: { ...items, oneOf, enum: oneOf.map((o) => o.const) } };
      }
    }
    return { ...s, items: dress(s.items, channels, roles, key, words) };
  }
  if (s.type === "string" && !s.enum && !s.oneOf && (s.maxLength ?? 0) >= 500) return { ...s, "x-widget": "textarea" };
  return s;
}

/** Text settings that are messages the bot sends: they get a preview. */
export function messageFields(schema: JsonSchema): { key: string; title: string; channelKey: string | null }[] {
  const props = schema.properties ?? {};
  const keys = Object.keys(props);
  return keys
    .filter((k) => props[k].type === "string" && (props[k].maxLength ?? 0) >= 500 && /message|content|text|reply|greeting|dm/i.test(k))
    .map((k) => {
      // The channel it goes to: the closest *channel* setting before it, or the first one.
      const i = keys.indexOf(k);
      const before = keys.slice(0, i).reverse().find((x) => /channel/i.test(x));
      const prefix = k.replace(/message|content|text$/i, "");
      const same = keys.find((x) => /channel/i.test(x) && prefix && x.toLowerCase().startsWith(prefix.toLowerCase()));
      return { key: k, title: props[k].title ?? k, channelKey: same ?? before ?? keys.find((x) => /channel/i.test(x)) ?? null };
    });
}
