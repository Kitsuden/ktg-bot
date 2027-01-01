/**
 * The terms of service and the privacy policy KTG Bot serves at /legal when the deployment has no
 * pages of its own (KTG_TERMS_URL, KTG_PRIVACY_URL). Discord asks for both to verify a bot.
 *
 * They describe what the software does with data, which is the same in every deployment, and name
 * whoever runs this one: `{operator}` and `{email}` come from KTG_OPERATOR_NAME and
 * KTG_CONTACT_EMAIL. They are a starting text, not legal advice: whoever runs a deployment answers
 * for it and should read them (and have them reviewed) before relying on them.
 *
 * When the text changes in substance, move LEGAL_UPDATED.
 */

import type { Locale } from "#lib/i18n.ts";

import type { DocPage } from "./docs.ts";

export const LEGAL_DOCS = ["terms", "privacy"] as const;
export type LegalDoc = (typeof LEGAL_DOCS)[number];
export const isLegalDoc = (value: string): value is LegalDoc => (LEGAL_DOCS as readonly string[]).includes(value);

/** The day the text last changed (ISO). */
export const LEGAL_UPDATED = "2027-01-01";

const es: Record<LegalDoc, DocPage> = {
  terms: {
    title: "Términos del servicio",
    lead: "Las reglas para usar este KTG Bot: el panel web y el bot de Discord que gestiona.",
    sections: [
      {
        heading: "1. Quién presta el servicio",
        blocks: [
          { p: "Este servicio lo presta {operator}. Puedes escribir a {email}." },
          { p: "KTG Bot es un programa de código abierto. Estos términos valen para este despliegue; otro despliegue de KTG Bot tiene los suyos." },
          { p: "Al entrar en el panel o añadir el bot a un servidor, aceptas estos términos. Si no estás de acuerdo, no uses el servicio." },
        ],
      },
      {
        heading: "2. Tu cuenta y tus servidores",
        blocks: [
          { p: "Entras con tu cuenta de Discord, o con una cuenta que te da quien administra el despliegue. Cuida el acceso a tu cuenta: lo que se hace con ella cuenta como hecho por ti." },
          { p: "Solo puedes añadir el bot a servidores donde tienes permiso para gestionarlos. Respondes de cómo configuras el bot en tus servidores y de lo que hace allí siguiendo tu configuración." },
        ],
      },
      {
        heading: "3. Uso permitido",
        blocks: [
          { p: "Debes cumplir los Términos de servicio y las Directrices de la comunidad de Discord. Además, no puedes usar el servicio para:" },
          { list: ["Enviar spam o mensajes no solicitados en masa.", "Acosar, amenazar o dañar a otras personas.", "Publicar o repartir contenido ilegal.", "Recoger datos de miembros para fines ajenos a la gestión del servidor.", "Intentar romper, sobrecargar o saltarse la seguridad del servicio.", "Usar las funciones de IA para generar contenido ilegal o engañar a otras personas."] },
        ],
      },
      {
        heading: "4. Tu contenido",
        blocks: [{ p: "La configuración, los mensajes y los comandos que escribes siguen siendo tuyos. Nos das permiso para guardarlos y procesarlos solo para hacer funcionar el bot como lo has configurado." }],
      },
      {
        heading: "5. Planes de pago",
        blocks: [
          { p: "Si este despliegue ofrece planes de pago, el precio y lo que incluye cada uno se muestran antes de contratar. Los planes se renuevan hasta que los cancelas. Puedes cancelar en cualquier momento: el plan sigue activo hasta el final del periodo pagado." },
          { p: "Una prueba gratuita que pide tarjeta se convierte en plan de pago al terminar, salvo que la canceles antes. Los reembolsos se dan cuando la ley lo exige." },
          { p: "Si un servidor vende membresías a sus miembros, el vendedor es quien administra ese servidor, no este servicio." },
        ],
      },
      {
        heading: "6. Disponibilidad",
        blocks: [{ p: "El servicio depende de Discord y puede cambiar, interrumpirse o dejar de prestarse. Se ofrece tal cual, sin garantía de que funcione siempre o sin errores, en la medida en que la ley lo permite." }],
      },
      {
        heading: "7. Suspensión y baja",
        blocks: [{ p: "Puedes dejar el servicio cuando quieras expulsando el bot de tus servidores. Podemos suspender o retirar el acceso a quien incumpla estos términos o ponga en riesgo el servicio o a otras personas." }],
      },
      {
        heading: "8. Responsabilidad",
        blocks: [{ p: "En la medida en que la ley lo permite, no respondemos de daños indirectos ni de pérdidas de datos o de ingresos derivadas del uso del servicio. Nada de esto limita los derechos que la ley de tu país te da como consumidor." }],
      },
      {
        heading: "9. Cambios y ley aplicable",
        blocks: [
          { p: "Podemos cambiar estos términos. La fecha de arriba dice cuándo fue la última vez; si sigues usando el servicio después de un cambio, lo aceptas." },
          { p: "Estos términos se rigen por la ley del lugar donde está establecido quien presta el servicio, sin quitarte la protección que te da la ley de tu país." },
        ],
      },
    ],
  },
  privacy: {
    title: "Política de privacidad",
    lead: "Qué datos trata este KTG Bot, para qué, y cómo pedir que se borren.",
    sections: [
      {
        heading: "1. Quién es responsable",
        blocks: [
          { p: "El responsable de los datos de este despliegue es {operator}. Para cualquier consulta o petición sobre tus datos, escribe a {email}." },
          { p: "Quien administra un servidor de Discord decide qué funciones del bot se encienden en él; para los datos de un servidor concreto, también puedes acudir a su administración." },
        ],
      },
      {
        heading: "2. Qué datos se tratan",
        blocks: [
          { list: [
            "Identificadores de Discord: de servidores, canales, roles y usuarios, con el nombre y el avatar que Discord entrega.",
            "La configuración que escriben los administradores: ajustes de módulos, comandos, mensajes y paneles.",
            "Actividad: cuántos mensajes escribe y cuántos minutos de voz pasa cada miembro por día, para niveles y estadísticas. Se guarda el número, no el texto.",
            "Moderación: avisos, aislamientos, expulsiones y baneos, con su motivo, y las notas del equipo.",
            "Estado de los módulos: niveles, monedas, ítems, recordatorios, cumpleaños (día y mes, si el miembro lo da) y datos parecidos.",
            "Tu cuenta del panel: nombre, correo y, si entras con contraseña, su versión cifrada; las sesiones abiertas, con la dirección IP y el navegador.",
            "Pagos, si hay planes de pago: el estado del plan y el identificador de cliente. Los datos de la tarjeta los trata el procesador de pagos; este servicio no los recibe.",
          ] },
        ],
      },
      {
        heading: "3. El contenido de los mensajes",
        blocks: [
          { p: "El bot lee el texto de los mensajes solo en los servidores que encienden módulos que lo necesitan (filtros, niveles, respuestas automáticas). Lo lee al momento y no lo guarda, con estas excepciones:" },
          { list: [
            "El registro del servidor publica en un canal de Discord los mensajes borrados o editados, si el servidor lo activa.",
            "El último mensaje borrado o editado de un canal se conserva unos minutos, si el servidor activa esa función.",
            "Los tickets, reportes y apelaciones guardan lo que se escribe en ellos.",
            "Un caso de moderación o el aviso de un filtro puede guardar el mensaje que lo causó.",
            "Las funciones de IA envían al proveedor de IA que configure el operador el texto necesario para responder.",
          ] },
        ],
      },
      {
        heading: "4. Para qué se usan",
        blocks: [{ list: ["Prestar las funciones del bot que cada servidor enciende.", "Mantener la seguridad del servicio y evitar abusos.", "Cobrar los planes de pago, cuando los hay."] }, { p: "No se venden datos ni se usan para publicidad." }],
      },
      {
        heading: "5. Quién los recibe",
        blocks: [{ list: ["Discord, a través del cual actúa el bot.", "El proveedor de alojamiento donde corre el servicio.", "El procesador de pagos, para los planes de pago.", "El proveedor de IA, solo para las funciones de IA que un servidor enciende."] }],
      },
      {
        heading: "6. Cuánto tiempo se guardan",
        blocks: [{ p: "Los datos de un servidor se guardan mientras el bot está en él y el módulo que los usa está encendido, o hasta que se pide su borrado. Las copias de seguridad se renuevan de forma periódica." }],
      },
      {
        heading: "7. Cookies",
        blocks: [{ p: "El panel usa una cookie de sesión para mantenerte dentro y otra para recordar el idioma que elegiste. Tus preferencias de tema y efectos se guardan en tu navegador. No hay cookies de publicidad ni de seguimiento." }],
      },
      {
        heading: "8. Tus derechos",
        blocks: [
          { p: "Puedes pedir ver, corregir o borrar tus datos, u oponerte a su uso, escribiendo a {email}. Indica tu identificador de usuario de Discord y, si aplica, el servidor." },
          { p: "Según tu país, también puedes reclamar ante la autoridad de protección de datos." },
        ],
      },
      {
        heading: "9. Menores",
        blocks: [{ p: "Discord exige tener al menos 13 años, o la edad mínima de tu país. Este servicio no está dirigido a personas más jóvenes." }],
      },
      {
        heading: "10. Cambios",
        blocks: [{ p: "Si esta política cambia, la fecha de arriba lo indica." }],
      },
    ],
  },
};

const en: Record<LegalDoc, DocPage> = {
  terms: {
    title: "Terms of service",
    lead: "The rules for using this KTG Bot: the web panel and the Discord bot it manages.",
    sections: [
      {
        heading: "1. Who provides the service",
        blocks: [
          { p: "This service is provided by {operator}. You can write to {email}." },
          { p: "KTG Bot is open-source software. These terms apply to this deployment; another deployment of KTG Bot has its own." },
          { p: "By signing in to the panel or adding the bot to a server, you accept these terms. If you do not agree, do not use the service." },
        ],
      },
      {
        heading: "2. Your account and your servers",
        blocks: [
          { p: "You sign in with your Discord account, or with an account given to you by whoever administers the deployment. Look after access to your account: what is done with it counts as done by you." },
          { p: "You may only add the bot to servers you have permission to manage. You answer for how you set the bot up in your servers and for what it does there following your setup." },
        ],
      },
      {
        heading: "3. Acceptable use",
        blocks: [
          { p: "You must follow Discord's Terms of Service and Community Guidelines. Besides that, you may not use the service to:" },
          { list: ["Send spam or unsolicited bulk messages.", "Harass, threaten or harm other people.", "Post or distribute illegal content.", "Collect members' data for purposes other than running the server.", "Try to break, overload or get around the security of the service.", "Use the AI features to generate illegal content or to deceive other people."] },
        ],
      },
      {
        heading: "4. Your content",
        blocks: [{ p: "The settings, messages and commands you write stay yours. You allow us to store and process them only to run the bot the way you set it up." }],
      },
      {
        heading: "5. Paid plans",
        blocks: [
          { p: "If this deployment offers paid plans, the price and what each includes are shown before you buy. Plans renew until you cancel them. You can cancel at any time: the plan stays active until the end of the paid period." },
          { p: "A free trial that asks for a card becomes a paid plan when it ends, unless you cancel before. Refunds are given where the law requires them." },
          { p: "If a server sells memberships to its members, the seller is whoever administers that server, not this service." },
        ],
      },
      {
        heading: "6. Availability",
        blocks: [{ p: "The service depends on Discord and may change, be interrupted or stop. It is offered as is, with no warranty that it will always work or be free of errors, to the extent the law allows." }],
      },
      {
        heading: "7. Suspension and leaving",
        blocks: [{ p: "You can leave the service whenever you want by removing the bot from your servers. We may suspend or withdraw access from anyone who breaks these terms or puts the service or other people at risk." }],
      },
      {
        heading: "8. Liability",
        blocks: [{ p: "To the extent the law allows, we are not liable for indirect damages or for loss of data or income arising from the use of the service. Nothing here limits the rights your country's law gives you as a consumer." }],
      },
      {
        heading: "9. Changes and governing law",
        blocks: [
          { p: "We may change these terms. The date above says when they last changed; if you keep using the service after a change, you accept it." },
          { p: "These terms are governed by the law of the place where the provider of the service is established, without taking away the protection your country's law gives you." },
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy policy",
    lead: "What data this KTG Bot handles, what for, and how to ask for it to be deleted.",
    sections: [
      {
        heading: "1. Who is responsible",
        blocks: [
          { p: "The party responsible for the data of this deployment is {operator}. For any question or request about your data, write to {email}." },
          { p: "Whoever administers a Discord server decides which of the bot's features are on in it; for the data of one server, you can also go to its administration." },
        ],
      },
      {
        heading: "2. What data is handled",
        blocks: [
          { list: [
            "Discord identifiers: of servers, channels, roles and users, with the name and avatar Discord provides.",
            "The setup administrators write: module settings, commands, messages and panels.",
            "Activity: how many messages each member writes and how many voice minutes they spend per day, for levels and statistics. The number is kept, not the text.",
            "Moderation: warnings, timeouts, kicks and bans, with their reason, and the staff's notes.",
            "Module state: levels, coins, items, reminders, birthdays (day and month, if the member gives them) and similar data.",
            "Your panel account: name, email and, if you sign in with a password, its hashed form; your open sessions, with the IP address and the browser.",
            "Payments, where there are paid plans: the plan's status and the customer identifier. Card details are handled by the payment processor; this service does not receive them.",
          ] },
        ],
      },
      {
        heading: "3. Message content",
        blocks: [
          { p: "The bot reads the text of messages only in servers that switch on modules that need it (filters, levels, auto-replies). It reads it in passing and does not keep it, with these exceptions:" },
          { list: [
            "The server log posts deleted or edited messages in a Discord channel, if the server switches it on.",
            "The last deleted or edited message of a channel is kept for a few minutes, if the server switches that feature on.",
            "Tickets, reports and appeals keep what is written in them.",
            "A moderation case or a filter's notice may keep the message that caused it.",
            "The AI features send the text needed to answer to the AI provider the operator configures.",
          ] },
        ],
      },
      {
        heading: "4. What it is used for",
        blocks: [{ list: ["Providing the bot's features each server switches on.", "Keeping the service secure and preventing abuse.", "Charging for paid plans, where there are any."] }, { p: "Data is not sold and is not used for advertising." }],
      },
      {
        heading: "5. Who receives it",
        blocks: [{ list: ["Discord, through which the bot acts.", "The hosting provider where the service runs.", "The payment processor, for paid plans.", "The AI provider, only for the AI features a server switches on."] }],
      },
      {
        heading: "6. How long it is kept",
        blocks: [{ p: "A server's data is kept while the bot is in it and the module that uses it is on, or until its deletion is requested. Backups are renewed periodically." }],
      },
      {
        heading: "7. Cookies",
        blocks: [{ p: "The panel uses one session cookie to keep you signed in and another to remember the language you chose. Your theme and effects preferences are kept in your browser. There are no advertising or tracking cookies." }],
      },
      {
        heading: "8. Your rights",
        blocks: [
          { p: "You can ask to see, correct or delete your data, or object to its use, by writing to {email}. Give your Discord user ID and, where it applies, the server." },
          { p: "Depending on your country, you can also complain to the data protection authority." },
        ],
      },
      {
        heading: "9. Minors",
        blocks: [{ p: "Discord requires you to be at least 13, or the minimum age in your country. This service is not directed at younger people." }],
      },
      {
        heading: "10. Changes",
        blocks: [{ p: "If this policy changes, the date above says so." }],
      },
    ],
  },
};

const pt: Record<LegalDoc, DocPage> = {
  terms: {
    title: "Termos de serviço",
    lead: "As regras para usar este KTG Bot: o painel web e o bot do Discord que ele gerencia.",
    sections: [
      {
        heading: "1. Quem presta o serviço",
        blocks: [
          { p: "Este serviço é prestado por {operator}. Você pode escrever para {email}." },
          { p: "O KTG Bot é um programa de código aberto. Estes termos valem para esta instalação; outra instalação do KTG Bot tem os seus." },
          { p: "Ao entrar no painel ou adicionar o bot a um servidor, você aceita estes termos. Se não concorda, não use o serviço." },
        ],
      },
      {
        heading: "2. Sua conta e seus servidores",
        blocks: [
          { p: "Você entra com sua conta do Discord, ou com uma conta dada por quem administra a instalação. Cuide do acesso à sua conta: o que for feito com ela conta como feito por você." },
          { p: "Você só pode adicionar o bot a servidores que tem permissão para gerenciar. Você responde por como configura o bot nos seus servidores e pelo que ele faz ali seguindo sua configuração." },
        ],
      },
      {
        heading: "3. Uso permitido",
        blocks: [
          { p: "Você deve cumprir os Termos de Serviço e as Diretrizes da Comunidade do Discord. Além disso, não pode usar o serviço para:" },
          { list: ["Enviar spam ou mensagens em massa não solicitadas.", "Assediar, ameaçar ou prejudicar outras pessoas.", "Publicar ou distribuir conteúdo ilegal.", "Coletar dados de membros para fins alheios à gestão do servidor.", "Tentar quebrar, sobrecarregar ou burlar a segurança do serviço.", "Usar os recursos de IA para gerar conteúdo ilegal ou enganar outras pessoas."] },
        ],
      },
      {
        heading: "4. Seu conteúdo",
        blocks: [{ p: "A configuração, as mensagens e os comandos que você escreve continuam sendo seus. Você nos permite guardá-los e processá-los apenas para fazer o bot funcionar como você configurou." }],
      },
      {
        heading: "5. Planos pagos",
        blocks: [
          { p: "Se esta instalação oferece planos pagos, o preço e o que cada um inclui aparecem antes da contratação. Os planos se renovam até você cancelar. Você pode cancelar a qualquer momento: o plano segue ativo até o fim do período pago." },
          { p: "Um teste grátis que pede cartão vira plano pago ao terminar, a menos que você cancele antes. Reembolsos são feitos quando a lei exige." },
          { p: "Se um servidor vende assinaturas aos seus membros, o vendedor é quem administra esse servidor, não este serviço." },
        ],
      },
      {
        heading: "6. Disponibilidade",
        blocks: [{ p: "O serviço depende do Discord e pode mudar, ser interrompido ou deixar de existir. Ele é oferecido como está, sem garantia de que funcione sempre ou sem erros, na medida em que a lei permite." }],
      },
      {
        heading: "7. Suspensão e saída",
        blocks: [{ p: "Você pode deixar o serviço quando quiser removendo o bot dos seus servidores. Podemos suspender ou retirar o acesso de quem descumprir estes termos ou colocar em risco o serviço ou outras pessoas." }],
      },
      {
        heading: "8. Responsabilidade",
        blocks: [{ p: "Na medida em que a lei permite, não respondemos por danos indiretos nem por perdas de dados ou de receita decorrentes do uso do serviço. Nada aqui limita os direitos que a lei do seu país dá a você como consumidor." }],
      },
      {
        heading: "9. Mudanças e lei aplicável",
        blocks: [
          { p: "Podemos mudar estes termos. A data acima diz quando foi a última vez; se você continuar usando o serviço depois de uma mudança, você a aceita." },
          { p: "Estes termos são regidos pela lei do lugar onde está estabelecido quem presta o serviço, sem tirar a proteção que a lei do seu país dá a você." },
        ],
      },
    ],
  },
  privacy: {
    title: "Política de privacidade",
    lead: "Que dados este KTG Bot trata, para quê, e como pedir a exclusão.",
    sections: [
      {
        heading: "1. Quem é responsável",
        blocks: [
          { p: "O responsável pelos dados desta instalação é {operator}. Para qualquer dúvida ou pedido sobre seus dados, escreva para {email}." },
          { p: "Quem administra um servidor do Discord decide quais funções do bot ficam ligadas nele; para os dados de um servidor específico, você também pode procurar a administração dele." },
        ],
      },
      {
        heading: "2. Que dados são tratados",
        blocks: [
          { list: [
            "Identificadores do Discord: de servidores, canais, cargos e usuários, com o nome e o avatar que o Discord entrega.",
            "A configuração que os administradores escrevem: ajustes de módulos, comandos, mensagens e painéis.",
            "Atividade: quantas mensagens cada membro escreve e quantos minutos de voz passa por dia, para níveis e estatísticas. Guarda-se o número, não o texto.",
            "Moderação: avisos, castigos, expulsões e banimentos, com o motivo, e as notas da equipe.",
            "Estado dos módulos: níveis, moedas, itens, lembretes, aniversários (dia e mês, se o membro informar) e dados parecidos.",
            "Sua conta do painel: nome, e-mail e, se você entra com senha, a versão protegida dela; as sessões abertas, com o endereço IP e o navegador.",
            "Pagamentos, se houver planos pagos: o estado do plano e o identificador de cliente. Os dados do cartão ficam com o processador de pagamentos; este serviço não os recebe.",
          ] },
        ],
      },
      {
        heading: "3. O conteúdo das mensagens",
        blocks: [
          { p: "O bot lê o texto das mensagens apenas nos servidores que ligam módulos que precisam disso (filtros, níveis, respostas automáticas). Ele lê na hora e não guarda, com estas exceções:" },
          { list: [
            "O registro do servidor publica em um canal do Discord as mensagens apagadas ou editadas, se o servidor ativar.",
            "A última mensagem apagada ou editada de um canal fica guardada por alguns minutos, se o servidor ativar essa função.",
            "Tickets, denúncias e apelações guardam o que é escrito neles.",
            "Um caso de moderação ou o aviso de um filtro pode guardar a mensagem que o causou.",
            "Os recursos de IA enviam ao provedor de IA configurado pelo operador o texto necessário para responder.",
          ] },
        ],
      },
      {
        heading: "4. Para que são usados",
        blocks: [{ list: ["Prestar as funções do bot que cada servidor liga.", "Manter a segurança do serviço e evitar abusos.", "Cobrar os planos pagos, quando existem."] }, { p: "Os dados não são vendidos nem usados para publicidade." }],
      },
      {
        heading: "5. Quem os recebe",
        blocks: [{ list: ["O Discord, por meio do qual o bot age.", "O provedor de hospedagem onde o serviço roda.", "O processador de pagamentos, para os planos pagos.", "O provedor de IA, apenas para os recursos de IA que um servidor liga."] }],
      },
      {
        heading: "6. Por quanto tempo ficam guardados",
        blocks: [{ p: "Os dados de um servidor ficam guardados enquanto o bot está nele e o módulo que os usa está ligado, ou até que a exclusão seja pedida. Os backups são renovados periodicamente." }],
      },
      {
        heading: "7. Cookies",
        blocks: [{ p: "O painel usa um cookie de sessão para manter você conectado e outro para lembrar o idioma que você escolheu. Suas preferências de tema e efeitos ficam no seu navegador. Não há cookies de publicidade nem de rastreamento." }],
      },
      {
        heading: "8. Seus direitos",
        blocks: [
          { p: "Você pode pedir para ver, corrigir ou excluir seus dados, ou se opor ao uso deles, escrevendo para {email}. Informe seu ID de usuário do Discord e, se for o caso, o servidor." },
          { p: "Conforme o seu país, você também pode reclamar à autoridade de proteção de dados." },
        ],
      },
      {
        heading: "9. Menores",
        blocks: [{ p: "O Discord exige ter pelo menos 13 anos, ou a idade mínima do seu país. Este serviço não é voltado a pessoas mais novas." }],
      },
      {
        heading: "10. Mudanças",
        blocks: [{ p: "Se esta política mudar, a data acima indica." }],
      },
    ],
  },
};

const LEGAL: Record<Locale, Record<LegalDoc, DocPage>> = { es, en, pt };

/** The document with the operator's name and address written in (or the words that stand for them). */
export function legalDoc(doc: LegalDoc, locale: Locale, fill: { operator: string; email: string }): DocPage {
  const put = (text: string) => text.replaceAll("{operator}", fill.operator).replaceAll("{email}", fill.email);
  const source = LEGAL[locale][doc];
  return {
    title: source.title,
    lead: put(source.lead),
    sections: source.sections.map((s) => ({
      heading: s.heading,
      blocks: s.blocks.map((b) => {
        if ("p" in b) return { p: put(b.p) };
        if ("note" in b) return { note: put(b.note) };
        if ("list" in b) return { list: b.list.map(put) };
        if ("steps" in b) return { steps: b.steps.map(put) };
        return b;
      }),
    })),
  };
}
