/**
 * How KTG Bot shows kon-dc's modules to the person building a bot: in seven groups by what they
 * are for, with Spanish words (the server's are English), and what each needs from Discord.
 */

import type { IconName } from "tallao";

import type { ModuleInfo } from "#lib/dc/types.ts";

export type GroupId = "welcome" | "levels" | "moderation" | "community" | "chat" | "fun" | "automation";

export const GROUPS: { id: GroupId; icon: IconName; modules: string[] }[] = [
  { id: "welcome", icon: "user", modules: ["welcome", "autorole", "role-menus", "reaction-roles", "sticky-roles", "temp-roles", "voice-roles", "ranks", "role-tools", "linked-roles"] },
  { id: "levels", icon: "coin", modules: ["leveling", "economy", "items", "profile", "achievements", "invites", "stats", "quests", "mail"] },
  { id: "moderation", icon: "shield", modules: ["moderation", "automod", "security", "logs", "auto-purge", "text-filters", "channel-rules", "nicknames", "reports", "guard", "security-plus", "ai-moderation", "appeals"] },
  { id: "community", icon: "message", modules: ["tickets", "giveaways", "suggestions", "polls", "birthdays", "starboard", "stat-channels", "member-page", "events", "boosts", "forms", "ai-helpdesk"] },
  { id: "chat", icon: "text", modules: ["tags", "embeds", "autoresponder", "sticky", "afk", "highlights", "characters", "ai-characters", "info", "snipe", "channel-tools", "ai-persona"] },
  { id: "fun", icon: "sparkle", modules: ["games", "pets", "housing", "counting", "fishing", "imagine"] },
  { id: "automation", icon: "bolt", modules: ["feeds", "announcements", "scheduled-messages", "reminders", "temp-voice", "ai", "search", "ai-commands"] },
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
  feeds: ["Alertas sociales", "Publica lo nuevo de YouTube, TikTok, X, Instagram, Reddit, Bluesky, RSS y noticias de juegos de Steam, y avisa cuando alguien sale en vivo en Twitch o Kick."],
  "stat-channels": ["Canales de estadísticas", "Canales que muestran en su nombre los miembros, los conectados, los boosts, un rol o los seguidores de YouTube y Bluesky."],
  search: ["Búsqueda", "/search busca en la web y /youtube encuentra videos sin salir de Discord."],
  "ai-characters": ["Personajes con IA", "Personajes con nombre, avatar y personalidad que conversan en sus canales."],
  announcements: ["Avisos de Kitsuden", "Cuando pasa algo en Kitsuden (un post, un partido), publícalo en un canal."],
  "scheduled-messages": ["Mensajes programados", "Mensajes cada N minutos o a una hora del día."],
  reminders: ["Recordatorios", "/remind por DM o en el canal."],
  "temp-voice": ["Salas de voz temporales", "Entras a un canal y te crea tu propia sala; /voice para renombrar o limitar."],
  ai: ["Preguntas a la IA", "/ask responde con un agente de Kitsuden (sin herramientas)."],
  "boosts": ["Mensajes de boost", "Agradece a quien mejora el servidor: un mensaje en un canal, un rol y monedas, una vez por boost."],
  "ranks": ["Rangos a elegir", "/ranks list | join | leave: roles que cada miembro toma y deja por su cuenta, si quieres de uno en uno."],
  "role-tools": ["Roles en masa", "Para el staff: /roleall da o quita un rol a todos, solo a personas o solo a bots (si quieres, solo a quien tiene otro rol), por tandas; /roleall status y cancel."],
  "events": ["Eventos", "/event create: una tarjeta de inscripción con Voy, Quizás y No voy, cupo con lista de espera, rol para asistentes, recordatorios, eventos que se repiten y archivo de calendario."],
  "text-filters": ["Filtros de texto", "Filtros de mensajes: mayúsculas, spam de emojis, texto repetido, zalgo, spam de líneas, enlaces de estafa y sitios bloqueados, con avisos, registro y un canal de incidencias."],
  "channel-rules": ["Reglas de canal", "Canales solo de imágenes, mensajes que se borran a los N segundos y un canal trampa que atrapa bots de spam."],
  "nicknames": ["Apodos", "Quita los símbolos del principio y limpia los nombres al entrar o al cambiarlos; /dehoist repasa a todos los miembros."],
  "info": ["Información", "/whois /serverinfo /avatar /roleinfo /channelinfo y un menú «Info del usuario»: datos en embeds, para todos."],
  "snipe": ["Snipe", "/snipe y /editsnipe: el último mensaje borrado y la última edición de un canal, guardados unos minutos. Lee el texto de los mensajes."],
  "reports": ["Reportes", "/report y un menú «Reportar mensaje»: los reportes llegan a un canal del staff con botones para resolver, descartar, aislar 1 h o borrar el mensaje."],
  "channel-tools": ["Herramientas de canal", "Para el staff: /clone copia un canal (tipo, categoría y permisos) y /stealemoji trae un emoji de otro servidor."],
  "fishing": ["Pesca", "/fish: pesca desde basura hasta peces legendarios, véndelos por monedas y compra mejores cañas para mejores probabilidades."],
  "quests": ["Misiones diarias", "Tres misiones al día para cada miembro (mensajes, minutos de voz, peces): /quests show y /quests claim dan monedas y XP, con un extra por completarlas todas."],
  "mail": ["Correo", "/mail send manda un ítem con una nota; espera en el buzón de quien lo recibe hasta que lo reclama, o vuelve a quien lo mandó a los pocos días."],
  "ai-commands": ["Comandos con IA", "Comandos que describes con palabras: la IA responde cada uso siguiendo tus instrucciones."],
  "ai-helpdesk": ["Mesa de ayuda con IA", "Un panel «Pedir ayuda»: un hilo privado donde la IA responde con tu texto de referencia, etiqueta una categoría y llama al staff si se lo piden."],
  "ai-moderation": ["Moderación con IA", "Lee los mensajes y los juzga según tus reglas y su contexto: actúa sola cuando está segura y pregunta al staff cuando no. Guarda cada caso."],
  "ai-persona": ["Personaje con IA", "Un personaje con nombre y personalidad que conversa cuando lo mencionan, con ciertas palabras o en sus canales, y recuerda a cada miembro."],
  "appeals": ["Apelaciones de baneo", "Una página donde los baneados apelan; el staff acepta (se quita el baneo) o rechaza en un canal, y a la persona se le avisa por mensaje directo."],
  "forms": ["Formularios web", "Formularios en una página web (entrar al staff, inscripciones): los miembros entran con Discord y responden; el staff acepta, dando un rol, o rechaza en un canal."],
  "guard": ["Guardia", "Calor por miembro que se enfría solo (aislamientos, quitar roles a quien ataca, pánico automático), modo pánico, un código de rescate de un uso y barridos de miembros por nombre o fecha."],
  "imagine": ["Imágenes con IA", "/imagine dibuja una imagen a partir de un texto, con un número diario por servidor; lo adulto solo en canales NSFW."],
  "linked-roles": ["Roles vinculados", "Los roles vinculados de Discord con los datos de este servidor: un rol puede pedir un nivel, XP, monedas, mensajes o días en el servidor."],
  "security-plus": ["Seguridad Plus", "Copias diarias y restauración, cuarentena que devuelve los roles, detección de raids con cierre automático, reversión tras un nuke, bloqueo por categorías y una pregunta de verificación."],
};

/** English names that replace kon-dc's own where it speaks in its internal words ("kon"). */
const EN: Record<string, [string, string]> = {
  announcements: ["Kitsuden announcements", "When something happens in Kitsuden (a post, a match), post it in a channel."],
  "text-filters": ["Text filters", "Message filters: capitals, emoji spam, repeated text, zalgo, line spam, scam links and blocked sites, with strikes, a log and a drama channel."],
  "ranks": ["Self-assignable ranks", "/ranks list | join | leave: roles members take and leave themselves, optionally one at a time."],
};

export function moduleText(m: Pick<ModuleInfo, "id" | "name" | "description">, locale: "en" | "es") {
  const own = (locale === "es" ? ES : EN)[m.id];
  return { name: own?.[0] ?? m.name, description: own?.[1] ?? m.description };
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

/**
 * The paid modules a server's plan must include (kon-dc-ee's PLAN_FEATURES): Plus has Security
 * Plus (the guard with it) and AI pictures (5 a day, Pro 25); Pro adds the AI modules. Ban appeals,
 * web forms and linked roles have no per-server plan.
 */
const EE_PLAN: Record<string, "plus" | "pro"> = {
  guard: "plus",
  "security-plus": "plus",
  imagine: "plus",
  "ai-commands": "pro",
  "ai-helpdesk": "pro",
  "ai-moderation": "pro",
  "ai-persona": "pro",
};
export const eePlanOf = (id: string): "plus" | "pro" | null => EE_PLAN[id] ?? null;

/** Paid modules with a live screen above their settings (EePanels). */
export const EE_PANELS = new Set(["guard", "appeals", "forms", "imagine", "linked-roles", "security-plus"]);
