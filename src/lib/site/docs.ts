/**
 * The docs: a few short pages, the same ones in each language. A page is data (paragraphs, steps,
 * lists, commands), not markup, so the three languages cannot drift in shape and the page decides
 * how each block looks. Text between backticks is shown as code.
 */

import type { Locale } from "#lib/i18n.ts";

export type Block = { p: string } | { steps: string[] } | { list: string[] } | { code: string } | { note: string };
export interface DocSection {
  heading: string;
  blocks: Block[];
}
export interface DocPage {
  title: string;
  lead: string;
  sections: DocSection[];
}

/** The pages in reading order; the address of each is `/docs/<slug>`. */
export const DOC_SLUGS = ["start", "discord-app", "self-host", "modules", "commands", "faq"] as const;
export type DocSlug = (typeof DOC_SLUGS)[number];

export const isDocSlug = (value: string): value is DocSlug => (DOC_SLUGS as readonly string[]).includes(value);

export const INSTALL_COMMAND = "curl -fsSL https://github.com/Kitsuden/ktg-bot/releases/latest/download/install.sh | sh";
export const SOURCE_URL = "https://github.com/Kitsuden/ktg-bot";
const PORTAL = "https://discord.com/developers/applications";

const es: Record<DocSlug, DocPage> = {
  start: {
    title: "Empezar",
    lead: "De cero a un bot funcionando en tu servidor, en unos minutos.",
    sections: [
      {
        heading: "1. Entra",
        blocks: [
          { p: "Abre KTG Bot y entra con tu cuenta de Discord. Verás los servidores donde tienes permiso de Gestionar servidor." },
          { note: "¿Instalaste KTG Bot tú? La primera vez te pide crear la cuenta que lo administra; después entras con ella." },
        ],
      },
      {
        heading: "2. Invita el bot",
        blocks: [{ p: "Elige un servidor y pulsa Invitar el bot. Discord te pedirá confirmar los permisos. En cuanto el bot entra, el servidor aparece en KTG Bot." }],
      },
      {
        heading: "3. Enciende módulos",
        blocks: [
          { p: "En Módulos, cada función tiene un interruptor. Las que necesitan algo (un canal, un rol, un mensaje) lo piden en un formulario, con una vista previa de cómo quedará en Discord." },
          { list: ["Bienvenida: saluda a quien entra.", "Menús de roles: que cada uno elija sus roles.", "Niveles: XP por participar.", "Moderación y Registro: casos y un canal con lo que pasa."] },
        ],
      },
      {
        heading: "4. Actualiza los comandos",
        blocks: [{ p: "Cuando enciendes un módulo con comandos, KTG Bot avisa arriba de que Discord aún no los tiene. Pulsa Actualizar comandos y ya aparecen al escribir `/` en tu servidor." }],
      },
    ],
  },
  "discord-app": {
    title: "Crear la aplicación en Discord",
    lead: "Solo hace falta si instalas KTG Bot tú, o si quieres un bot con tu propio nombre.",
    sections: [
      {
        heading: "Crea la aplicación",
        blocks: [
          { steps: [`Abre el Developer Portal de Discord: ${PORTAL}`, "Pulsa New Application y ponle el nombre de tu bot.", "En General Information, copia Application ID y Public Key.", "En Bot, pulsa Reset Token y copia el token. Solo se muestra una vez: guárdalo en un lugar seguro."] },
          { note: "El token es la contraseña de tu bot. No lo pegues en un chat ni lo subas a un repositorio." },
        ],
      },
      {
        heading: "Permisos para leer el servidor",
        blocks: [
          { p: "En Bot, bajo Privileged Gateway Intents, enciende solo lo que tus módulos necesiten. KTG Bot te dice cuál pide cada módulo." },
          { list: ["Server Members Intent: lista de miembros (bienvenida, roles automáticos).", "Presence Intent: estado de los miembros.", "Message Content Intent: leer mensajes (filtros, niveles, respuestas automáticas)."] },
        ],
      },
      {
        heading: "Dirección de interacciones",
        blocks: [
          { p: "En General Information, en Interactions Endpoint URL, escribe la dirección pública de tu KTG Bot seguida de `/api/dc/interactions`. Discord solo acepta HTTPS." },
          { code: "https://bot.tudominio.com/api/dc/interactions" },
        ],
      },
    ],
  },
  "self-host": {
    title: "Instalar en tu servidor",
    lead: "KTG Bot corre en cualquier máquina con Docker. Un comando lo descarga, lo configura y lo arranca.",
    sections: [
      {
        heading: "Lo que necesitas",
        blocks: [{ list: ["Un servidor Linux con Docker y Compose v2.", "Los tres datos de tu aplicación de Discord: Application ID, Public Key y el token del bot.", "Un dominio con HTTPS para que Discord pueda llamar a tu bot."] }],
      },
      {
        heading: "Instala",
        blocks: [
          { code: INSTALL_COMMAND },
          { p: "El instalador pregunta los datos de Discord, genera las contraseñas y arranca todo. Al terminar muestra un enlace: ábrelo para crear la cuenta que administra tu KTG Bot." },
          { note: "Para actualizar, ejecuta el mismo comando en la misma carpeta. Tu configuración y tus datos se conservan." },
        ],
      },
      {
        heading: "Ponlo en internet",
        blocks: [
          { p: "KTG Bot escucha en el puerto 4420 de la máquina. Pon delante un proxy con HTTPS (Caddy, Traefik o nginx) y escribe la dirección pública en `KTG_ORIGIN`, en el archivo `.env`." },
          { p: "Con esa dirección, completa la Interactions Endpoint URL en Discord, como explica la página anterior." },
        ],
      },
      {
        heading: "Tus páginas legales",
        blocks: [
          { p: "Discord pide unos términos y una política de privacidad para verificar un bot. KTG Bot trae las dos páginas: escribe quién opera el servicio en `KTG_OPERATOR_NAME` y un correo en `KTG_CONTACT_EMAIL`, y revísalas antes de publicarlas. Si ya tienes las tuyas, enlázalas con `KTG_TERMS_URL` y `KTG_PRIVACY_URL`." },
        ],
      },
    ],
  },
  modules: {
    title: "Módulos",
    lead: "Cada módulo es una función del bot que enciendes por servidor. Estos son todos, por grupo.",
    sections: [
      {
        heading: "Cómo se usan",
        blocks: [
          { p: "Un módulo apagado no hace nada ni añade comandos. Al encenderlo, sus comandos aparecen tras pulsar Actualizar comandos." },
          { p: "Los módulos con ajustes obligatorios no se encienden hasta completarlos: el formulario marca lo que falta." },
        ],
      },
    ],
  },
  commands: {
    title: "Comandos propios y el agente",
    lead: "Cuando un módulo no alcanza, construye lo tuyo.",
    sections: [
      {
        heading: "Comandos como pasos",
        blocks: [
          { p: "En Comandos propios creas un bot pequeño: comandos de barra, botones, formularios y automatizaciones. Cada uno es una lista de pasos numerados: responder, dar un rol, dar monedas, esperar, preguntar." },
          { steps: ["Crea un bot nuevo o parte de una plantilla.", "Añade una entrada (un comando, un botón) y sus pasos.", "Pulsa Simular para ver qué responde, paso a paso, sin tocar Discord.", "Publica y enciéndelo en tu servidor."] },
        ],
      },
      {
        heading: "Pídeselo a la IA",
        blocks: [
          { p: "Con un bot abierto, describe el cambio que quieres. La IA lo propone sobre el circuito: pasos nuevos, cambiados y quitados, con cada ajuste antes y después. Tú decides si lo conservas o lo descartas." },
          { p: "En Agente puedes pedir cambios de todo el servidor a la vez: elige cuáles aplicar y deshaz cualquiera después." },
        ],
      },
      {
        heading: "Paneles",
        blocks: [{ p: "Un panel es un mensaje que el bot mantiene al día en un canal: un ranking, un menú de roles, el botón de tickets. Se publican desde Paneles." }],
      },
    ],
  },
  faq: {
    title: "Preguntas frecuentes",
    lead: "Lo que más se pregunta antes de empezar.",
    sections: [
      {
        heading: "¿En qué idiomas habla el bot?",
        blocks: [{ p: "Español, inglés y portugués. El bot responde a cada miembro en el idioma de su Discord, y los nombres de los comandos se traducen." }],
      },
      {
        heading: "¿Puedo traer mis datos de otro bot?",
        blocks: [{ p: "Sí: en Miembros puedes importar los niveles desde un archivo CSV." }],
      },
      {
        heading: "¿Puedo llevarme mi configuración?",
        blocks: [{ p: "Sí. En Ajustes, Exportar descarga todo el bot en un archivo, e Importar lo carga en otro despliegue." }],
      },
      {
        heading: "¿Qué datos guarda?",
        blocks: [{ p: "Los que cada módulo necesita para funcionar en tu servidor. La política de privacidad los detalla, y explica cómo pedir que se borren." }],
      },
      {
        heading: "¿El bot no responde?",
        blocks: [{ list: ["Mira en Ajustes si la conexión con Discord está en verde.", "Pulsa Actualizar comandos si acabas de encender un módulo.", "Comprueba que el rol del bot está por encima de los roles que debe dar.", "Si un módulo pide leer mensajes o la lista de miembros, enciende ese permiso en el Developer Portal."] }],
      },
    ],
  },
};

const en: Record<DocSlug, DocPage> = {
  start: {
    title: "Getting started",
    lead: "From nothing to a bot working in your server, in a few minutes.",
    sections: [
      {
        heading: "1. Sign in",
        blocks: [
          { p: "Open KTG Bot and sign in with your Discord account. You will see the servers where you have the Manage Server permission." },
          { note: "Installed KTG Bot yourself? The first time it asks you to create the account that administers it; after that you sign in with it." },
        ],
      },
      {
        heading: "2. Invite the bot",
        blocks: [{ p: "Pick a server and press Invite the bot. Discord asks you to confirm the permissions. As soon as the bot joins, the server shows up in KTG Bot." }],
      },
      {
        heading: "3. Switch modules on",
        blocks: [
          { p: "In Modules, each feature has a switch. The ones that need something (a channel, a role, a message) ask for it in a form, with a preview of how it will look in Discord." },
          { list: ["Welcome: greets who joins.", "Role menus: let people pick their roles.", "Leveling: XP for taking part.", "Moderation and Logs: cases and a channel with what happens."] },
        ],
      },
      {
        heading: "4. Update the commands",
        blocks: [{ p: "When you switch on a module that has commands, KTG Bot tells you at the top that Discord does not have them yet. Press Update commands and they show up when you type `/` in your server." }],
      },
    ],
  },
  "discord-app": {
    title: "Create the application in Discord",
    lead: "Only needed if you install KTG Bot yourself, or want a bot with your own name.",
    sections: [
      {
        heading: "Create the application",
        blocks: [
          { steps: [`Open Discord's Developer Portal: ${PORTAL}`, "Press New Application and give it your bot's name.", "In General Information, copy the Application ID and the Public Key.", "In Bot, press Reset Token and copy the token. It is shown once: keep it somewhere safe."] },
          { note: "The token is your bot's password. Do not paste it in a chat or commit it to a repository." },
        ],
      },
      {
        heading: "Permissions to read the server",
        blocks: [
          { p: "In Bot, under Privileged Gateway Intents, switch on only what your modules need. KTG Bot tells you which one each module asks for." },
          { list: ["Server Members Intent: the member list (welcome, automatic roles).", "Presence Intent: members' status.", "Message Content Intent: reading messages (filters, levels, auto-replies)."] },
        ],
      },
      {
        heading: "Interactions address",
        blocks: [
          { p: "In General Information, in Interactions Endpoint URL, write your KTG Bot's public address followed by `/api/dc/interactions`. Discord only accepts HTTPS." },
          { code: "https://bot.yourdomain.com/api/dc/interactions" },
        ],
      },
    ],
  },
  "self-host": {
    title: "Install on your own server",
    lead: "KTG Bot runs on any machine with Docker. One command downloads it, sets it up and starts it.",
    sections: [
      {
        heading: "What you need",
        blocks: [{ list: ["A Linux server with Docker and Compose v2.", "The three values of your Discord application: Application ID, Public Key and the bot token.", "A domain with HTTPS so Discord can call your bot."] }],
      },
      {
        heading: "Install",
        blocks: [
          { code: INSTALL_COMMAND },
          { p: "The installer asks for the Discord values, generates the passwords and starts everything. When it ends it prints a link: open it to create the account that administers your KTG Bot." },
          { note: "To update, run the same command in the same folder. Your settings and your data stay." },
        ],
      },
      {
        heading: "Put it on the internet",
        blocks: [
          { p: "KTG Bot listens on port 4420 of the machine. Put a proxy with HTTPS in front (Caddy, Traefik or nginx) and write the public address in `KTG_ORIGIN`, in the `.env` file." },
          { p: "With that address, fill in the Interactions Endpoint URL in Discord, as the previous page explains." },
        ],
      },
      {
        heading: "Your legal pages",
        blocks: [
          { p: "Discord asks for terms and a privacy policy to verify a bot. KTG Bot ships both pages: write who runs the service in `KTG_OPERATOR_NAME` and an address in `KTG_CONTACT_EMAIL`, and review them before you publish them. If you already have your own, link them with `KTG_TERMS_URL` and `KTG_PRIVACY_URL`." },
        ],
      },
    ],
  },
  modules: {
    title: "Modules",
    lead: "Each module is one thing the bot does, switched on per server. These are all of them, by group.",
    sections: [
      {
        heading: "How they work",
        blocks: [
          { p: "A module that is off does nothing and adds no commands. Once it is on, its commands show up after you press Update commands." },
          { p: "Modules with required settings do not switch on until those are filled in: the form marks what is missing." },
        ],
      },
    ],
  },
  commands: {
    title: "Your own commands and the agent",
    lead: "When a module is not enough, build your own.",
    sections: [
      {
        heading: "Commands as steps",
        blocks: [
          { p: "In Custom commands you build a small bot: slash commands, buttons, forms and automations. Each one is a numbered list of steps: reply, give a role, give coins, wait, ask." },
          { steps: ["Create a new bot or start from a template.", "Add an entry (a command, a button) and its steps.", "Press Simulate to see what it answers, step by step, without touching Discord.", "Publish it and switch it on in your server."] },
        ],
      },
      {
        heading: "Ask the AI",
        blocks: [
          { p: "With a bot open, describe the change you want. The AI proposes it on the circuit: new, changed and removed steps, with each setting before and after. You decide whether to keep it or discard it." },
          { p: "In Agent you can ask for changes across the whole server at once: choose which ones to apply and undo any of them later." },
        ],
      },
      {
        heading: "Panels",
        blocks: [{ p: "A panel is a message the bot keeps up to date in a channel: a leaderboard, a role menu, the ticket button. They are posted from Panels." }],
      },
    ],
  },
  faq: {
    title: "Frequent questions",
    lead: "What people ask most before they start.",
    sections: [
      {
        heading: "Which languages does the bot speak?",
        blocks: [{ p: "English, Spanish and Portuguese. The bot answers each member in their Discord's language, and command names are translated." }],
      },
      {
        heading: "Can I bring my data from another bot?",
        blocks: [{ p: "Yes: in Members you can import levels from a CSV file." }],
      },
      {
        heading: "Can I take my setup with me?",
        blocks: [{ p: "Yes. In Settings, Export downloads the whole bot as a file, and Import loads it into another deployment." }],
      },
      {
        heading: "What data does it keep?",
        blocks: [{ p: "What each module needs to work in your server. The privacy policy lists it and explains how to ask for it to be deleted." }],
      },
      {
        heading: "The bot does not answer?",
        blocks: [{ list: ["Check in Settings that the connection to Discord is green.", "Press Update commands if you just switched a module on.", "Make sure the bot's role is above the roles it has to give.", "If a module asks to read messages or the member list, switch that permission on in the Developer Portal."] }],
      },
    ],
  },
};

const pt: Record<DocSlug, DocPage> = {
  start: {
    title: "Começar",
    lead: "Do zero a um bot funcionando no seu servidor, em poucos minutos.",
    sections: [
      {
        heading: "1. Entre",
        blocks: [
          { p: "Abra o KTG Bot e entre com sua conta do Discord. Você verá os servidores onde tem a permissão Gerenciar servidor." },
          { note: "Instalou o KTG Bot por conta própria? Na primeira vez ele pede para criar a conta que o administra; depois você entra com ela." },
        ],
      },
      {
        heading: "2. Convide o bot",
        blocks: [{ p: "Escolha um servidor e clique em Convidar o bot. O Discord pede para confirmar as permissões. Assim que o bot entra, o servidor aparece no KTG Bot." }],
      },
      {
        heading: "3. Ligue os módulos",
        blocks: [
          { p: "Em Módulos, cada função tem um interruptor. As que precisam de algo (um canal, um cargo, uma mensagem) pedem em um formulário, com uma prévia de como vai ficar no Discord." },
          { list: ["Boas-vindas: recebe quem entra.", "Menus de cargos: cada um escolhe seus cargos.", "Níveis: XP por participar.", "Moderação e Registro: casos e um canal com o que acontece."] },
        ],
      },
      {
        heading: "4. Atualize os comandos",
        blocks: [{ p: "Quando você liga um módulo com comandos, o KTG Bot avisa no topo que o Discord ainda não os tem. Clique em Atualizar comandos e eles aparecem ao digitar `/` no seu servidor." }],
      },
    ],
  },
  "discord-app": {
    title: "Criar a aplicação no Discord",
    lead: "Só é preciso se você instalar o KTG Bot por conta própria, ou quiser um bot com seu próprio nome.",
    sections: [
      {
        heading: "Crie a aplicação",
        blocks: [
          { steps: [`Abra o Developer Portal do Discord: ${PORTAL}`, "Clique em New Application e dê o nome do seu bot.", "Em General Information, copie o Application ID e a Public Key.", "Em Bot, clique em Reset Token e copie o token. Ele aparece uma vez só: guarde em um lugar seguro."] },
          { note: "O token é a senha do seu bot. Não cole em um chat nem envie para um repositório." },
        ],
      },
      {
        heading: "Permissões para ler o servidor",
        blocks: [
          { p: "Em Bot, em Privileged Gateway Intents, ligue só o que seus módulos precisam. O KTG Bot diz qual cada módulo pede." },
          { list: ["Server Members Intent: lista de membros (boas-vindas, cargos automáticos).", "Presence Intent: status dos membros.", "Message Content Intent: ler mensagens (filtros, níveis, respostas automáticas)."] },
        ],
      },
      {
        heading: "Endereço de interações",
        blocks: [
          { p: "Em General Information, em Interactions Endpoint URL, escreva o endereço público do seu KTG Bot seguido de `/api/dc/interactions`. O Discord só aceita HTTPS." },
          { code: "https://bot.seudominio.com/api/dc/interactions" },
        ],
      },
    ],
  },
  "self-host": {
    title: "Instalar no seu servidor",
    lead: "O KTG Bot roda em qualquer máquina com Docker. Um comando baixa, configura e inicia tudo.",
    sections: [
      {
        heading: "O que você precisa",
        blocks: [{ list: ["Um servidor Linux com Docker e Compose v2.", "Os três dados da sua aplicação do Discord: Application ID, Public Key e o token do bot.", "Um domínio com HTTPS para o Discord conseguir chamar seu bot."] }],
      },
      {
        heading: "Instale",
        blocks: [
          { code: INSTALL_COMMAND },
          { p: "O instalador pergunta os dados do Discord, gera as senhas e inicia tudo. No final mostra um link: abra para criar a conta que administra seu KTG Bot." },
          { note: "Para atualizar, rode o mesmo comando na mesma pasta. Sua configuração e seus dados ficam." },
        ],
      },
      {
        heading: "Coloque na internet",
        blocks: [
          { p: "O KTG Bot escuta na porta 4420 da máquina. Coloque um proxy com HTTPS na frente (Caddy, Traefik ou nginx) e escreva o endereço público em `KTG_ORIGIN`, no arquivo `.env`." },
          { p: "Com esse endereço, preencha a Interactions Endpoint URL no Discord, como a página anterior explica." },
        ],
      },
      {
        heading: "Suas páginas legais",
        blocks: [
          { p: "O Discord pede termos e uma política de privacidade para verificar um bot. O KTG Bot traz as duas páginas: escreva quem opera o serviço em `KTG_OPERATOR_NAME` e um e-mail em `KTG_CONTACT_EMAIL`, e revise antes de publicar. Se você já tem as suas, aponte para elas com `KTG_TERMS_URL` e `KTG_PRIVACY_URL`." },
        ],
      },
    ],
  },
  modules: {
    title: "Módulos",
    lead: "Cada módulo é uma função do bot que você liga por servidor. Estes são todos, por grupo.",
    sections: [
      {
        heading: "Como funcionam",
        blocks: [
          { p: "Um módulo desligado não faz nada nem adiciona comandos. Ao ligar, os comandos aparecem depois de clicar em Atualizar comandos." },
          { p: "Módulos com ajustes obrigatórios não ligam até você preenchê-los: o formulário marca o que falta." },
        ],
      },
    ],
  },
  commands: {
    title: "Comandos próprios e o agente",
    lead: "Quando um módulo não basta, construa o seu.",
    sections: [
      {
        heading: "Comandos como passos",
        blocks: [
          { p: "Em Comandos próprios você cria um bot pequeno: comandos de barra, botões, formulários e automações. Cada um é uma lista de passos numerados: responder, dar um cargo, dar moedas, esperar, perguntar." },
          { steps: ["Crie um bot novo ou parta de um modelo.", "Adicione uma entrada (um comando, um botão) e seus passos.", "Clique em Simular para ver o que ele responde, passo a passo, sem tocar no Discord.", "Publique e ligue no seu servidor."] },
        ],
      },
      {
        heading: "Peça à IA",
        blocks: [
          { p: "Com um bot aberto, descreva a mudança que você quer. A IA propõe no circuito: passos novos, alterados e removidos, com cada ajuste antes e depois. Você decide se mantém ou descarta." },
          { p: "Em Agente você pode pedir mudanças no servidor inteiro de uma vez: escolha quais aplicar e desfaça qualquer uma depois." },
        ],
      },
      {
        heading: "Painéis",
        blocks: [{ p: "Um painel é uma mensagem que o bot mantém atualizada em um canal: um ranking, um menu de cargos, o botão de tickets. Eles são publicados em Painéis." }],
      },
    ],
  },
  faq: {
    title: "Perguntas frequentes",
    lead: "O que mais perguntam antes de começar.",
    sections: [
      {
        heading: "Em quais idiomas o bot fala?",
        blocks: [{ p: "Português, espanhol e inglês. O bot responde a cada membro no idioma do Discord dele, e os nomes dos comandos são traduzidos." }],
      },
      {
        heading: "Posso trazer meus dados de outro bot?",
        blocks: [{ p: "Sim: em Membros você pode importar os níveis de um arquivo CSV." }],
      },
      {
        heading: "Posso levar minha configuração?",
        blocks: [{ p: "Sim. Em Ajustes, Exportar baixa o bot inteiro em um arquivo, e Importar carrega em outra instalação." }],
      },
      {
        heading: "Que dados ele guarda?",
        blocks: [{ p: "Os que cada módulo precisa para funcionar no seu servidor. A política de privacidade lista tudo e explica como pedir a exclusão." }],
      },
      {
        heading: "O bot não responde?",
        blocks: [{ list: ["Veja em Ajustes se a conexão com o Discord está verde.", "Clique em Atualizar comandos se você acabou de ligar um módulo.", "Confira se o cargo do bot está acima dos cargos que ele precisa dar.", "Se um módulo pede para ler mensagens ou a lista de membros, ligue essa permissão no Developer Portal."] }],
      },
    ],
  },
};

export const DOCS: Record<Locale, Record<DocSlug, DocPage>> = { es, en, pt };
