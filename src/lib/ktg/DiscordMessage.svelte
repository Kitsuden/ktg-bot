<!--
  A message as Discord shows it, for previews: the channel (or a DM), the bot's name with the APP
  tag, and the text with its placeholders filled with sample values. Text is escaped before the
  little markdown Discord users expect (**bold**, *italic*, `code`, mentions) is applied.
-->
<script lang="ts">
  import Logo from "./Logo.svelte";

  let {
    content,
    channel = null,
    dm = false,
    botName = "KTG Bot",
    appLabel = "APP",
    time = "",
  }: { content: string; channel?: string | null; dm?: boolean; botName?: string; appLabel?: string; time?: string } = $props();

  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

  const html = $derived(
    esc(content)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/(^|\s)([@#][\p{L}\p{N}_.-]+)/gu, '$1<span class="mention">$2</span>')
      .replace(/\n/g, "<br />")
  );
</script>

<figure class="dc">
  <figcaption class="where">{dm ? "DM" : `# ${channel ?? "…"}`}</figcaption>
  <div class="msg">
    <span class="avatar"><Logo size={26} /></span>
    <div class="body">
      <div class="meta"><strong>{botName}</strong><span class="app">{appLabel}</span><span class="time">{time}</span></div>
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped above -->
      <p class="content">{@html html}</p>
    </div>
  </div>
</figure>

<style>
  .dc {
    margin: 0;
    color: rgb(var(--st-discord-text));
    background: rgb(var(--st-discord-bg));
    border-radius: var(--ta-radius-lg);
    overflow: hidden;
    font-family: "gg sans", var(--ta-font-sans);
  }
  .where {
    padding: 0.5rem 0.875rem;
    font-size: 0.8125rem;
    font-weight: 600;
    color: rgb(var(--st-discord-text) / 0.7);
    border-bottom: 1px solid rgb(0 0 0 / 0.25);
  }
  .msg {
    display: flex;
    gap: 0.75rem;
    padding: 0.75rem 0.875rem 0.875rem;
  }
  .avatar {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    background: rgb(7 8 15);
  }
  .body {
    min-width: 0;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    font-size: 0.9375rem;
  }
  .app {
    padding: 0 0.3rem;
    font-size: 0.625rem;
    font-weight: 600;
    line-height: 1.1rem;
    color: white;
    background: rgb(var(--st-discord-blurple));
    border-radius: 0.2rem;
  }
  .time {
    font-size: 0.75rem;
    color: rgb(var(--st-discord-text) / 0.55);
  }
  .content {
    margin: 0.125rem 0 0;
    font-size: 0.9375rem;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .content :global(.mention) {
    padding: 0 0.15rem;
    color: color-mix(in srgb, rgb(var(--st-discord-blurple)) 55%, rgb(var(--st-discord-text)));
    background: rgb(88 101 242 / 0.3);
    border-radius: 0.2rem;
  }
  .content :global(code) {
    padding: 0.1rem 0.25rem;
    background: rgb(0 0 0 / 0.25);
    border-radius: 0.2rem;
  }
</style>
