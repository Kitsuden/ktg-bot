/**
 * How KTG Bot shows kon-dc's modules to the person building a bot: in seven groups by what they
 * are for, with Spanish and Portuguese words (the server's are English), and what each needs from Discord.
 */

import type { IconName } from "tallao";

import type { ModuleInfo } from "#lib/dc/types.ts";
import type { Locale } from "#lib/i18n.ts";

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

/** Portuguese (Brazil) names and one-line descriptions, with Discord's own words (cargo, castigo, tópico). */
const PT: Record<string, [string, string]> = {
  welcome: ["Boas-vindas", "Recebe quem entra (em um canal e, se você quiser, por mensagem direta) e se despede de quem sai."],
  autorole: ["Cargo automático", "Dá cargos a todos que entram no servidor."],
  "role-menus": ["Menus de cargos", "Painéis com botões ou um menu para cada um escolher seus cargos."],
  "reaction-roles": ["Cargos por reação", "Reagir a uma mensagem dá um cargo; tirar a reação tira o cargo."],
  "sticky-roles": ["Cargos persistentes", "Guarda os cargos de quem sai e os devolve se a pessoa voltar."],
  "temp-roles": ["Cargos temporários", "Cargos que saem sozinhos depois de um tempo, mesmo após um reinício."],
  "voice-roles": ["Cargos de voz", "Um cargo enquanto alguém está em um canal de voz."],
  leveling: ["Níveis", "XP por mensagens e minutos de voz, avisos de subida, cargos por nível e /rank com cartão."],
  economy: ["Economia", "Moedas com /daily, /work, /pay, uma loja e um ranking."],
  items: ["Itens", "A loja do catálogo: comprar, usar, equipar, presentear, vender e trocar."],
  profile: ["Perfil", "Um cartão /profile que acompanha o membro entre servidores, com reputação e créditos."],
  achievements: ["Conquistas", "Metas de mensagens, voz, nível ou sequências que se desbloqueiam com prêmios."],
  invites: ["Convites", "Quem convidou quem, ranking de convites e prêmios por convidar."],
  stats: ["Estatísticas", "/stats e /top por dia, semana ou mês, e um ranking semanal com prêmios."],
  moderation: ["Moderação", "/warn, /timeout, /kick, /ban, /purge, casos, canal de registro e punições automáticas."],
  automod: ["AutoMod", "As regras do AutoMod do Discord: palavras, convites, links, menções em massa e spam."],
  security: ["Segurança", "Anti-nuke, filtro de entrada, modo raid, captcha com imagem e /lockdown."],
  logs: ["Registros", "Entradas, saídas, banimentos, edições e mensagens apagadas em um canal."],
  "auto-purge": ["Limpeza automática", "Esvazia canais de tempos em tempos e mantém as mensagens fixadas."],
  tickets: ["Tickets", "Um painel que abre um tópico privado por membro, com transcrição ao fechar."],
  giveaways: ["Sorteios", "/giveaway com botão de participar, contador ao vivo e ganhadores justos."],
  suggestions: ["Sugestões", "/suggest publica um cartão com votos e um tópico para debater."],
  polls: ["Enquetes", "/poll com as enquetes nativas do Discord."],
  birthdays: ["Aniversários", "Dá os parabéns, um cargo pelo dia e moedas de presente."],
  starboard: ["Starboard", "As mensagens com N estrelas são republicadas em um canal de destaques."],
  "member-page": ["Página de membros", "Um site do servidor: rankings, loja e estatísticas, com login do Discord."],
  tags: ["Tags", "/tag publica um texto guardado; a equipe cria as tags com um formulário."],
  embeds: ["Embeds", "A equipe publica e edita embeds por um formulário."],
  autoresponder: ["Respostas automáticas", "Se uma mensagem diz X, o bot responde Y ou reage."],
  sticky: ["Mensagem fixa no fim", "Uma mensagem que sempre fica no fim de um canal."],
  afk: ["AFK", "/afk avisa quem menciona você desde quando você está ausente."],
  highlights: ["Alertas de palavras", "Uma mensagem direta quando alguém diz uma palavra que você segue."],
  characters: ["Personagens", "Fale como um personagem com nome e avatar próprios, no estilo Tupperbox."],
  games: ["Jogos", "Cara ou coroa, dados, pedra-papel-tesoura, blackjack e caça-níqueis, por diversão ou por moedas."],
  pets: ["Mascotes", "Adote, alimente e passeie com um mascote que sobe de nível."],
  housing: ["Casas", "Cômodos comprados com moedas e mobiliados com itens."],
  counting: ["Canal de contagem", "Contar de um em um sem repetir; um erro reinicia a contagem."],
  feeds: ["Alertas sociais", "Publica as novidades do YouTube, TikTok, X, Instagram, Reddit, Bluesky, RSS e notícias de jogos da Steam, e avisa quando alguém entra ao vivo na Twitch ou no Kick."],
  "stat-channels": ["Canais de estatísticas", "Canais que mostram no nome os membros, quem está online, os impulsos, um cargo ou os seguidores do YouTube e do Bluesky."],
  search: ["Busca", "/search busca na web e /youtube encontra vídeos sem sair do Discord."],
  "ai-characters": ["Personagens com IA", "Personagens com nome, avatar e personalidade que conversam nos canais deles."],
  announcements: ["Avisos do Kitsuden", "Quando algo acontece no Kitsuden (um post, uma partida), publique em um canal."],
  "scheduled-messages": ["Mensagens programadas", "Mensagens a cada N minutos ou em uma hora do dia."],
  reminders: ["Lembretes", "/remind por mensagem direta ou no canal."],
  "temp-voice": ["Salas de voz temporárias", "Você entra em um canal e ele cria sua própria sala; /voice para renomear ou limitar."],
  ai: ["Perguntas à IA", "/ask responde com um agente do Kitsuden (sem ferramentas)."],
  "boosts": ["Mensagens de impulso", "Agradece a quem impulsiona o servidor: uma mensagem em um canal, um cargo e moedas, uma vez por impulso."],
  "ranks": ["Ranks à escolha", "/ranks list | join | leave: cargos que cada membro pega e larga por conta própria, se você quiser um de cada vez."],
  "role-tools": ["Cargos em massa", "Para a equipe: /roleall dá ou tira um cargo de todos, só de pessoas ou só de bots (se você quiser, só de quem tem outro cargo), em lotes; /roleall status e cancel."],
  "events": ["Eventos", "/event create: um cartão de inscrição com Vou, Talvez e Não vou, vagas com lista de espera, cargo para participantes, lembretes, eventos que se repetem e arquivo de calendário."],
  "text-filters": ["Filtros de texto", "Filtros de mensagens: maiúsculas, spam de emojis, texto repetido, zalgo, spam de linhas, links de golpe e sites bloqueados, com avisos, registro e um canal de ocorrências."],
  "channel-rules": ["Regras de canal", "Canais só de imagens, mensagens que se apagam depois de N segundos e um canal armadilha que pega bots de spam."],
  "nicknames": ["Apelidos", "Tira os símbolos do começo e limpa os nomes ao entrar ou ao mudar; /dehoist passa por todos os membros."],
  "info": ["Informações", "/whois /serverinfo /avatar /roleinfo /channelinfo e um menu “Info do usuário”: dados em embeds, para todos."],
  "snipe": ["Snipe", "/snipe e /editsnipe: a última mensagem apagada e a última edição de um canal, guardadas por alguns minutos. Lê o texto das mensagens."],
  "reports": ["Denúncias", "/report e um menu “Denunciar mensagem”: as denúncias chegam a um canal da equipe com botões para resolver, dispensar, dar castigo de 1 h ou apagar a mensagem."],
  "channel-tools": ["Ferramentas de canal", "Para a equipe: /clone copia um canal (tipo, categoria e permissões) e /stealemoji traz um emoji de outro servidor."],
  "fishing": ["Pesca", "/fish: pesque de lixo a peixes lendários, venda por moedas e compre varas melhores para ter mais chances."],
  "quests": ["Missões diárias", "Três missões por dia para cada membro (mensagens, minutos de voz, peixes): /quests show e /quests claim dão moedas e XP, com um extra por completar todas."],
  "mail": ["Correio", "/mail send manda um item com um bilhete; ele espera na caixa de quem recebe até ser resgatado, ou volta para quem mandou depois de alguns dias."],
  "ai-commands": ["Comandos com IA", "Comandos que você descreve com palavras: a IA responde a cada uso seguindo suas instruções."],
  "ai-helpdesk": ["Central de ajuda com IA", "Um painel “Pedir ajuda”: um tópico privado onde a IA responde com seu texto de referência, marca uma categoria e chama a equipe se pedirem."],
  "ai-moderation": ["Moderação com IA", "Lê as mensagens e as avalia pelas suas regras e pelo contexto: age sozinha quando tem certeza e pergunta à equipe quando não tem. Guarda cada caso."],
  "ai-persona": ["Personagem com IA", "Um personagem com nome e personalidade que conversa quando é mencionado, com certas palavras ou nos canais dele, e se lembra de cada membro."],
  "appeals": ["Apelações de banimento", "Uma página onde os banidos apelam; a equipe aceita (o banimento é retirado) ou recusa em um canal, e a pessoa é avisada por mensagem direta."],
  "forms": ["Formulários web", "Formulários em uma página web (entrar na equipe, inscrições): os membros entram com o Discord e respondem; a equipe aceita, dando um cargo, ou recusa em um canal."],
  "guard": ["Guarda", "Calor por membro que esfria sozinho (castigos, tirar cargos de quem ataca, pânico automático), modo pânico, um código de resgate de uso único e varreduras de membros por nome ou data."],
  "imagine": ["Imagens com IA", "/imagine desenha uma imagem a partir de um texto, com um número diário por servidor; conteúdo adulto só em canais NSFW."],
  "linked-roles": ["Cargos vinculados", "Os cargos vinculados do Discord com os dados deste servidor: um cargo pode pedir um nível, XP, moedas, mensagens ou dias no servidor."],
  "security-plus": ["Segurança Plus", "Backups diários e restauração, quarentena que devolve os cargos, detecção de raids com bloqueio automático, reversão depois de um nuke, bloqueio por categorias e uma pergunta de verificação."],
};

export function moduleText(m: Pick<ModuleInfo, "id" | "name" | "description">, locale: Locale) {
  const own = (locale === "es" ? ES : locale === "pt" ? PT : EN)[m.id];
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
