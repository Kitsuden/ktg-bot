<!--
  The store: the server's item catalog (and global items), each with its rarity as a coloured
  edge, its price and stock. New and edited items open in a side sheet with a form.
-->
<script lang="ts">
  import { Alert, Badge, Button, ConfirmDialog, DropdownMenu, Icon, MenuItem, SchemaForm, Sheet, Skeleton, toast, type JsonSchema } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { ITEM_KINDS, ITEM_RARITIES, type Item, type ItemIn } from "#lib/dc/types.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { dress } from "#lib/ktg/schema.ts";

  const app = useKtg();
  const t = app.t;
  const s = t.store;
  const num = new Intl.NumberFormat(app.locale);

  let items = $state<Item[] | null>(null);
  let editing = $state<Record<string, unknown> | null>(null);
  let editingId = $state<string | null>(null);
  let open = $state(false);
  let saving = $state(false);
  let removing = $state<Item | null>(null);

  const load = () => app.guildId && app.api.items(app.guildId).then((x) => (items = x), (e) => toast.error(messageOf(e)));
  $effect(() => {
    void app.guildId;
    load();
  });

  const itemsOn = $derived(app.module("items")?.enabled ?? true);
  const f = (k: keyof typeof s.fields) => ({ title: s.fields[k][0], ...(s.fields[k][1] ? { description: s.fields[k][1] } : {}) });

  const schema = $derived(
    dress(
      {
        type: "object",
        required: ["item", "name"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 80, ...f("name") },
          item: { type: "string", pattern: "[a-z0-9_\\-]{1,64}", ...f("item") },
          emoji: { type: "string", maxLength: 64, ...f("emoji") },
          description: { type: "string", maxLength: 300, "x-widget": "textarea", ...f("description") },
          rarity: { type: "string", oneOf: ITEM_RARITIES.map((r) => ({ const: r, title: s.rarity[r] })), default: "common", ...f("rarity") },
          kind: { type: "string", oneOf: ITEM_KINDS.map((k) => ({ const: k, title: s.kind[k] })), default: "item", ...f("kind") },
          price: { type: "integer", minimum: 0, ...f("price") },
          currency: { type: "string", pattern: "[a-z0-9_\\-]{1,32}", default: "coins", ...f("currency") },
          sellPrice: { type: "integer", minimum: 0, ...f("sellPrice") },
          stock: { type: "integer", minimum: 0, ...f("stock") },
          roleId: { type: "string", pattern: "\\d{15,20}", ...f("roleId") },
          dropWeight: { type: "integer", minimum: 0, maximum: 10000, default: 1, ...f("dropWeight") },
          tradeable: { type: "boolean", default: true, ...f("tradeable") },
          enabled: { type: "boolean", default: true, ...f("enabled") },
        },
      } as JsonSchema,
      app.channels,
      app.roles
    )
  );

  function edit(item?: Item) {
    editingId = item?.id ?? null;
    editing = item
      ? Object.fromEntries(Object.entries(item).filter(([k, v]) => k in (schema.properties ?? {}) && v !== null && v !== ""))
      : {};
    open = true;
  }

  async function save(v: Record<string, unknown>) {
    if (!app.guildId) return;
    saving = true;
    const blank = (x: unknown) => (x === "" || x === undefined ? null : x);
    try {
      await app.api.saveItem({
        ...(v as unknown as ItemIn),
        guildId: app.guildId,
        price: blank(v.price) as number | null,
        sellPrice: blank(v.sellPrice) as number | null,
        stock: blank(v.stock) as number | null,
        roleId: blank(v.roleId) as string | null,
        emoji: blank(v.emoji) as string | null,
        description: blank(v.description) as string | null,
      });
      toast.success(t.saved);
      open = false;
      await load();
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      saving = false;
    }
  }

  async function remove() {
    const it = removing;
    if (!it) return;
    try {
      await app.api.deleteItem(it.id);
      items = items?.filter((x) => x.id !== it.id) ?? null;
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      removing = null;
    }
  }

  const currency = (c: string) => t.members.currencies[c] ?? c;
</script>

<svelte:head><title>{t.nav.store} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{s.title}</h1>
    <p>{s.lead}</p>
  </div>
  <Button variant="primary" onclick={() => edit()}><Icon name="plus" size={16} />{s.new}</Button>
</header>

{#if !itemsOn}
  <Alert variant="info">
    {s.needsItems}
    <a class="setup" href={app.href("modules/items")}>{t.home.configure}</a>
  </Alert>
{/if}

{#if !items}
  <div class="grid">{#each [0, 1, 2, 3] as i (i)}<Skeleton height="11rem" />{/each}</div>
{:else if !items.length}
  <p class="note">{s.empty}</p>
{:else}
  <ul class="grid">
    {#each items as it (it.id)}
      <li class="item k-cut" data-rarity={it.rarity} class:hidden={!it.enabled}>
        <div class="top">
          <span class="emoji" aria-hidden="true">{it.emoji || "◆"}</span>
          <DropdownMenu label={it.name} placement="bottom-end">
            {#snippet trigger(props)}<button {...props} type="button" class="more" aria-label={it.name}><Icon name="more" size={18} strokeWidth={3} /></button>{/snippet}
            <MenuItem onSelect={() => edit(it)}>{t.edit}</MenuItem>
            <MenuItem variant="danger" onSelect={() => (removing = it)}>{t.delete}</MenuItem>
          </DropdownMenu>
        </div>
        <h2><button type="button" onclick={() => edit(it)}>{it.name}</button></h2>
        <span class="rarity">{s.rarity[it.rarity]} · {s.kind[it.kind]}</span>
        {#if it.description}<p>{it.description}</p>{/if}
        <div class="foot">
          <span class="price k-readout">{it.price != null ? `${num.format(it.price)} ${currency(it.currency)}` : s.notForSale}</span>
          <span class="meta">{s.sold(it.sold)} · {s.stock(it.stock)}</span>
          {#if !it.enabled}<Badge size="sm">{s.off}</Badge>{/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<Sheet bind:open side="right" title={editingId ? s.editTitle : s.newTitle} closeLabel={t.close} size="md">
  {#if editing}
    {#key editingId ?? "new"}
      <SchemaForm {schema} value={editing} submitLabel={t.save} onsubmit={save} disabled={saving} />
    {/key}
  {/if}
</Sheet>

<ConfirmDialog
  open={!!removing}
  title={removing ? s.deleteConfirm(removing.name) : ""}
  confirmLabel={t.delete}
  cancelLabel={t.cancel}
  variant="danger"
  onConfirm={remove}
  onCancel={() => (removing = null)}
/>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14.5rem, 1fr));
    gap: 0.875rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }
  .item {
    --tone: var(--ta-text-dim);
    --k-edge: var(--tone);
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    padding: 1rem 1.125rem 1.125rem;
    background: linear-gradient(170deg, rgb(var(--tone) / 0.12), rgb(var(--ta-surface)) 50%);
  }
  .item[data-rarity="uncommon"] {
    --tone: var(--ta-success);
  }
  .item[data-rarity="rare"] {
    --tone: var(--ta-accent);
  }
  .item[data-rarity="epic"] {
    --tone: var(--ta-series-5);
  }
  .item[data-rarity="legendary"] {
    --tone: var(--ta-warning);
  }
  .item.hidden {
    opacity: 0.6;
  }
  .top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
  }
  .emoji {
    font-size: 2rem;
    line-height: 1;
    filter: drop-shadow(0 0 10px rgb(var(--tone) / 0.6));
  }
  h2 {
    font-size: 1.0625rem;
  }
  h2 button {
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    background: none;
    border: 0;
    cursor: pointer;
  }
  h2 button:hover {
    color: rgb(var(--ta-accent));
  }
  .rarity {
    font-size: 0.75rem;
    font-weight: 600;
    color: rgb(var(--tone));
  }
  .item p {
    margin: 0;
    font-size: 0.875rem;
    line-height: 1.45;
    color: rgb(var(--ta-text-dim));
  }
  .foot {
    display: grid;
    gap: 0.125rem;
    margin-top: auto;
    padding-top: 0.5rem;
  }
  .price {
    font-size: 1.0625rem;
  }
  .meta {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .more {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    margin: -0.375rem -0.5rem 0 0;
    color: rgb(var(--ta-text-dim));
    background: none;
    border: 0;
    border-radius: var(--ta-radius);
    cursor: pointer;
  }
  .more:hover {
    color: rgb(var(--ta-text));
    background: rgb(var(--ta-elevated));
  }
  .note {
    color: rgb(var(--ta-text-dim));
  }

  /* Touch screens: every control at least 44px. */
  @media (pointer: coarse) {
    .more {
      width: 2.75rem;
      height: 2.75rem;
    }
    h2 button,
    .setup {
      display: inline-flex;
      align-items: center;
      min-height: 2.75rem;
    }
  }
</style>
