/**
 * The demo: the same `DcApi`, in memory, for when no Kitsuden is set (`KITSUDEN_API_URL` empty).
 *
 * The step catalog is kon-dc's real one (`demo-steps.json`, dumped from `stepCatalog()`), so the
 * forms are the ones a live installation shows. Validation here only catches the common mistakes;
 * the real check is the server's.
 */

import type { DcApi } from "./api";
import { demoServerApi } from "./demo-server";
import catalog from "./demo-steps.json";
import type { Blueprint, Definition, Generated, Guild, Problem, Step, StepEntry, Template, Validation } from "./types";

const CHANNEL = "123456789012345678";
const ROLE_TEKKEN = "333333333333333301";
const ROLE_2XKO = "333333333333333302";
const ROLE_SF6 = "333333333333333303";

export const DEMO_DEFINITION: Definition = {
  commands: [
    {
      name: "daily",
      description: "Reclama tus monedas del día",
      steps: [
        { do: "cooldown", seconds: 86400, per: "user", message: "Vuelve en {{cooldown.left}}." },
        { do: "wallet_add", currency: "coins", amount: 100, saveAs: "balance" },
        { do: "reply", content: "+100 monedas, {{user.mention}}. Ahora tienes {{var.balance|number}}." },
        { do: "item_add", item: "badge-streak", quantity: 1, if: { left: "{{var.balance}}", op: "gte", right: "5000" } },
      ],
    },
    {
      name: "rank",
      description: "Muestra tu tarjeta de nivel",
      steps: [
        { do: "cooldown", seconds: 10, per: "user" },
        { do: "card", kind: "rank" },
      ],
    },
    {
      name: "lfg",
      description: "Busca grupo",
      options: [{ name: "game", description: "Qué juego", type: "string", required: true }],
      steps: [
        {
          do: "send_message",
          channelId: "$channel",
          content: "{{user.mention}} busca grupo en **{{option.game}}**. Pulsa Unirme para jugar.",
        },
        { do: "reply", content: "Publicado. Suerte en la partida.", ephemeral: true },
      ],
    },
  ],
  panels: [
    {
      id: "mains",
      content: "Elige los juegos que juegas. Pulsa otra vez para quitarte el rol.",
      embeds: [{ title: "Tus juegos", description: "Cada rol abre los canales de su juego.", color: 0x4fd8eb }],
      components: [
        [
          { type: "button", id: "tekken", label: "Tekken 8", style: "primary", steps: [{ do: "toggle_role", roleId: ROLE_TEKKEN, saveAs: "change" }, { do: "reply", content: "Tekken 8: {{var.change}}", ephemeral: true }] },
          { type: "button", id: "twoxko", label: "2XKO", style: "secondary", steps: [{ do: "toggle_role", roleId: ROLE_2XKO, saveAs: "change" }, { do: "reply", content: "2XKO: {{var.change}}", ephemeral: true }] },
          { type: "button", id: "sf6", label: "Street Fighter 6", style: "secondary", steps: [{ do: "toggle_role", roleId: ROLE_SF6, saveAs: "change" }, { do: "reply", content: "Street Fighter 6: {{var.change}}", ephemeral: true }] },
        ],
      ],
    },
  ],
  modals: [
    {
      id: "feedback",
      title: "¿Qué tal el evento?",
      inputs: [{ id: "text", label: "Tu opinión", style: "paragraph", required: true }],
      steps: [
        { do: "send_message", channelId: CHANNEL, content: "Nueva opinión de {{user.name}}: {{input.text}}" },
        { do: "reply", content: "Gracias, leemos todas las respuestas.", ephemeral: true },
      ],
    },
  ],
  triggers: [
    {
      on: "member_join",
      steps: [
        {
          do: "send_message",
          channelId: CHANNEL,
          embeds: [{ title: "Te damos la bienvenida a {{server.name}}", description: "{{user.mention}}, elige tus juegos en #roles y saluda.", color: 0xa68bff }],
        },
        { do: "wallet_add", currency: "coins", amount: 250, saveAs: "balance" },
      ],
    },
    {
      on: "schedule",
      schedule: { at: "19:00", days: ["fri"], timezone: "America/Lima" },
      steps: [{ do: "send_message", channelId: CHANNEL, content: "El lobby del viernes abre en una hora. Usa /lfg para buscar grupo." }],
    },
  ],
};

const now = () => new Date().toISOString();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LOCAL_ID = /^[a-z0-9_-]{1,32}$/;

const STEPS = catalog as unknown as StepEntry[];
const KNOWN = new Set(STEPS.map((s) => s.do));

/** The usual mistakes, with the server's paths: the real check is `POST /blueprints/validate`. */
export function demoValidate(def: Definition): Validation {
  const problems: Problem[] = [];
  const checkSteps = (path: string, steps: unknown) => {
    if (!Array.isArray(steps) || steps.length === 0) return problems.push({ path: `${path}.steps`, message: "Add at least one step" });
    if (steps.length > 25) problems.push({ path: `${path}.steps`, message: "At most 25 steps" });
    steps.forEach((s, i) => {
      const step = s as Record<string, unknown>;
      if (!KNOWN.has(String(step.do))) problems.push({ path: `${path}.steps.${i}.do`, message: `Unknown step "${step.do}"` });
      if (step.do === "open_modal" && !(def.modals ?? []).some((m) => m.id === step.modal)) problems.push({ path: `${path}.steps.${i}.modal`, message: `No form called "${step.modal}"` });
      if (step.do === "post_panel" && !(def.panels ?? []).some((p) => p.id === step.panel)) problems.push({ path: `${path}.steps.${i}.panel`, message: `No panel called "${step.panel}"` });
      if (step.do === "open_modal" && steps.length > 1) problems.push({ path: `${path}.steps.${i}`, message: "Opening a form must be the only step" });
    });
  };
  const names = new Set<string>();
  (def.commands ?? []).forEach((c, i) => {
    if (!/^[a-z0-9_-]{1,32}$/.test(c.name)) problems.push({ path: `commands.${i}.name`, message: "Lowercase letters, digits, _ and - (up to 32)" });
    if (names.has(c.name)) problems.push({ path: `commands.${i}.name`, message: `Two commands are called /${c.name}` });
    names.add(c.name);
    if (!c.description) problems.push({ path: `commands.${i}.description`, message: "Required for slash commands" });
    if (c.subcommands?.length) c.subcommands.forEach((s, j) => checkSteps(`commands.${i}.subcommands.${j}`, s.steps));
    else checkSteps(`commands.${i}`, c.steps);
  });
  (def.panels ?? []).forEach((p, i) => {
    if (!LOCAL_ID.test(p.id)) problems.push({ path: `panels.${i}.id`, message: "Lowercase letters, digits, _ and - (up to 32)" });
    (p.components ?? []).forEach((row, r) => row.forEach((c, k) => c.type !== "link" && checkSteps(`panels.${i}.components.${r}.${k}`, c.steps)));
  });
  (def.modals ?? []).forEach((m, i) => checkSteps(`modals.${i}`, m.steps));
  (def.triggers ?? []).forEach((t, i) => {
    if (t.on === "schedule" && !t.schedule?.at && !t.schedule?.everyMinutes) problems.push({ path: `triggers.${i}.schedule`, message: "A schedule has `everyMinutes` or `at`, one of the two" });
    if (t.on === "kon_event" && !t.event) problems.push({ path: `triggers.${i}.event`, message: "Which event: <kon>:<event>, e.g. blog:post:published" });
    if (t.match?.roleId && t.on !== "role_add" && t.on !== "role_remove") problems.push({ path: `triggers.${i}.match`, message: "match.roleId only applies to role_add and role_remove" });
    checkSteps(`triggers.${i}`, t.steps);
  });
  const valid = problems.length === 0;
  return {
    valid,
    problems,
    summary: valid
      ? {
          commands: def.commands?.length ?? 0,
          triggers: def.triggers?.length ?? 0,
          modals: def.modals?.length ?? 0,
          panels: def.panels?.length ?? 0,
          components: (def.panels ?? []).reduce((n, p) => n + (p.components ?? []).flat().length, 0),
        }
      : null,
  };
}

/** What the demo "model" writes: a small blueprint that fits the words it was given. */
function demoGenerate(prompt: string): Definition {
  const p = prompt.toLowerCase();
  const def: Definition = { commands: [], triggers: [] };
  if (/welcome|bienven|join|entra/.test(p))
    def.triggers!.push({ on: "member_join", steps: [{ do: "send_message", channelId: CHANNEL, content: "¡Hola, {{user.mention}}! Lee #reglas y elige un rol." }] });
  if (/coin|moneda|econom|daily|diari/.test(p))
    def.commands!.push({
      name: "daily",
      description: "Reclama tus monedas del día",
      steps: [
        { do: "cooldown", seconds: 86400, per: "user" },
        { do: "wallet_add", currency: "coins", amount: 50, saveAs: "balance" },
        { do: "reply", content: "+50 coins. Balance: {{var.balance|number}}" },
      ],
    });
  if (/ticket|soporte|support|help|ayuda/.test(p))
    def.commands!.push({
      name: "ticket",
      description: "Abre un ticket privado",
      steps: [
        { do: "create_thread", name: "ticket-{{user.name}}", private: true, saveAs: "thread" },
        { do: "reply", content: "Tu ticket está abierto: {{var.thread}}", ephemeral: true },
      ],
    });
  if (!def.commands!.length && !def.triggers!.length)
    def.commands!.push({ name: "hello", description: "Saluda", steps: [{ do: "reply", content: "¡Hola, {{user.mention}}!", ephemeral: true }] });
  return def;
}

/**
 * What the demo "model" does to an open bot when asked for a change. A real Kitsuden asks the
 * server's agent (POST /blueprints/generate with `base`); this follows a few rules so the review
 * on the canvas (new, changed, removed) can be tried offline.
 */
function demoEdit(prompt: string, base: Definition): Definition {
  const def = clone(base);
  const p = prompt.toLowerCase();
  const command = (def.commands ?? []).find((c) => p.includes(`/${c.name}`)) ?? def.commands?.[0];
  if (!command) return demoGenerate(prompt);
  const steps = (command.steps ??= []);
  let touched = false;
  const amount = /(\d{1,6})\s*(monedas|coins|moneda|coin)/.exec(p) ?? /(?:da|dar|give|sube|raise)\D{0,12}(\d{1,6})/.exec(p);
  const wallet = steps.find((s) => s.do === "wallet_add") as (Step & { amount?: number }) | undefined;
  if (amount && wallet) {
    const n = Number(amount[1]);
    wallet.amount = n;
    const reply = steps.find((s) => s.do === "reply") as (Step & { content?: string }) | undefined;
    if (reply?.content) reply.content = reply.content.replace(/\+\d+/, `+${n}`);
    touched = true;
  }
  const hours = /(\d{1,3})\s*(h\b|horas?|hours?)/.exec(p);
  if (hours) {
    const seconds = Number(hours[1]) * 3600;
    const cooldown = steps.find((s) => s.do === "cooldown") as (Step & { seconds?: number }) | undefined;
    if (cooldown) cooldown.seconds = seconds;
    else steps.unshift({ do: "cooldown", seconds, per: "user" } as Step);
    touched = true;
  }
  if (/quita|elimina|borra|remove|delete|sin /.test(p)) {
    const kind = /insignia|badge|item/.test(p) ? "item_add" : /cooldown|espera/.test(p) ? "cooldown" : /respuesta|reply/.test(p) ? "reply" : null;
    const at = kind ? steps.findIndex((s) => s.do === kind) : -1;
    if (at >= 0) {
      steps.splice(at, 1);
      touched = true;
    }
  }
  const quoted = /["“]([^"”]{2,200})["”]/.exec(prompt)?.[1];
  if (quoted || /mensaje privado|dm|al privado|direct message/.test(p) || !touched) {
    steps.push(
      quoted && !/dm|privado|direct/.test(p)
        ? ({ do: "reply", content: quoted, ephemeral: true } as Step)
        : ({ do: "dm", content: quoted ?? "¡Gracias por jugar, {{user.name}}! Nos vemos mañana." } as Step)
    );
  }
  return def;
}

export function demoDcApi(): DcApi {
  const t = now();
  const blueprints: Blueprint[] = [
    { id: "8f0c2a3e-0b5a-4c5e-9d11-7a1f2c3b4d5e", name: "Arena Lab bot", description: "Monedas, roles de juegos, LFG y el lobby del viernes", status: "draft", revision: 12, definition: clone(DEMO_DEFINITION), createdAt: t, updatedAt: t },
    {
      id: "2b9d7c61-4e3a-4f0b-8c2d-5e6f7a8b9c0d",
      name: "Formulario de opiniones",
      description: "Un botón que abre un formulario; las respuestas llegan a un canal del staff",
      status: "published",
      revision: 3,
      definition: { commands: [{ name: "feedback", description: "Cuéntale algo al staff", steps: [{ do: "open_modal", modal: "feedback" }] }], modals: clone(DEMO_DEFINITION.modals) },
      createdAt: t,
      updatedAt: t,
    },
  ];
  const guilds: Guild[] = [
    { id: "900000000000000001", name: "Arena Lab", leftAt: null, createdAt: t },
    { id: "900000000000000002", name: "Friday Night Fights", leftAt: null, createdAt: t },
  ];
  const templates: Template[] = [
    { id: "feedback-form", name: "Formulario de opiniones", description: "Un formulario para los miembros; las respuestas van a un canal", needs: { kons: [], scopes: [] } },
    { id: "loot-box", name: "Caja de botín", description: "Gasta monedas en abrir una caja con premios de distinta rareza", needs: { kons: [], scopes: [] } },
    { id: "quiz", name: "Trivia", description: "Preguntas con botones; acertar da XP", needs: { kons: [], scopes: [] } },
    { id: "broadcast-booth", name: "Cabina de transmisión", description: "Maneja el marcador de un stream desde Discord", needs: { kons: ["kon-broadcast"], scopes: ["kon:broadcast:write"] } },
  ];
  const find = (id: string) => {
    const b = blueprints.find((x) => x.id === id);
    if (!b) throw new Error("No such blueprint");
    return b;
  };

  return {
    ...demoServerApi(guilds, blueprints),
    mode: "demo",
    status: async () => ({
      configured: { publicKey: true, applicationId: true, botToken: true, kitsudenApi: true },
      interactionsUrl: "https://bot.example.com/api/dc/interactions",
      inviteUrl: "https://discord.com/oauth2/authorize?client_id=123456789012345678&scope=bot%20applications.commands",
      disabledModules: [],
      stats: { interactions: 1284, gatewayEvents: 52310, konEvents: 87, dropped: 0, lastBatchAt: new Date(Date.now() - 4000).toISOString() },
    }),
    guilds: async () => clone(guilds),
    blueprints: async () => clone(blueprints),
    blueprint: async (id) => clone(find(id)),
    createBlueprint: async (input) => {
      const b: Blueprint = { id: crypto.randomUUID(), name: input.name, description: input.description ?? null, status: "draft", revision: 1, definition: clone(input.definition), createdAt: now(), updatedAt: now() };
      blueprints.unshift(b);
      return clone(b);
    },
    saveBlueprint: async (id, patch) => {
      await wait(250);
      const b = find(id);
      if (patch.definition) {
        const check = demoValidate(patch.definition);
        if (!check.valid) throw new Error(`${check.problems[0].path}: ${check.problems[0].message}`);
        b.definition = clone(patch.definition);
        b.revision += 1;
      }
      Object.assign(b, { ...patch, definition: b.definition, updatedAt: now() });
      return clone(b);
    },
    steps: async () => clone(STEPS),
    templates: async () => clone(templates),
    installTemplate: async (id, name) => {
      const tpl = templates.find((x) => x.id === id);
      const b: Blueprint = {
        id: crypto.randomUUID(),
        name: name || tpl?.name || id,
        description: tpl?.description ?? null,
        status: "draft",
        revision: 1,
        definition: { commands: [{ name: id.replace(/[^a-z0-9_-]/g, "").slice(0, 32) || "start", description: tpl?.description.slice(0, 100) ?? "Start", steps: [{ do: "reply", content: `${tpl?.name ?? id} is ready.`, ephemeral: true }] }] },
        createdAt: now(),
        updatedAt: now(),
      };
      blueprints.unshift(b);
      return clone(b);
    },
    validate: async (definition) => demoValidate(definition),
    generate: async (prompt, base): Promise<Generated> => {
      await wait(1600);
      return { definition: base ? demoEdit(prompt, base) : demoGenerate(prompt), problems: [], attempts: 1 };
    },
    enableOnServer: async () => {
      await wait(450);
    },
    syncCommands: async (guildId) => {
      await wait(650);
      void guildId;
      return blueprints.filter((b) => b.status === "published").flatMap((b) => (b.definition.commands ?? []).map((c) => ({ name: c.name, description: c.description })));
    },
    deleteBlueprint: async (id) => {
      const i = blueprints.findIndex((b) => b.id === id);
      if (i >= 0) blueprints.splice(i, 1);
    },
  };
}
