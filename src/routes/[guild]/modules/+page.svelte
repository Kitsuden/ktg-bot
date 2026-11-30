<!--
  The module catalog: every module kon-dc has, in seven groups by what it is for, one group at a
  time. The rail on the left (tallao's CategoryNav) lists the groups with how many are on; the
  group open is in the address (?g=levels), so Back, links and new tabs all work. A search looks through every group at
  once; "Only on" shows what this server already runs.

    ┌ Módulos ───────────────────────────── [ search ] [ All 43 | Only on 7 ] ┐
    │ ▸ Bienvenida y roles  3/7 │  [card] [card] [card]                       │
    │   Niveles y economía  2/7 │  [card] [card] [card]                       │
    │   Moderación          1/5 │  [card]                                     │
    └───────────────────────────┴─────────────────────────────────────────────┘
-->
<script lang="ts">
  import { page } from "$app/state";
  import { CategoryNav, SearchInput, Skeleton, ToggleGroup } from "tallao";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import ModuleCard from "#lib/ktg/ModuleCard.svelte";
  import { GROUPS, groupOf, moduleText } from "#lib/ktg/modules.ts";

  const app = useKtg();
  const t = app.t;

  let query = $state("");
  let show = $state("all");

  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");

  /** Every group with its modules, the ones the filters keep, and how many are on. */
  const groups = $derived.by(() => {
    const q = norm(query.trim());
    const match = (m: (typeof app.modules)[number]) => {
      if (show === "on" && !m.enabled) return false;
      if (!q) return true;
      const tx = moduleText(m, app.locale);
      return norm(`${tx.name} ${tx.description} ${m.id} ${m.name}`).includes(q);
    };
    const list = [...GROUPS.map((g) => ({ id: g.id, icon: g.icon })), { id: "custom" as const, icon: "slash" as const }];
    return list
      .map((g) => {
        const order = GROUPS.find((x) => x.id === g.id)?.modules ?? [];
        const all = app.modules.filter((m) => groupOf(m.id) === g.id).sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
        return { ...g, all, shown: all.filter(match), on: all.filter((m) => m.enabled).length };
      })
      .filter((g) => g.all.length);
  });

  const searching = $derived(query.trim().length > 0);
  /** The group open: the address's, or the first. */
  const current = $derived(groups.find((g) => g.id === page.url.searchParams.get("g")) ?? groups[0]);
  /** What the page shows: the open group, or every group with matches while searching. */
  const visible = $derived(searching ? groups.filter((g) => g.shown.length) : current ? [current].filter((g) => g.shown.length) : []);
  const hrefOf = (id: string) => `${app.href("modules")}?g=${id}`;
  /** The rail: while searching, each group's matches and no group open. */
  const railItems = $derived(
    groups.map((g) => ({
      id: g.id,
      label: t.modules.groups[g.id],
      href: hrefOf(g.id),
      icon: g.icon,
      count: searching ? g.shown.length : `${g.on}/${g.all.length}`,
      lit: g.on > 0,
    }))
  );
</script>

<svelte:head><title>{t.nav.modules} · {app.guild?.name ?? "KTG Bot"}</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{t.modules.title}</h1>
    <p>{t.modules.lead}</p>
  </div>
  <div class="tools">
    <SearchInput bind:value={query} placeholder={t.modules.search} ariaLabel={t.modules.search} />
    <ToggleGroup
      label={t.modules.title}
      value={show}
      onchange={(v: string) => (show = v)}
      options={[
        { value: "all", label: t.modules.all, count: app.builtIn.length },
        { value: "on", label: t.modules.onlyOn, count: app.onCount },
      ]}
    />
  </div>
</header>

{#if app.modulesLoading}
  <div class="grid">{#each Array(6) as _, i (i)}<Skeleton height="8.5rem" />{/each}</div>
{:else}
  <div class="catalog">
    <CategoryNav
      class="rail"
      ariaLabel={t.modules.groupsLabel}
      items={railItems}
      current={searching ? null : current?.id}
      chipsBelow={900}
      linkProps={{ "data-sveltekit-noscroll": "", "data-sveltekit-replacestate": "" }}
    />

    <div class="content">
      {#if !visible.length}
        <p class="empty">{t.modules.empty}</p>
      {:else}
        {#each visible as g (g.id)}
          <section class="group" aria-labelledby={`g-${g.id}`}>
            <div class="group-head">
              <h2 id={`g-${g.id}`}>{t.modules.groups[g.id]}</h2>
              <span class="k-readout count">{t.modules.count(g.on, g.all.length)}</span>
            </div>
            <div class="grid">
              {#each g.shown as m (m.id)}<ModuleCard module={m} />{/each}
            </div>
          </section>
        {/each}
      {/if}
    </div>
  </div>
{/if}

<style>
  .tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }
  .tools :global(input) {
    min-width: 15rem;
  }

  .catalog {
    display: grid;
    grid-template-columns: 15.5rem minmax(0, 1fr);
    gap: 1.75rem;
    align-items: start;
  }
  .catalog :global(.rail) {
    position: sticky;
    top: 0.5rem;
  }
  .group {
    margin-bottom: 2.25rem;
  }
  .group-head {
    display: flex;
    align-items: baseline;
    gap: 0.625rem;
    margin-bottom: 0.875rem;
    padding-bottom: 0.5rem;
    border-bottom: 1px solid rgb(var(--ta-border));
  }
  h2 {
    font-size: 1.125rem;
  }
  .count {
    margin-left: auto;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(16.5rem, 1fr));
    gap: 0.875rem;
  }
  .empty {
    color: rgb(var(--ta-text-dim));
  }

  /* On narrow screens the groups become a row of chips above the cards. */
  @media (max-width: 900px) {
    .catalog {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }
    .catalog :global(.rail) {
      position: static;
    }
  }
</style>
