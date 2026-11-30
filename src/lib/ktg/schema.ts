/**
 * A module's settings schema, made friendlier for SchemaForm: Discord ids become pickers when the
 * server's channels and roles are known, long texts get a textarea, and titles lose " id".
 */

import type { JsonSchema } from "tallao";

import type { DiscordRef } from "#lib/dc/types.ts";

import { SETTING_HELP_ES } from "./setting-help.es.ts";
import { SETTING_TITLES_ES } from "./setting-titles.es.ts";

const SNOWFLAKE = /\\d\{15,20\}|\[0-9\]\{15,20\}/;
const isId = (s: JsonSchema | undefined) => !!s && s.type === "string" && !!s.pattern && SNOWFLAKE.test(s.pattern);

/** Which list a field of ids picks from, by its name. */
function kindOf(key: string): "channel" | "voice" | "role" | "category" | null {
  const k = key.toLowerCase();
  if (k.includes("role")) return "role";
  if (k.includes("category") || k.includes("parent")) return "category";
  if (k.includes("voice") || k.includes("hub") || k.includes("lobby")) return "voice";
  if (k.includes("channel")) return "channel";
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
  const want = kind === "voice" ? ["voice", "stage"] : kind === "category" ? ["category"] : ["text", "announcement", "forum", "media"];
  const list = channels.filter((c) => want.includes(c.kind ?? "text"));
  return (list.length ? list : channels).map((c) => ({ const: c.id, title: c.kind === "voice" || c.kind === "stage" ? `${c.name} (${words.voice})` : `#${c.name}` }));
}

const title = (s: JsonSchema, key: string) => (s.title ?? key).replace(/\s+ids?$/i, "").replace(/\bid\b\s*$/i, "").trim() || s.title;

/**
 * The settings' names and help texts in the panel's language: kon-dc writes them in English. A
 * text with no translation stays as it is.
 */
export function localizeTitles(schema: JsonSchema, locale: "es" | "en"): JsonSchema {
  if (locale !== "es") return schema;
  const walk = (s: JsonSchema): JsonSchema => {
    const out: JsonSchema = { ...s };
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
  const kind = kindOf(key);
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
