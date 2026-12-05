/**
 * A module's settings schema, made friendlier for SchemaForm: Discord ids become pickers when the
 * server's channels and roles are known, long texts get a textarea, and titles lose " id".
 */

import type { JsonSchema } from "tallao";

import type { DiscordRef } from "#lib/dc/types.ts";

import { SETTING_HELP_ES, SETTING_HELP_HIDDEN } from "./setting-help.es.ts";
import { SETTING_DEFAULTS_ES, SETTING_TITLES_ES } from "./setting-titles.es.ts";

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

/** Names for choices kon-dc stores as words, keyed by the setting's English title: [en, es]. */
const CHOICES: Record<string, Record<string, [string, string]>> = {
  Kind: {
    rss: ["RSS", "RSS"],
    youtube: ["YouTube", "YouTube"],
    reddit: ["Reddit", "Reddit"],
    bluesky: ["Bluesky", "Bluesky"],
    twitch: ["Twitch (going live)", "Twitch (en vivo)"],
    kick: ["Kick (going live)", "Kick (en vivo)"],
    steam: ["Steam (a game's news)", "Steam (noticias de un juego)"],
    tiktok: ["TikTok", "TikTok"],
    x: ["X (Twitter)", "X (Twitter)"],
    instagram: ["Instagram", "Instagram"],
  },
  "What it counts": {
    members: ["Members", "Miembros"],
    humans: ["People (no bots)", "Personas (sin bots)"],
    bots: ["Bots", "Bots"],
    online: ["Online", "Conectados"],
    boosts: ["Boosts", "Boosts"],
    role: ["Members of a role", "Miembros de un rol"],
    youtube: ["YouTube subscribers", "Suscriptores de YouTube"],
    bluesky: ["Bluesky followers", "Seguidores de Bluesky"],
  },
  "Safe search": {
    strict: ["Strict", "Estricta"],
    moderate: ["Moderate", "Moderada"],
  },
  Answers: {
    name: ["When its name is said", "Cuando dicen su nombre"],
    every: ["Every message in its channels", "Todos los mensajes de sus canales"],
  },
  "Condition": {
    "messages": ["Messages", "Mensajes"],
    "voice-minutes": ["Voice minutes", "Minutos de voz"],
    "level": ["Level", "Nivel"],
    "coins": ["Coins", "Monedas"],
    "daily-streak": ["Daily streak", "Racha diaria"],
    "pet-level": ["Pet level", "Nivel de mascota"],
  },
  "Announce unlocks": {
    "channel": ["In a channel", "En un canal"],
    "dm": ["By DM", "Por mensaje directo"],
    "off": ["Off", "No avisar"],
  },
  "A wrong number": {
    "reset": ["Start over", "Reiniciar la cuenta"],
    "warn": ["Warn only", "Solo avisar"],
  },
  "Mode": {
    "normal": ["Normal", "Normal"],
    "verify": ["Verify", "Verificar"],
    "drop": ["Drop", "Quitar"],
    "reversed": ["Reversed", "Invertido"],
    "unique": ["Unique", "Único"],
    "limit": ["Limit", "Límite"],
    "temporary": ["Temporary", "Temporal"],
  },
  "Honeypot action": {
    "softban": ["Softban", "Softban"],
    "ban": ["Ban", "Banear"],
    "kick": ["Kick", "Expulsar"],
    "timeout": ["Timeout", "Aislar"],
  },
  "Do": {
    "timeout": ["Timeout", "Aislar"],
    "kick": ["Kick", "Expulsar"],
    "ban": ["Ban", "Banear"],
  },
  "Who gets reaction XP": {
    "reactor": ["Who reacts", "Quien reacciona"],
    "author": ["Who wrote the message", "Quien escribió el mensaje"],
  },
  "Style": {
    "buttons": ["Buttons", "Botones"],
    "select": ["Menu", "Menú"],
  },
  "Punishment": {
    "strip": ["Take the roles", "Quitar los roles"],
    "kick": ["Kick", "Expulsar"],
    "ban": ["Ban", "Banear"],
  },
  "Join gate action": {
    "kick": ["Kick", "Expulsar"],
    "ban": ["Ban", "Banear"],
    "quarantine": ["Quarantine", "Cuarentena"],
  },
  "Weekly post day": {
    "mon": ["Monday", "Lunes"],
    "tue": ["Tuesday", "Martes"],
    "wed": ["Wednesday", "Miércoles"],
    "thu": ["Thursday", "Jueves"],
    "fri": ["Friday", "Viernes"],
    "sat": ["Saturday", "Sábado"],
    "sun": ["Sunday", "Domingo"],
  },
  "Weekly ranking by": {
    "messages": ["Messages", "Mensajes"],
    "voice": ["Voice minutes", "Minutos de voz"],
  },
  "Match": {
    "exact": ["Exactly", "Exacto"],
    "contains": ["Contains", "Contiene"],
    "starts_with": ["Starts with", "Empieza por"],
    "word": ["As a word", "Como palabra"],
  },
  "Staff permission": {
    "administrator": ["Administrator", "Administrador"],
    "manage_channels": ["Manage Channels", "Gestionar canales"],
    "manage_guild": ["Manage Server", "Gestionar servidor"],
    "manage_messages": ["Manage Messages", "Gestionar mensajes"],
    "manage_nicknames": ["Manage Nicknames", "Gestionar apodos"],
    "manage_roles": ["Manage Roles", "Gestionar roles"],
    "manage_expressions": ["Manage Expressions", "Gestionar expresiones"],
    "manage_events": ["Manage Events", "Gestionar eventos"],
    "manage_threads": ["Manage Threads", "Gestionar hilos"],
    "kick_members": ["Kick Members", "Expulsar miembros"],
    "ban_members": ["Ban Members", "Banear miembros"],
    "moderate_members": ["Timeout Members", "Aislar miembros"],
  },
  "Remembers per": {
    "member": ["Member", "Miembro"],
    "channel": ["Channel", "Canal"],
  },
  "What happens to who joins during panic": {
    "kick": ["Kick", "Expulsar"],
    "quarantine": ["Quarantine", "Cuarentena"],
  },
  "What happens to suspicious joiners in a raid": {
    "quarantine": ["Quarantine", "Cuarentena"],
    "kick": ["Kick", "Expulsar"],
    "ban": ["Ban", "Banear"],
  },
};

const title = (s: JsonSchema, key: string) => (s.title ?? key).replace(/\s+ids?$/i, "").replace(/\bid\b\s*$/i, "").trim() || s.title;

/**
 * The settings' names and help texts in the panel's language: kon-dc writes them in English. A
 * text with no translation stays as it is.
 */
export function localizeTitles(schema: JsonSchema, locale: "es" | "en"): JsonSchema {
  const es = locale === "es";
  const walk = (s: JsonSchema): JsonSchema => {
    const out: JsonSchema = { ...s };
    // A choice whose values are words (members, strict…) gets names a person reads.
    const names = s.title ? CHOICES[s.title] : undefined;
    if (names && Array.isArray(s.enum) && !s.oneOf) out.oneOf = s.enum.map((v) => ({ const: v, title: names[String(v)]?.[es ? 1 : 0] ?? String(v) }));
    // A help text that only repeats the title is not shown, in either language.
    if (s.description && SETTING_HELP_HIDDEN.has(s.description)) delete out.description;
    if (!es) {
      if (s.properties) out.properties = Object.fromEntries(Object.entries(s.properties).map(([k, v]) => [k, walk(v)]));
      if (s.items && !Array.isArray(s.items)) out.items = walk(s.items);
      return out;
    }
    // A default message is the text the form starts with and saves: in Spanish, the Spanish one.
    if (typeof s.default === "string" && SETTING_DEFAULTS_ES[s.default]) out.default = SETTING_DEFAULTS_ES[s.default];
    if (s.title && SETTING_TITLES_ES[s.title]) out.title = SETTING_TITLES_ES[s.title];
    if (s.description && SETTING_HELP_ES[s.description]) out.description = SETTING_HELP_ES[s.description];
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
