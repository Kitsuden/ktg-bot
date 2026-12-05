<!--
  The server's own emojis: upload a picture and crop it to Discord's 128 px square, or copy an
  emoji seen in another server by pasting it. The gallery shows each one with its code to copy and
  a delete that asks in place and acts only when held. GIFs go up as they are, so they keep moving.
-->
<script lang="ts">
  import { tick } from "svelte";
  import { Badge, Button, CopyButton, Field, FileUpload, HoldToConfirm, Icon, ImageCropper, Input, Skeleton, Switch, Tabs, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { emojiUrl, type GuildEmoji } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  const app = useKtg();
  const t = app.t;
  const e = t.emojis;

  /** Discord's sizes: 256 KB a picture, 50 static and 50 animated with no boosts. */
  const MAX_BYTES = 256 * 1024;
  const SLOTS = 50;
  const NAME = /^[A-Za-z0-9_]{2,32}$/;

  let list = $state<GuildEmoji[] | null | undefined>(undefined);
  const load = () =>
    app.guildId &&
    app.api.emojis(app.guildId).then(
      (x) => (list = x),
      (err) => toast.error(messageOf(err))
    );
  $effect(() => {
    void app.guildId;
    list = undefined;
    load();
  });

  const statics = $derived(list?.filter((x) => !x.animated).length ?? 0);
  const animated = $derived(list?.filter((x) => x.animated).length ?? 0);

  // ── A new one ──
  let mode = $state<"file" | "copy">("file");
  let files = $state<File[]>([]);
  let src = $state<string | null>(null);
  let gif = $state<string | null>(null);
  let name = $state("");
  let nameError = $state("");
  let saving = $state(false);
  let cropper = $state<ReturnType<typeof ImageCropper>>();

  let source = $state("");
  let sourceAnimated = $state(false);
  let sourceError = $state("");

  /** `<:name:id>`, `<a:name:id>`, a CDN link or a bare id. */
  function parseSource(text: string): { id: string; name?: string; animated?: boolean } | null {
    const s = text.trim();
    const tag = /^<(a?):([A-Za-z0-9_]{2,32}):(\d{15,20})>$/.exec(s);
    if (tag) return { id: tag[3], name: tag[2], animated: tag[1] === "a" };
    const link = /^https:\/\/(?:media\.discordapp\.net|cdn\.discordapp\.com)\/emojis\/(\d{15,20})\.(png|gif|webp)/.exec(s);
    if (link) return { id: link[1], animated: link[2] === "gif" };
    return /^\d{15,20}$/.test(s) ? { id: s } : null;
  }
  const parsed = $derived(parseSource(source));
  $effect(() => {
    // Pasting `<a:name:id>` fills the name and says it moves.
    if (!parsed) return;
    if (parsed.name && !name) name = parsed.name;
    if (parsed.animated !== undefined) sourceAnimated = parsed.animated;
  });

  /** A file name as an emoji name: letters, digits and _. */
  const nameFrom = (file: string) =>
    file
      .replace(/\.[^.]+$/, "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9_]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 32);

  const readAsDataUrl = (file: Blob) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });

  async function choose(chosen: File[]) {
    const file = chosen[0];
    if (src) URL.revokeObjectURL(src);
    src = null;
    gif = null;
    if (!file) return;
    if (!name) name = nameFrom(file.name);
    if (file.type === "image/gif") {
      if (file.size > MAX_BYTES) {
        toast.error(e.gifTooBig);
        files = [];
        return;
      }
      gif = await readAsDataUrl(file);
    } else src = URL.createObjectURL(file);
  }

  function reset() {
    if (src) URL.revokeObjectURL(src);
    files = [];
    src = null;
    gif = null;
    name = "";
    source = "";
    sourceAnimated = false;
    nameError = "";
    sourceError = "";
  }

  async function save(ev: SubmitEvent) {
    ev.preventDefault();
    if (!app.guildId) return;
    nameError = NAME.test(name) ? "" : e.nameBad;
    sourceError = mode === "copy" && !parsed ? e.sourceBad : "";
    if (nameError || sourceError) return;
    saving = true;
    try {
      let made: GuildEmoji;
      if (mode === "copy") made = await app.api.addEmoji(app.guildId, { name, fromEmojiId: parsed!.id, animated: sourceAnimated });
      else {
        const image = gif ?? (await cropper?.crop())?.dataUrl;
        if (!image) return;
        made = await app.api.addEmoji(app.guildId, { name, image });
      }
      toast.success(e.added(made.name));
      reset();
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      saving = false;
    }
  }

  // ── Delete: the tile asks in place; only a hold deletes ──
  let doomed = $state<string | null>(null);
  async function focusIn(id: string, selector: string) {
    await tick();
    document.querySelector<HTMLElement>(`[data-emoji="${id}"] ${selector}`)?.focus();
  }
  function ask(x: GuildEmoji) {
    doomed = x.id;
    void focusIn(x.id, "[data-cancel]");
  }
  function cancel(x: GuildEmoji) {
    doomed = null;
    void focusIn(x.id, "[data-trash]");
  }
  async function remove(x: GuildEmoji) {
    if (!app.guildId) return;
    try {
      await app.api.deleteEmoji(app.guildId, x.id);
      toast.success(e.removed(x.name));
      doomed = null;
      await load();
    } catch (err) {
      toast.error(messageOf(err));
    }
  }

  /** Emojis whose picture did not load (deleted on Discord, or a demo id with no picture). */
  let broken = $state(new Set<string>());

  const code = (x: GuildEmoji) => `<${x.animated ? "a" : ""}:${x.name}:${x.id}>`;
  const ready = $derived(mode === "copy" ? Boolean(parsed) : Boolean(src || gif));
</script>

<svelte:head><title>{t.nav.emojis} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{e.title}</h1>
  </div>
  {#if list}
    <p class="slots">
      <span>{e.slots(statics, SLOTS)}</span>
      <span>{e.slotsAnimated(animated, SLOTS)}</span>
    </p>
  {/if}
</header>

{#if list === null}
  <p class="note k-cut ta-cut">{e.notAvailable}</p>
{:else}
  <section class="new k-cut ta-cut" aria-labelledby="new-title">
    <h2 id="new-title" class="k-section-title">{e.add}</h2>
    <Tabs
      value={mode}
      variant="pills"
      ariaLabel={e.add}
      items={[
        { id: "file", label: e.fromFile },
        { id: "copy", label: e.fromCopy },
      ]}
      onchange={(v: string) => ((mode = v as "file" | "copy"), (sourceError = ""))}
    >
      {#snippet children()}
    <form onsubmit={save}>
      <div class="work">
        {#if mode === "file"}
          {#if src}
            <ImageCropper bind:this={cropper} {src} outputSize={128} round={false} />
          {:else if gif}
            <figure class="gif">
              <img src={gif} alt="" width="128" height="128" />
              <figcaption>{e.gifKept}</figcaption>
            </figure>
          {:else}
            <FileUpload
              bind:files
              accept="image/png,image/jpeg,image/webp,image/gif"
              maxSize={8 * 1024 * 1024}
              paste
              chooseLabel={e.choose}
              dropLabel={e.drop}
              pasteLabel={e.pasteHint}
              onfiles={choose}
            />
          {/if}
          {#if src || gif}
            <Button variant="ghost" size="sm" onclick={reset}><Icon name="refresh" size={15} />{e.otherImage}</Button>
          {/if}
        {:else}
          <Field label={e.source} hint={e.sourceHint} error={sourceError} required>
            <Input bind:value={source} class="code" placeholder="<:gg:880000000000000001>" oninput={() => (sourceError = "")} />
          </Field>
          <Switch bind:checked={sourceAnimated} label={e.animated} />
          {#if parsed}
            <figure class="copy-preview">
              <img src={emojiUrl({ id: parsed.id, animated: sourceAnimated }, 128)} alt="" width="96" height="96" />
              <figcaption>{e.preview}</figcaption>
            </figure>
          {/if}
        {/if}
      </div>
      <div class="finish">
        <Field label={e.name} hint={e.nameHint} error={nameError} required>
          <Input bind:value={name} class="code" maxlength={32} autocomplete="off" spellcheck={false} oninput={() => (nameError = "")} />
        </Field>
        <Button type="submit" variant="primary" loading={saving} disabled={!ready}>{e.save}</Button>
      </div>
    </form>
      {/snippet}
    </Tabs>
  </section>

  {#if list === undefined}
    <Skeleton height="12rem" />
  {:else if !list.length}
    <div class="empty k-cut ta-cut">
      <Icon name="image" size={28} />
      <p><strong>{e.empty}</strong> {e.emptyNext}</p>
    </div>
  {:else}
    <ul class="gallery">
      {#each list as x (x.id)}
        <li class="tile k-cut ta-cut k-cut-sm ta-cut-sm" class:gone={!x.available} class:asking={doomed === x.id} data-emoji={x.id}>
          {#if doomed === x.id}
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <div class="ask" role="group" aria-labelledby={`ask-${x.id}`} onkeydown={(ev) => ev.key === "Escape" && (ev.preventDefault(), cancel(x))}>
              <p id={`ask-${x.id}`}>{e.removeConfirm(x.name)}</p>
              <HoldToConfirm tone="danger" onconfirm={() => remove(x)}>{t.holdDelete}</HoldToConfirm>
              <Button size="sm" variant="ghost" data-cancel="" onclick={() => cancel(x)}>{t.cancel}</Button>
            </div>
          {:else}
          {#if broken.has(x.id)}
            <span class="missing" aria-hidden="true"><Icon name="image" size={24} /></span>
          {:else}
            <img src={emojiUrl(x)} alt="" width="56" height="56" loading="lazy" onerror={() => (broken = new Set(broken).add(x.id))} />
          {/if}
          <CopyButton class="name" text={code(x)} label={`:${x.name}:`} copyLabel={e.copyCode} copiedLabel={e.copied} />
          <Button size="sm" variant="ghost" ariaLabel={e.remove(x.name)} data-trash="" onclick={() => ask(x)}><Icon name="trash" size={15} /></Button>
          <span class="badges">
            {#if x.animated}<Badge variant="info">{e.animatedBadge}</Badge>{/if}
            {#if !x.available}<Badge variant="warning" title={e.unavailableHint}>{e.unavailable}</Badge>{/if}
          </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  .slots {
    display: grid;
    justify-items: end;
    gap: 0.125rem;
    margin: 0;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    font-variant-numeric: tabular-nums;
  }
  .note {
    margin: 0;
    padding: 1rem 1.25rem;
    color: rgb(var(--ta-text-dim));
  }
  .new {
    display: grid;
    gap: 1rem;
    padding: 1.25rem 1.5rem 1.5rem;
    margin-bottom: 2rem;
  }
  form {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 1.5rem;
    align-items: start;
  }
  .work {
    display: grid;
    gap: 0.75rem;
    justify-items: start;
  }
  .work > :global(*) {
    width: 100%;
  }
  .work > :global(.ta-btn) {
    width: auto;
  }
  .finish {
    display: grid;
    gap: 1rem;
    align-content: start;
  }
  .finish :global(.ta-btn) {
    justify-self: start;
  }
  :global(.code) {
    font-family: var(--ta-font-mono);
  }
  figure {
    display: grid;
    justify-items: start;
    gap: 0.5rem;
    margin: 0;
  }
  figure img {
    width: 96px;
    height: 96px;
    object-fit: contain;
    padding: 0.5rem;
    border: 1px solid rgb(var(--ta-border));
    border-radius: var(--ta-radius);
    background: rgb(var(--ta-surface-2, var(--ta-surface)));
  }
  figcaption {
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  .empty {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1.5rem;
    color: rgb(var(--ta-text-dim));
  }
  .empty p {
    margin: 0;
  }
  .empty strong {
    color: rgb(var(--ta-text));
  }
  .gallery {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: 0.625rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* Like Discord's own emoji list: the picture, its name under it, the delete in a corner. */
  .tile {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.5rem;
    padding: 1.125rem 0.75rem 0.875rem;
    text-align: center;
  }
  /* Asking: the question fills the tile, the hold and Cancel under it. */
  .tile.asking {
    --k-edge: var(--ta-danger);
    grid-column: span 2;
  }
  .ask {
    display: grid;
    gap: 0.5rem;
    justify-items: center;
  }
  .ask p {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.45;
  }
  .tile .ask :global(.ta-btn) {
    position: static;
  }
  .tile img {
    width: 56px;
    height: 56px;
    object-fit: contain;
  }
  .missing {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border: 1px dashed rgb(var(--ta-border));
    border-radius: 50%;
    color: rgb(var(--ta-text-dim));
  }
  .tile.gone img {
    opacity: 0.45;
    filter: grayscale(1);
  }
  .tile :global(.name) {
    max-width: 100%;
  }
  .tile :global(.name .ta-copy-text) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tile > :global(.ta-btn) {
    position: absolute;
    top: 0.375rem;
    right: 0.375rem;
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.25rem;
  }
  .badges:empty {
    display: none;
  }
  @media (max-width: 900px) {
    form {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  /* Touch screens: the tile's buttons are 44px squares. */
  @media (pointer: coarse) {
    .tile :global(.ta-btn) {
      min-width: 2.75rem;
      min-height: 2.75rem;
    }
  }
</style>
