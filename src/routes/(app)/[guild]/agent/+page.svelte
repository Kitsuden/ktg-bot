<!--
  The agent: the person says what the server needs, the agent answers with a proposal (kon-dc's
  POST /guilds/:g/assistant), and nothing changes until the person applies the parts they keep.

    ┌ conversation ─────────────────────────────┬ proposal ──────────────────┐
    │ ideas for this server                     │ ☑ Bienvenida  off → on      │
    │ You: greet new members in #general        │   canal  —  → #general      │
    │ Agent: I propose 2 changes                │ ☑ /quiz  new draft          │
    │   ✓ read · ✓ propose · ✓ check (2)        │ [ Apply 2 changes ]         │
    │ [ # channel · @ role · Enter sends ]      │ applied: … [Undo]           │
    └───────────────────────────────────────────┴─────────────────────────────┘

  Applying goes through the ordinary routes (PUT /modules, POST /blueprints/generate + POST
  /blueprints), so permissions, plan checks and audit are the same as a click. Each applied batch
  keeps what it replaced, so Undo puts it back.
-->
<script lang="ts">
  import { replaceState } from "$app/navigation";
  import { page } from "$app/state";
  import {
    Alert,
    Badge,
    Button,
    ChatMessage,
    ChatThread,
    Checkbox,
    DiffView,
    Icon,
    Input,
    PromptInput,
    Select,
    SuggestionChips,
    TaskList,
    ThinkingOrb,
    toast,
    type DiffChange,
    type PromptMentionSource,
    type TaskItem,
  } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import type { AssistantAnswer, AssistantChange, AssistantQuestion, AssistantTurn } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { moduleText } from "#lib/ktg/modules.ts";
  import { SETTING_TITLES_ES } from "#lib/ktg/setting-titles.es.ts";
  import { SETTING_TITLES_PT } from "#lib/ktg/setting-titles.pt.ts";

  const app = useKtg();
  const t = app.t.agent;

  type Turn = { role: "user"; text: string } | { role: "assistant"; answer: AssistantAnswer | null; error?: string; stopped?: boolean };
  /** One applied batch, with what each change replaced. */
  type Applied = {
    at: string;
    undone: boolean;
    changes: Array<
      | { kind: "module"; moduleId: string; label: string; before: { enabled: boolean; config: Record<string, unknown> } }
      | { kind: "command"; blueprintId: string; label: string }
    >;
  };

  let turns = $state<Turn[]>([]);
  let draft = $state(page.url.searchParams.get("q") ?? "");
  let busy = $state(false);
  /** Ids of the changes of the open proposal that will be applied. */
  let picked = $state<string[]>([]);
  let answers = $state<Record<string, string>>({});
  let applying = $state<TaskItem[]>([]);
  let applyBusy = $state(false);
  let history = $state<Applied[]>([]);
  let undoing = $state<string | null>(null);
  /** The person's hand on a run: Stop cancels the question in flight, or the rest of an apply. */
  let controller: AbortController | null = null;
  let stopApply = false;
  /** A proposal the person rejected: it leaves the side panel; nothing changed. */
  let dismissed = $state<AssistantAnswer | null>(null);

  const storeKey = $derived(`ktg-agent-applied-${app.guildId}`);
  $effect(() => {
    try {
      history = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as Applied[];
    } catch {
      history = [];
    }
  });
  function keep(next: Applied[]) {
    history = next.slice(0, 10);
    try {
      localStorage.setItem(storeKey, JSON.stringify(history));
    } catch {
      // Private mode: the list lives as long as the page.
    }
  }

  const noAgent = $derived(app.api.mode === "live" && app.status?.configured.builderAgent === false);
  const latest = $derived.by(() => {
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i];
      if (turn.role === "assistant" && turn.answer) return turn.answer;
    }
    return null;
  });
  const proposal = $derived(latest?.changes.length && latest !== dismissed ? latest : null);

  /** The run's line while it works: which step, of how many, doing what. */
  const progress = $derived.by(() => {
    if (busy) return t.stepOf(2, 3, t.stages.propose);
    if (applyBusy) {
      const i = Math.max(0, applying.findIndex((a) => a.status === "running"));
      return t.applyingOf(i + 1, applying.length, applying[i]?.title ?? "");
    }
    return null;
  });

  function stop() {
    if (busy) controller?.abort();
    if (applyBusy) stopApply = true;
  }

  function reject() {
    if (!proposal) return;
    dismissed = proposal;
    picked = [];
    toast.info(t.rejected);
  }

  function requestChanges() {
    draft = t.changesPrefix;
    // The composer gets the cursor, after the prefix.
    requestAnimationFrame(() => {
      const box = document.querySelector<HTMLTextAreaElement>(".composer textarea");
      box?.focus();
      box?.setSelectionRange(box.value.length, box.value.length);
    });
  }
  const applicable = (c: AssistantChange) => c.kind === "command" || c.problems.length === 0;
  const chosen = $derived(proposal ? proposal.changes.filter((c) => picked.includes(c.id) && applicable(c)) : []);

  // ── Names: channels with #, roles with @, modules in the person's language ──
  const textChannels = $derived((app.channels ?? []).filter((c) => c.kind !== "category" && c.kind !== "voice" && c.kind !== "stage"));
  /** A question about a channel may want a voice one (temporary rooms, a counter): text first, then voice. */
  const answerChannels = $derived([
    ...textChannels.map((c) => ({ value: c.id, label: `#${c.name}` })),
    ...(app.channels ?? []).filter((c) => c.kind === "voice" || c.kind === "stage").map((c) => ({ value: c.id, label: `${c.name} (${app.t.voiceWord})` })),
  ]);
  const mentions = $derived<PromptMentionSource[]>([
    ...(app.channels
      ? [{ trigger: "#", label: t.channels, items: app.channels.filter((c) => c.kind !== "category").map((c) => ({ id: c.id, label: c.name, hint: c.kind === "voice" || c.kind === "stage" ? app.t.voiceWord : undefined })) }]
      : []),
    ...(app.roles ? [{ trigger: "@", label: t.roles, items: app.roles.filter((r) => !r.managed).map((r) => ({ id: r.id, label: r.name, color: r.color ?? undefined })) }] : []),
  ]);
  const channelName = (id: string) => app.channels?.find((c) => c.id === id)?.name;
  const roleName = (id: string) => app.roles?.find((r) => r.id === id)?.name;
  const moduleName = (id: string, fallback: string) => {
    const m = app.module(id);
    return m ? moduleText(m, app.locale).name : fallback;
  };

  function show(value: unknown): string | undefined {
    if (typeof value === "boolean") return value ? t.yes : t.no;
    if (typeof value === "string") {
      const ch = channelName(value);
      if (ch) return `#${ch}`;
      const role = roleName(value);
      if (role) return `@${role}`;
      return undefined;
    }
    if (Array.isArray(value)) return value.map((v) => show(v) ?? (typeof v === "string" ? v : JSON.stringify(v))).join(", ");
    return undefined;
  }

  /** A module change as field changes: its state, then each setting that differs. */
  function fieldsOf(c: Extract<AssistantChange, { kind: "module" }>): DiffChange[] {
    const out: DiffChange[] = [];
    if (c.before.enabled !== c.enabled) out.push({ field: "enabled", label: t.state, before: c.before.enabled ? app.t.on : app.t.off, after: c.enabled ? app.t.on : app.t.off });
    const props = (app.module(c.moduleId)?.configSchema as { properties?: Record<string, { title?: string }> } | undefined)?.properties ?? {};
    for (const key of new Set([...Object.keys(c.before.config), ...Object.keys(c.config)])) {
      const before = c.before.config[key];
      const after = c.config[key];
      if (JSON.stringify(before) === JSON.stringify(after)) continue;
      const title = props[key]?.title ?? key;
      out.push({ field: key, label: ((app.locale === "es" ? SETTING_TITLES_ES[title] : app.locale === "pt" ? SETTING_TITLES_PT[title] : undefined) ?? title).replace(/ id$/i, ""), before, after });
    }
    return out;
  }

  // ── Ideas from what this server has and lacks ──
  const ideas = $derived.by(() => {
    const off = (id: string) => !app.module(id)?.enabled;
    const find = (re: RegExp) => textChannels.find((c) => re.test(c.name))?.name ?? textChannels[0]?.name ?? "general";
    const list: string[] = [];
    if (off("welcome")) list.push(t.ideasFor.welcome(find(/bienven|boas-vindas|welcome/i)));
    if (off("automod")) list.push(t.ideasFor.automod(find(/mod|log/i)));
    if (off("tickets")) list.push(t.ideasFor.tickets);
    if (off("leveling")) list.push(t.ideasFor.leveling(find(/n[ií]ve(l|is)|level/i)));
    if (off("logs")) list.push(t.ideasFor.logs(find(/log|registro/i)));
    if (off("giveaways")) list.push(t.ideasFor.giveaways);
    return [...list.slice(0, 3), t.ideasFor.command];
  });

  // ── Talking to the agent ──
  function historyFor(): AssistantTurn[] {
    return turns.flatMap((turn): AssistantTurn[] => {
      if (turn.role === "user") return [{ role: "user", text: turn.text }];
      if (!turn.answer) return [];
      const asked = turn.answer.questions.map((q) => `- ${q.text}`).join("\n");
      return [{ role: "assistant", text: [turn.answer.reply, asked].filter(Boolean).join("\n") }];
    });
  }

  async function ask(text: string) {
    const prompt = text.trim();
    if (!prompt || busy || !app.guildId) return;
    const earlier = historyFor();
    turns.push({ role: "user", text: prompt });
    turns.push({ role: "assistant", answer: null });
    const at = turns.length - 1;
    busy = true;
    answers = {};
    controller = new AbortController();
    // The top bar shows the agent at work until it answers, fails or is stopped.
    const done = app.working("agent", t.working);
    try {
      const answer = await app.api.assistant(app.guildId, prompt, earlier, controller.signal);
      // Every question starts with an empty answer: a bound field cannot start undefined.
      answers = Object.fromEntries(answer.questions.map((q) => [q.id, ""]));
      turns[at] = { role: "assistant", answer };
      picked = answer.changes.filter(applicable).map((c) => c.id);
    } catch (e) {
      turns[at] = controller?.signal.aborted ? { role: "assistant", answer: null, error: t.stopped, stopped: true } : { role: "assistant", answer: null, error: messageOf(e) };
    } finally {
      done();
      busy = false;
      controller = null;
    }
  }

  // The home's ask bar opens this page with the question in history state (`page.state.ask`): it
  // goes straight to the agent. A URL (`?q=…`) only fills the box; the person presses Send.
  let sentFromHome = false;
  $effect(() => {
    if (sentFromHome || noAgent || !app.guildId) return;
    const q = page.state.ask?.trim();
    if (!q) return;
    sentFromHome = true;
    draft = "";
    // Spent: a reload must not send it again.
    replaceState("", {});
    void ask(q);
  });

  function questionLabel(q: AssistantQuestion, value: string) {
    if (q.kind === "channel") return `#${channelName(value) ?? value}`;
    if (q.kind === "role") return `@${roleName(value) ?? value}`;
    return value;
  }

  function reply(questions: AssistantQuestion[]) {
    const lines = questions.filter((q) => answers[q.id]?.trim()).map((q) => `${q.text} ${questionLabel(q, answers[q.id].trim())}`);
    if (lines.length) void ask(lines.join("\n"));
  }

  function stagesOf(turn: Extract<Turn, { role: "assistant" }>): TaskItem[] {
    const a = turn.answer;
    const failed = !!turn.error;
    const bad = a ? a.changes.filter((c) => c.kind === "module" && c.problems.length).length : 0;
    return [
      { id: "read", title: t.stages.read, status: "done" },
      { id: "propose", title: t.stages.propose, status: a ? "done" : turn.stopped ? "stopped" : failed ? "failed" : "running", meta: a ? t.attempts(a.attempts) : undefined },
      { id: "check", title: t.stages.check, status: a ? "done" : failed ? "pending" : "pending", meta: a?.changes.length ? t.checked(a.changes.length, bad) : undefined },
    ];
  }

  // ── Applying and undoing ──
  async function apply() {
    if (!chosen.length || applyBusy || !app.guildId) return;
    const batch = chosen.map((c) => ({ ...c }));
    applying = batch.map((c) => ({ id: c.id, title: c.kind === "module" ? moduleName(c.moduleId, c.moduleName) : c.name, status: "pending" as const }));
    applyBusy = true;
    stopApply = false;
    const record: Applied = { at: new Date().toISOString(), undone: false, changes: [] };
    let failed = 0;
    for (const [i, c] of batch.entries()) {
      // Stop: what has not started stays as it was.
      if (stopApply) {
        applying[i].status = "skipped";
        applying[i].detail = t.notApplied;
        continue;
      }
      applying[i].status = "running";
      try {
        if (c.kind === "module") {
          await app.saveModule(c.moduleId, c.config, c.enabled);
          record.changes.push({ kind: "module", moduleId: c.moduleId, label: applying[i].title, before: c.before });
        } else {
          const generated = await app.api.generate(c.prompt);
          if (!generated.definition || generated.problems.length) throw new Error(generated.problems.map((p) => `${p.path}: ${p.message}`).join("; ") || t.failed);
          const bp = await app.api.createBlueprint({ name: c.name.replace(/^\//, ""), description: c.prompt.slice(0, 200), definition: generated.definition });
          record.changes.push({ kind: "command", blueprintId: bp.id, label: applying[i].title });
          applying[i].detail = bp.id;
        }
        applying[i].status = "done";
      } catch (e) {
        failed++;
        applying[i].status = "failed";
        applying[i].detail = messageOf(e);
      }
    }
    applyBusy = false;
    if (record.changes.length) keep([record, ...history]);
    picked = picked.filter((id) => !batch.some((c) => c.id === id && applying.find((a) => a.id === id)?.status === "done"));
    if (stopApply) toast.info(t.stoppedApply);
    else if (failed) toast.error(t.applyFailed);
    else toast.success(t.applied(record.changes.length));
    stopApply = false;
  }

  async function undo(entry: Applied) {
    if (!app.guildId || undoing) return;
    undoing = entry.at;
    try {
      for (const c of [...entry.changes].reverse()) {
        if (c.kind === "module") await app.saveModule(c.moduleId, c.before.config, c.before.enabled);
        else await app.api.deleteBlueprint(c.blueprintId).catch(() => undefined);
      }
      keep(history.map((h) => (h.at === entry.at ? { ...h, undone: true } : h)));
      toast.success(t.undoneToast);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      undoing = null;
    }
  }

  const when = (iso: string) => new Date(iso).toLocaleString(app.locale, { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });
</script>

<svelte:head><title>{t.title} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1><span class="spark" aria-hidden="true"><Icon name="sparkle" size={22} /></span>{t.title}</h1>
  </div>
</header>

{#if noAgent}
  <Alert variant="warning">{t.noAgent}</Alert>
{/if}

<div class="agent">
  <section class="talk k-cut ta-cut" aria-label={t.title}>
    <ChatThread label={t.title} class="thread">
      {#if !turns.length}
        <div class="ideas">
          <h2 class="k-section-title">{t.ideas}</h2>
          <SuggestionChips suggestions={ideas} label={t.ideas} singleUse={false} disabled={busy || noAgent} onSelect={(s) => ask(s)} />
        </div>
      {/if}
      {#each turns as turn, i (i)}
        {#if turn.role === "user"}
          <ChatMessage role="user" author={t.you} content={turn.text} />
        {:else}
          <ChatMessage role="assistant" author={t.name} pending={!turn.answer && !turn.error} pendingLabel={t.working}>
            {#if turn.stopped}
              <p class="stopped">{turn.error}</p>
            {:else if turn.error}
              <p class="error">{t.failed}: {turn.error}</p>
            {:else if turn.answer}
              <p class="reply">{turn.answer.reply}</p>
              {#if turn.answer.questions.length}
                <form class="questions" onsubmit={(e) => { e.preventDefault(); reply(turn.answer!.questions); }}>
                  {#each turn.answer.questions as q (q.id)}
                    <div class="question">
                      <span aria-hidden="true">{q.text}</span>
                      {#if q.kind === "channel" && app.channels}
                        <Select bind:value={answers[q.id]} aria-label={q.text} placeholder={t.answerPick} options={answerChannels} />
                      {:else if q.kind === "role" && app.roles}
                        <Select bind:value={answers[q.id]} aria-label={q.text} placeholder={t.answerPick} options={app.roles.filter((r) => !r.managed).map((r) => ({ value: r.id, label: `@${r.name}` }))} />
                      {:else if q.kind === "choice" && q.options?.length}
                        <Select bind:value={answers[q.id]} aria-label={q.text} placeholder={t.answerPick} options={q.options.map((o) => ({ value: o, label: o }))} />
                      {:else}
                        <Input bind:value={answers[q.id]} aria-label={q.text} />
                      {/if}
                    </div>
                  {/each}
                  <div><Button type="submit" size="sm" variant="secondary" disabled={busy || i !== turns.length - 1}>{t.answer}</Button></div>
                </form>
              {/if}
            {/if}
          </ChatMessage>
          <TaskList tasks={stagesOf(turn)} label={t.run} labels={t.stageWords} class="stages" />
        {/if}
      {/each}
    </ChatThread>
    <div class="composer">
      {#if progress}
        <div class="progress k-enter" role="status">
          {#if busy}<ThinkingOrb state="thinking" size={28} dots={180} class="orb" />{/if}
          <span class="progress-text k-readout">{progress}</span>
          <Button size="sm" variant="outline" onclick={stop}><span class="stop-mark" aria-hidden="true"></span>{t.stop}</Button>
        </div>
      {/if}
      <!-- The moving border says the agent is working (surface.css). -->
      <div class="prompt-frame k-live-border" class:is-live={busy || applyBusy}>
        <PromptInput bind:value={draft} {mentions} loading={busy} disabled={noAgent} placeholder={t.placeholder} ariaLabel={t.composer} onSend={(text) => ask(text)} />
      </div>
    </div>
  </section>

  <aside class="side">
    <section class="proposal k-cut ta-cut" aria-labelledby="proposal-title">
      <h2 id="proposal-title" class="k-section-title">
        {t.proposal}
        {#if proposal}<Badge size="sm" variant="accent-2">{proposal.changes.length}</Badge>{/if}
      </h2>
      {#if !proposal}
        <p class="empty">{t.proposalEmpty}</p>
      {:else}
        <ul class="changes">
          {#each proposal.changes as c (c.id)}
            {@const title = c.kind === "module" ? moduleName(c.moduleId, c.moduleName) : c.name}
            <li class="change k-cut ta-cut k-cut-sm ta-cut-sm" class:on={picked.includes(c.id) && applicable(c)} class:bad={!applicable(c)}>
              <div class="change-head">
                <Checkbox
                  bind:checked={() => picked.includes(c.id) && applicable(c), (on) => (picked = on ? [...picked, c.id] : picked.filter((id) => id !== c.id))}
                  disabled={!applicable(c) || applyBusy}
                  ariaLabel={t.include(title)}
                />
                <span class="change-title">
                  <Icon name={c.kind === "module" ? "chip" : "slash"} size={16} />
                  {title}
                </span>
                {#if c.kind === "module"}
                  <a class="change-link" href={app.href(`modules/${c.moduleId}`)}>{app.t.open}</a>
                {/if}
              </div>
              {#if c.why}<p class="why"><span>{t.why}:</span> {c.why}</p>{/if}
              {#if c.kind === "module"}
                <DiffView changes={fieldsOf(c)} compact format={(v) => show(v)} beforeLabel={t.before} afterLabel={t.after} />
                {#if c.problems.length}
                  <div class="problems" role="note">
                    <p>{t.problems}</p>
                    <ul>{#each c.problems as p (p.path + p.message)}<li><code>{p.path}</code> {p.message}</li>{/each}</ul>
                  </div>
                {/if}
              {:else}
                <p class="note"><Badge size="sm" variant="accent">{t.newCommand}</Badge></p>
                <p class="prompt">{c.prompt}</p>
              {/if}
            </li>
          {/each}
        </ul>
        <!-- Approve, edit or reject: nothing changes until Apply. -->
        <div class="apply">
          <Button variant="ghost" disabled={applyBusy} onclick={reject}>{t.reject}</Button>
          <Button variant="outline" disabled={applyBusy || busy} onclick={requestChanges}>{t.requestChanges}</Button>
          <Button variant="primary" loading={applyBusy} disabled={!chosen.length} onclick={apply}>{t.apply(chosen.length)}</Button>
        </div>
        {#if applying.length}
          <TaskList tasks={applying} label={t.applyTitle} labels={t.stageWords} class="applying">
            {#snippet details(task)}
              {#if task.status === "done" && task.detail}
                <a href={app.href(`commands/${task.detail}`)}>{t.openDraft}</a>
              {:else if task.detail}
                <span class="error">{task.detail}</span>
              {/if}
            {/snippet}
          </TaskList>
        {/if}
      {/if}
    </section>

    {#if history.length}
      <section class="history k-cut ta-cut" aria-labelledby="history-title">
        <h2 id="history-title" class="k-section-title">{t.history}</h2>
        <ul>
          {#each history as entry (entry.at)}
            <li>
              <span class="when k-mono">{when(entry.at)}</span>
              <span class="what">{entry.changes.map((c) => c.label).join(", ")}</span>
              {#if entry.undone}
                <Badge size="sm">{t.undone}</Badge>
              {:else}
                <Button size="sm" variant="ghost" loading={undoing === entry.at} disabled={!!undoing} onclick={() => undo(entry)}>{undoing === entry.at ? t.undoing : t.undo}</Button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </aside>
</div>

<style>
  h1 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .spark {
    display: inline-grid;
    color: rgb(var(--ta-accent-2));
    filter: drop-shadow(0 0 8px rgb(var(--ta-accent-2) / 0.6));
  }

  /* Two columns on wide screens: the conversation fills the height, the proposal scrolls beside it. */
  .agent {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(20rem, 26rem);
    gap: 1.25rem;
    align-items: start;
  }
  .talk {
    --k-edge: var(--ta-accent-2);
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    height: calc(100dvh - var(--k-top) - 12rem);
    min-height: 26rem;
    background: rgb(var(--ta-surface) / 0.85);
  }
  .talk :global(.thread) {
    padding: 1rem 1.25rem;
    min-height: 0;
  }
  .composer {
    padding: 0.75rem 1rem 1rem;
    border-top: 1px solid rgb(var(--ta-border));
  }
  .ideas {
    display: grid;
    gap: 0.25rem;
    margin-bottom: 1rem;
  }
  .reply {
    margin: 0;
    line-height: 1.55;
  }
  .error {
    margin: 0;
    color: rgb(var(--ta-danger));
  }
  .talk :global(.stages) {
    margin: 0.25rem 0 1rem 2.75rem;
    font-size: 0.8125rem;
  }
  .questions {
    display: grid;
    gap: 0.75rem;
    margin-top: 0.75rem;
    padding: 0.75rem;
    border: 1px dashed rgb(var(--ta-warning) / 0.5);
    border-radius: var(--ta-radius);
  }
  .question {
    display: grid;
    gap: 0.375rem;
    font-size: 0.875rem;
  }

  .side {
    display: grid;
    gap: 1.25rem;
    position: sticky;
    top: 0.5rem;
  }
  .proposal,
  .history {
    --k-edge: var(--ta-accent-2);
    padding: 1rem 1.125rem 1.125rem;
    background: rgb(var(--ta-surface) / 0.85);
  }
  .proposal h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .empty {
    margin: 0;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
  }
  .changes {
    display: grid;
    gap: 0.75rem;
    margin: 0 0 1rem;
    padding: 0;
    list-style: none;
    max-height: calc(100dvh - var(--k-top) - 20rem);
    overflow-y: auto;
  }
  .change {
    --k-edge: var(--ta-border);
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 0.875rem;
    background: rgb(var(--ta-bg) / 0.6);
  }
  .change.on {
    --k-edge: var(--ta-accent);
  }
  .change.bad {
    --k-edge: var(--ta-warning);
  }
  .change-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .change-title {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    flex: 1;
    min-width: 0;
    font-family: var(--k-font-display);
    font-weight: 600;
  }
  .change-link {
    font-size: 0.8125rem;
    color: rgb(var(--ta-accent));
  }
  .why {
    margin: 0;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .why span {
    color: rgb(var(--ta-text));
  }
  .prompt {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.5;
    color: rgb(var(--ta-text-dim));
  }
  .note {
    margin: 0;
  }
  .problems {
    font-size: 0.8125rem;
    color: rgb(var(--ta-warning));
  }
  .problems p,
  .problems ul {
    margin: 0;
  }
  .problems ul {
    padding-left: 1.1rem;
  }
  .apply {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  /* The run's line: which step, of how many, and Stop. */
  .progress {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }
  .progress :global(.orb) {
    flex: none;
  }
  .progress-text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.875rem;
    color: rgb(var(--ta-accent-2));
  }
  .stop-mark {
    width: 0.625rem;
    height: 0.625rem;
    margin-right: 0.375rem;
    border-radius: 2px;
    background: currentColor;
  }
  .prompt-frame {
    border-radius: var(--ta-radius-lg);
  }
  .stopped {
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
  .proposal :global(.applying) {
    margin-top: 0.75rem;
    font-size: 0.875rem;
  }
  .history ul {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .history li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
    font-size: 0.8125rem;
  }
  .when {
    color: rgb(var(--ta-text-dim));
  }
  .what {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1100px) {
    .agent {
      grid-template-columns: minmax(0, 1fr);
    }
    .side {
      position: static;
    }
    .changes {
      max-height: none;
    }
  }
  @media (max-width: 640px) {
    .talk {
      height: calc(100dvh - var(--k-top) - 9rem - var(--k-dock-space, 0px));
      min-height: 22rem;
    }
  }
</style>
