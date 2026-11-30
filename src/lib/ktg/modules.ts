/**
 * How KTG Bot shows kon-dc's modules to the person building a bot: in seven groups by what they
 * are for, with Spanish words (the server's are English), and what each needs from Discord.
 */

import type { IconName } from "tallao";

import type { ModuleInfo } from "#lib/dc/types.ts";

export type GroupId = "welcome" | "levels" | "moderation" | "community" | "chat" | "fun" | "automation";

export const GROUPS: { id: GroupId; icon: IconName; modules: string[] }[] = [
  { id: "welcome", icon: "user", modules: ["welcome", "autorole", "role-menus", "reaction-roles", "sticky-roles", "temp-roles", "voice-roles"] },
  { id: "levels", icon: "coin", modules: ["leveling", "economy", "items", "profile", "achievements", "invites", "stats"] },
  { id: "moderation", icon: "shield", modules: ["moderation", "automod", "security", "logs", "auto-purge"] },
  { id: "community", icon: "message", modules: ["tickets", "giveaways", "suggestions", "polls", "birthdays", "starboard", "member-page"] },
  { id: "chat", icon: "text", modules: ["tags", "embeds", "autoresponder", "sticky", "afk", "highlights", "characters"] },
  { id: "fun", icon: "sparkle", modules: ["games", "pets", "housing", "counting"] },
  { id: "automation", icon: "bolt", modules: ["feeds", "announcements", "scheduled-messages", "reminders", "temp-voice", "ai"] },
];

/** What a new server usually wants first. */
export const STARTERS = ["welcome", "role-menus", "leveling", "moderation", "tickets", "economy", "logs", "automod", "giveaways", "feeds", "reaction-roles", "stats"];

const GROUP_OF = new Map(GROUPS.flatMap((g) => g.modules.map((m) => [m, g.id] as const)));
export const groupOf = (id: string): GroupId | "custom" => (id.startsWith("blueprint-") ? "custom" : (GROUP_OF.get(id) ?? "automation"));
export const iconOf = (id: string): IconName => (id.startsWith("blueprint-") ? "slash" : (GROUPS.find((g) => g.id === GROUP_OF.get(id))?.icon ?? "bolt"));

/** Spanish names and one-line descriptions; English comes from the server. */
const ES: Record<string, [string, string]> = {
  welcome: ["Bienvenida", "Saluda a quien entra (en un canal y, si quieres, por DM) y despide a quien se va."],
  autorole: ["Rol automático", "Da roles a todos los que entran al servidor."],
  "role-menus": ["Menús de roles", "Paneles con botones o un menú para que cada uno elija sus roles."],
  "reaction-roles": ["Roles por reacción", "Reaccionar a un mensaje da un rol; quitar la reacción lo quita."],
  "sticky-roles": ["Roles persistentes", "Guarda los roles de quien se va y se los devuelve si vuelve."],
  "temp-roles": ["Roles temporales", "Roles que se quitan solos pasado un tiempo, incluso tras un reinicio."],
  "voice-roles": ["Roles de voz", "Un rol mientras alguien está en un canal de voz."],
  leveling: ["Niveles", "XP por mensajes y minutos de voz, avisos de subida, roles por nivel y /rank con tarjeta."],
  economy: ["Economía", "Monedas con /daily, /work, /pay, una tienda y un ranking."],
  items: ["Ítems", "La tienda del catálogo: comprar, usar, equipar, regalar, vender e intercambiar."],
  profile: ["Perfil", "Una tarjeta /profile que sigue al miembro entre servidores, con reputación y créditos."],
  achievements: ["Logros", "Metas de mensajes, voz, nivel o rachas que se desbloquean con premios."],
  invites: ["Invitaciones", "Quién invitó a quién, ranking de invitaciones y premios por invitar."],
  stats: ["Estadísticas", "/stats y /top por día, semana o mes, y un ranking semanal con premios."],
  moderation: ["Moderación", "/warn, /timeout, /kick, /ban, /purge, casos, canal de registro y castigos automáticos."],
  automod: ["AutoMod", "Las reglas de AutoMod de Discord: palabras, invitaciones, enlaces, menciones masivas y spam."],
  security: ["Seguridad", "Anti-nuke, filtro de entrada, modo raid, captcha con imagen y /lockdown."],
  logs: ["Registros", "Entradas, salidas, baneos, ediciones y mensajes borrados en un canal."],
  "auto-purge": ["Limpieza automática", "Vacía canales cada cierto tiempo y conserva los fijados."],
  tickets: ["Tickets", "Un panel que abre un hilo privado por miembro, con transcripción al cerrar."],
  giveaways: ["Sorteos", "/giveaway con botón de participar, contador en vivo y ganadores justos."],
  suggestions: ["Sugerencias", "/suggest publica una tarjeta con votos y un hilo para debatir."],
  polls: ["Encuestas", "/poll con las encuestas nativas de Discord."],
  birthdays: ["Cumpleaños", "Felicita, da un rol por el día y monedas de regalo."],
  starboard: ["Starboard", "Los mensajes con N estrellas se repostean en un canal destacado."],
  "member-page": ["Página de miembros", "Una web del servidor: rankings, tienda y estadísticas, con login de Discord."],
  tags: ["Tags", "/tag publica un texto guardado; el staff los crea con un formulario."],
  embeds: ["Embeds", "El staff publica y edita embeds desde un formulario."],
  autoresponder: ["Respuestas automáticas", "Si un mensaje dice X, el bot responde Y o reacciona."],
  sticky: ["Mensaje fijo abajo", "Un mensaje que siempre queda al final de un canal."],
  afk: ["AFK", "/afk avisa a quien te menciona desde cuándo no estás."],
  highlights: ["Alertas de palabras", "Un DM cuando alguien dice una palabra que sigues."],
  characters: ["Personajes", "Habla como un personaje con su propio nombre y avatar, estilo Tupperbox."],
  games: ["Juegos", "Coinflip, dados, piedra-papel-tijera, blackjack y tragamonedas, por diversión o monedas."],
  pets: ["Mascotas", "Adopta, alimenta y pasea una mascota que sube de nivel."],
  housing: ["Casas", "Habitaciones compradas con monedas y amuebladas con ítems."],
  counting: ["Canal de conteo", "Contar de uno en uno sin repetir; un error reinicia la cuenta."],
  feeds: ["Feeds", "Publica lo nuevo de RSS, YouTube, Reddit, Bluesky y cuando alguien sale en vivo en Twitch."],
  announcements: ["Avisos de otros kons", "Cuando pasa algo en Kitsuden (un post, un partido), publícalo en un canal."],
  "scheduled-messages": ["Mensajes programados", "Mensajes cada N minutos o a una hora del día."],
  reminders: ["Recordatorios", "/remind por DM o en el canal."],
  "temp-voice": ["Salas de voz temporales", "Entras a un canal y te crea tu propia sala; /voice para renombrar o limitar."],
  ai: ["Preguntas a la IA", "/ask responde con un agente de Kitsuden (sin herramientas)."],
};

export function moduleText(m: Pick<ModuleInfo, "id" | "name" | "description">, locale: "en" | "es") {
  const es = locale === "es" ? ES[m.id] : undefined;
  return { name: es?.[0] ?? m.name, description: es?.[1] ?? m.description };
}

/** Privileged gateway intents: switched on by hand in the Developer Portal. */
export const PRIVILEGED = [
  { bit: 1 << 1, key: "members" },
  { bit: 1 << 8, key: "presence" },
  { bit: 1 << 15, key: "content" },
] as const;

export const privilegedOf = (intents: number) => PRIVILEGED.filter((p) => (intents & p.bit) !== 0).map((p) => p.key);

/** Required settings the module still lacks: it cannot be switched on until they are filled. */
export function missingRequired(m: Pick<ModuleInfo, "configSchema"> & { config: Record<string, unknown> }): string[] {
  const schema = m.configSchema as { required?: string[] };
  return (schema.required ?? []).filter((k) => {
    const v = m.config[k];
    return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
  });
}

/** Whether the module has any setting at all. */
export const hasSettings = (m: Pick<ModuleInfo, "configSchema">) => Object.keys((m.configSchema as { properties?: object }).properties ?? {}).length > 0;
