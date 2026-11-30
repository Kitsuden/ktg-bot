<!--
  What members get, drawn the way a chat client shows a bot's messages: who can see it, the text
  with its placeholders filled from sample values, embeds, card images, polls and buttons. For a
  panel's button, the panel itself comes first, as it sits in the channel. Below it, the trace says
  which steps ran, which a condition skipped, and where a run stopped.
-->
<script lang="ts">
  import { EventFeed, type FeedEvent, type FeedTone } from "tallao";

  import { panelPreview, type PreviewMessage } from "#lib/dc/model.ts";

  import type { Studio } from "./state.svelte";

  let { studio }: { studio: Studio } = $props();
  const t = $derived(studio.t);

  const panel = $derived(studio.entry ? panelPreview(studio.def, studio.entry.key) : null);
  const done = $derived(studio.sim != null && studio.pulse != null && studio.pulse >= studio.steps.length);
  // Walking the run step by step shows what the bot had said up to that step.
  const upTo = $derived(studio.replay != null ? (studio.sim?.trace[studio.replay]?.said ?? 0) : null);
  const messages = $derived(upTo != null ? (studio.sim?.messages ?? []).slice(0, upTo) : done ? (studio.sim?.messages ?? []) : []);
  const modal = $derived(done ? (studio.sim?.modal ?? null) : null);

  const trace: FeedEvent[] = $derived(
    (studio.sim?.trace ?? [])
      .filter((l) => studio.pulse != null && l.index <= studio.pulse)
      .map((l) => ({
        id: l.index,
        title: `${l.index + 1}. ${studio.byDo.get(studio.steps[l.index]?.do ?? "")?.label ?? studio.steps[l.index]?.do ?? ""}`,
        detail: l.note,
        tone: (l.outcome === "ran" ? "success" : l.outcome === "stopped" ? "warning" : "default") as FeedTone,
        time: l.outcome === "ran" ? t.ran : l.outcome === "skipped" ? t.skipped : t.stopped,
      }))
      .reverse()
  );

  const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  /** Escaped first, then a little chat markdown: **bold**, *italic*, `code`, mentions. */
  function md(s: string): string {
    return escape(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, "$1<em>$2</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/(^|\s)([@#][a-z0-9_.-]+)/gi, '$1<span class="mention">$2</span>')
      .replace(/\n/g, "<br>");
  }

  const time = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" }).format(new Date());

  function whereText(m: PreviewMessage) {
    if (m.ephemeral) return t.onlyYou;
    return m.where === "dm" ? t.inDm : m.where === "update" ? t.updated : m.where === "channel" ? t.inChannel : null;
  }
</script>

{#snippet message(m: PreviewMessage)}
  <article class="msg" class:ephemeral={m.ephemeral}>
    <span class="avatar" aria-hidden="true">
      <svg viewBox="0 0 32 32"><path d="M16 7v5M16 20v5M10 16h12" /><circle cx="16" cy="16" r="3.4" /></svg>
    </span>
    <div class="msg-body">
      <p class="who"><strong>{t.botName}</strong><span class="app">{t.app}</span><time>{time}</time></p>
      {#if m.content}<p class="content">{@html md(m.content)}</p>{/if}
      {#each m.embeds as e, i (i)}
        <div class="embed" style:--bar={e.color ?? "rgb(var(--ta-accent))"}>
          {#if e.title}<p class="embed-title">{@html md(e.title)}</p>{/if}
          {#if e.description}<p class="embed-desc">{@html md(e.description)}</p>{/if}
          {#if e.fields.length}
            <div class="fields">
              {#each e.fields as f, j (j)}
                <div class="field" class:inline={f.inline}><p class="f-name">{f.name}</p><p>{@html md(f.value)}</p></div>
              {/each}
            </div>
          {/if}
          {#if e.footer}<p class="embed-foot">{e.footer}</p>{/if}
        </div>
      {/each}
      {#if m.card}
        <figure class="card" aria-label={t.card(m.card)}>
          <svg viewBox="0 0 440 140" role="img" aria-hidden="true">
            <defs>
              <linearGradient id="cardbg" x1="0" x2="1"><stop offset="0" stop-color="#18213a" /><stop offset="1" stop-color="#241b44" /></linearGradient>
            </defs>
            <rect width="440" height="140" rx="14" fill="url(#cardbg)" />
            <circle cx="70" cy="70" r="40" fill="#0c1222" stroke="#4fd8eb" stroke-width="3" />
            <text x="70" y="78" text-anchor="middle" font-size="22" fill="#e7ecf7" font-family="Inter Variable, sans-serif" font-weight="600">N</text>
            <text x="130" y="52" font-size="20" fill="#e7ecf7" font-family="Inter Variable, sans-serif" font-weight="600">nova</text>
            <text x="410" y="52" text-anchor="end" font-size="15" fill="#8f9ab8" font-family="Inter Variable, sans-serif">Level 14 · #3</text>
            <rect x="130" y="76" width="280" height="12" rx="6" fill="#26324f" />
            <rect x="130" y="76" width="196" height="12" rx="6" fill="#4fd8eb" />
            <text x="130" y="112" font-size="13" fill="#8f9ab8" font-family="JetBrains Mono Variable, monospace">7,120 / 10,000 XP</text>
          </svg>
        </figure>
      {/if}
      {#if m.poll}
        <div class="poll">
          <p class="embed-title">{m.poll.question}</p>
          {#each m.poll.answers as a (a)}<p class="answer">{a}</p>{/each}
        </div>
      {/if}
      {#each m.rows as row, r (r)}
        <div class="row">
          {#each row as c, k (k)}
            {#if c.type === "select"}
              <span class="select">{c.label}<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></span>
            {:else}
              <span class="btn" data-style={c.style}>{c.label}</span>
            {/if}
          {/each}
        </div>
      {/each}
      {#if whereText(m)}<p class="where">{whereText(m)}</p>{/if}
    </div>
  </article>
{/snippet}

<div class="preview">
  <div class="screen">
    <p class="channel"><span aria-hidden="true">#</span> general</p>
    {#if panel}
      <p class="caption">{t.panelAsPosted}</p>
      {@render message(panel)}
    {/if}
    {#if messages.length || modal}
      {#if panel}<p class="caption">{t.afterRun}</p>{/if}
      {#each messages as m, i (i)}{@render message(m)}{/each}
      {#if modal}
        <div class="modal">
          <p class="modal-title">{t.formOpens}: {modal.title}</p>
          {#each modal.inputs as i (i.id)}
            <p class="input-label">{i.label}{#if i.required}<span aria-hidden="true"> *</span>{/if}</p>
            <div class="input" class:tall={i.style === "paragraph"}></div>
          {/each}
        </div>
      {/if}
    {:else if !panel}
      <p class="hint">{studio.running ? t.simulating : t.previewEmpty}</p>
    {/if}
  </div>

  {#if trace.length}
    <h3>{t.trace}</h3>
    <EventFeed events={trace} ariaLabel={t.trace} />
  {/if}
</div>

<style>
  .preview {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .screen {
    padding: 0.75rem 0.875rem 1rem;
    color: rgb(var(--st-discord-text));
    background: rgb(var(--st-discord-bg));
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius-lg);
    font-size: 0.9375rem;
  }
  .channel {
    margin: 0 0 0.75rem;
    padding-bottom: 0.625rem;
    font-weight: 600;
    border-bottom: 1px solid rgb(var(--ta-border) / 0.7);
  }
  .channel span {
    color: rgb(var(--ta-text-dim));
    margin-right: 0.125rem;
  }
  .caption {
    margin: 0.75rem 0 0.375rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
  }
  .hint {
    margin: 1.5rem 0.25rem;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
  }
  .msg {
    display: grid;
    grid-template-columns: 2.5rem minmax(0, 1fr);
    gap: 0.75rem;
    padding: 0.375rem 0.25rem;
    border-radius: var(--ta-radius-sm);
  }
  .msg.ephemeral {
    background: rgb(var(--st-discord-blurple) / 0.08);
  }
  .avatar {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    background: linear-gradient(140deg, #1b2540, #2a2160);
  }
  .avatar svg {
    width: 1.5rem;
    height: 1.5rem;
    fill: none;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke: #4fd8eb;
  }
  .msg-body {
    min-width: 0;
  }
  .msg-body p {
    margin: 0;
  }
  .who {
    display: flex;
    align-items: baseline;
    gap: 0.375rem;
  }
  .app {
    padding: 0 0.3125rem;
    font-size: 0.625rem;
    font-weight: 700;
    line-height: 1rem;
    color: #fff;
    background: rgb(var(--st-discord-blurple));
    border-radius: 3px;
  }
  time {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .content {
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .content :global(.mention),
  .embed :global(.mention) {
    padding: 0 0.125rem;
    color: rgb(var(--st-discord-blurple));
    background: rgb(var(--st-discord-blurple) / 0.18);
    border-radius: 3px;
    font-weight: 500;
  }
  :global([data-tallao-theme="dark"]) .content :global(.mention),
  :global(:root:not([data-tallao-theme="light"])) .content :global(.mention) {
    color: #c9cdfb;
  }
  .content :global(code) {
    padding: 0 0.25rem;
    font-family: var(--ta-font-mono);
    font-size: 0.85em;
    background: rgb(var(--st-discord-embed));
    border-radius: 3px;
  }
  .embed,
  .poll {
    max-width: 26rem;
    margin-top: 0.375rem;
    padding: 0.625rem 0.875rem 0.75rem;
    background: rgb(var(--st-discord-embed));
    border-left: 4px solid var(--bar, rgb(var(--ta-border)));
    border-radius: 4px;
  }
  .embed-title {
    font-weight: 650;
    margin-bottom: 0.25rem !important;
  }
  .embed-desc {
    font-size: 0.875rem;
    line-height: 1.45;
  }
  .fields {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    margin-top: 0.5rem;
  }
  .field {
    flex: 1 1 100%;
    font-size: 0.875rem;
  }
  .field.inline {
    flex: 1 1 30%;
  }
  .f-name {
    font-weight: 650;
  }
  .embed-foot {
    margin-top: 0.5rem !important;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .card {
    max-width: 26rem;
    margin: 0.375rem 0 0;
  }
  .card svg {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 14px;
  }
  .answer {
    margin-top: 0.375rem !important;
    padding: 0.5rem 0.625rem;
    font-size: 0.875rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: 6px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-top: 0.5rem;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    min-height: 2rem;
    padding: 0 0.875rem;
    font-size: 0.875rem;
    font-weight: 500;
    color: #fff;
    background: #4e5058;
    border-radius: 4px;
  }
  .btn[data-style="primary"] {
    background: rgb(var(--st-discord-blurple));
  }
  .btn[data-style="success"] {
    background: #248046;
  }
  .btn[data-style="danger"] {
    background: #da373c;
  }
  .btn[data-style="link"] {
    color: rgb(var(--st-discord-text));
    background: transparent;
    border: 1px solid rgb(var(--ta-border));
  }
  .select {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    min-width: 14rem;
    min-height: 2.25rem;
    padding: 0 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--st-discord-embed));
    border: 1px solid rgb(var(--ta-border));
    border-radius: 4px;
  }
  .select svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  .where {
    margin-top: 0.375rem !important;
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .modal {
    margin-top: 0.75rem;
    padding: 0.875rem 1rem 1rem;
    background: rgb(var(--st-discord-embed));
    border-radius: 8px;
  }
  .modal-title {
    margin: 0 0 0.75rem;
    font-weight: 650;
  }
  .input-label {
    margin: 0.5rem 0 0.25rem;
    font-size: 0.75rem;
    font-weight: 700;
  }
  .input {
    height: 2.25rem;
    background: rgb(var(--st-discord-bg));
    border-radius: 4px;
  }
  .input.tall {
    height: 4.5rem;
  }
  h3 {
    margin: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
  }
</style>
