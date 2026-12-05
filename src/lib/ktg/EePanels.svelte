<!--
  What a paid module is doing now, above its settings: the guard's panic, heat and sweeps; the
  appeals and form answers that came in; today's AI pictures against the plan; the linked roles'
  registration with Discord; Security Plus's backups and who is in quarantine. Read from
  kon-dc-ee (<base>/api/dc-ee); a server without it never shows these modules.

    ┌ Guardia ahora ───────┐ ┌ Miembros con más calor ┐ ┌ Barridos ──────────────┐
    │ Pánico ● Apagado     │ │ punish_me  ████░░  74  │ │ Banear · Hecho 22/23   │
    │ Código de rescate …  │ │ …                      │ │ …                      │
    └──────────────────────┘ └────────────────────────┘ └────────────────────────┘
-->
<script lang="ts">
  import { Alert, Badge, Button, CopyButton, Icon, Input, Skeleton, StatusLight, UsageMeter, toast } from "tallao";

  import { ApiError, messageOf } from "#lib/dc/api.ts";
  import type { EeBackup, EeEntry, EeGuard, EeImagine, EeLinked, EeLinkedSetup, EePages, EeQuarantined, EeSweep, GuildModule } from "#lib/dc/types.ts";

  import { useKtg } from "./app.svelte.ts";
  import { EE_COPY } from "./ee-copy.ts";

  let { module }: { module: GuildModule } = $props();

  const app = useKtg();
  const c = EE_COPY[app.locale];

  type Data = {
    guard?: EeGuard | null;
    entries?: { entries: EeEntry[]; pages: EePages | null } | null;
    imagine?: EeImagine | null;
    linked?: EeLinked | null;
    backups?: EeBackup[] | null;
    quarantine?: EeQuarantined[] | null;
  };
  let data = $state<Data | null>(null);
  let error = $state<string | null>(null);
  let seq = 0;

  async function read(g: string, id: string): Promise<Data> {
    const api = app.api;
    if (id === "guard") return { guard: await api.eeGuard(g) };
    if (id === "appeals" || id === "forms") return { entries: await api.eeEntries(g) };
    if (id === "imagine") return { imagine: await api.eeImagine(g) };
    if (id === "linked-roles") return { linked: await api.eeLinked(g) };
    const [backups, quarantine] = await Promise.all([api.eeBackups(g), api.eeQuarantine(g)]);
    return { backups, quarantine };
  }

  async function load(g: string, id: string) {
    const mine = ++seq;
    data = null;
    error = null;
    try {
      const d = await read(g, id);
      if (mine === seq) data = d;
    } catch (e) {
      if (mine === seq) error = messageOf(e);
    }
  }

  $effect(() => {
    if (app.guildId) void load(app.guildId, module.id);
  });

  const when = (iso: string) => new Intl.DateTimeFormat(app.locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const day = (ms: number) => new Intl.DateTimeFormat(app.locale, { dateStyle: "medium" }).format(new Date(ms));
  const num = (n: number) => n.toLocaleString(app.locale);

  // ── The guard ──
  const schemaDefault = (key: string) => (module.configSchema as { properties?: Record<string, { default?: unknown }> }).properties?.[key]?.default;
  /** A member's heat that means a timeout: the bar is full there. */
  const memberHeat = $derived(Number(module.config.memberHeat ?? schemaDefault("memberHeat")) || 100);

  function filtersOf(f: Record<string, unknown>): string[] {
    const t = c.guard.filter;
    const out: string[] = [];
    if (typeof f.nameContains === "string" && f.nameContains) out.push(t.nameContains(f.nameContains));
    if (typeof f.youngerThanDays === "number") out.push(t.youngerThanDays(f.youngerThanDays));
    if (f.noAvatar) out.push(t.noAvatar);
    if (f.noRoles) out.push(t.noRoles);
    if (typeof f.joinedAfter === "number") out.push(t.joinedAfter(day(f.joinedAfter)));
    if (typeof f.joinedBefore === "number") out.push(t.joinedBefore(day(f.joinedBefore)));
    return out;
  }
  const sweepVariant = (s: EeSweep["status"]) => (s === "done" ? "success" : s === "running" || s === "pending" ? "info" : "default");

  // ── Appeals and forms ──
  const kind = $derived(module.id === "appeals" ? "appeal" : "form");
  const entries = $derived((data?.entries?.entries ?? []).filter((e) => e.kind === kind));
  const pending = $derived(entries.filter((e) => e.status === "open").length);
  const formTitles = $derived(
    new Map(((module.config.forms as { id?: string; title?: string }[] | undefined) ?? []).filter((f) => f.id).map((f) => [f.id!, f.title ?? f.id!]))
  );
  const entryVariant = (s: string) => (s === "accepted" ? "success" : s === "denied" ? "error" : "warning");

  // ── Linked roles ──
  let busy = $state(false);
  let needSecret = $state(false);
  let secret = $state("");
  let setup = $state<EeLinkedSetup | null>(null);

  async function register(e?: SubmitEvent) {
    e?.preventDefault();
    if (!app.guildId) return;
    busy = true;
    try {
      setup = await app.api.eeLinkedSetup(app.guildId, needSecret ? secret.trim() : undefined);
      secret = "";
      needSecret = false;
      toast.success(c.linked.done);
      data = { linked: await app.api.eeLinked(app.guildId) };
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        needSecret = true;
        toast.info(c.linked.secretNeeded);
      } else toast.error(messageOf(err));
    } finally {
      busy = false;
    }
  }
</script>

<div class="ee">
  {#if error}
    <Alert variant="error">{error}</Alert>
  {:else if !data}
    <Skeleton height="9rem" /><Skeleton height="9rem" />
  {:else if module.id === "guard" && data.guard}
    {@const g = data.guard}
    <section class="panel k-cut ta-cut" class:alarm={g.panic.active} aria-labelledby="ee-now">
      <h2 id="ee-now" class="k-section-title">{c.guard.now}</h2>
      <dl class="facts">
        <div>
          <dt>{c.guard.panic}</dt>
          <dd><StatusLight status={g.panic.active ? "down" : "ok"} size="sm">{g.panic.active ? c.guard.on : c.guard.off}</StatusLight></dd>
        </div>
        {#if g.panic.active}
          {#if g.panic.since}<div><dt>{c.guard.since}</dt><dd>{when(g.panic.since)}</dd></div>{/if}
          <div><dt>{c.guard.until}</dt><dd>{g.panic.until ? when(g.panic.until) : c.guard.untilManual}</dd></div>
          <div><dt>{c.guard.by}</dt><dd class:id={!!g.panic.by}>{g.panic.by ?? c.guard.byGuard}</dd></div>
          {#if g.panic.reason}<div><dt>{c.guard.reason}</dt><dd>{g.panic.reason}</dd></div>{/if}
          {#if g.panic.channels || g.panic.invitesPaused}
            <div class="tags">
              {#if g.panic.channels}<Badge size="sm" variant="error">{c.guard.channels(g.panic.channels)}</Badge>{/if}
              {#if g.panic.invitesPaused}<Badge size="sm" variant="error">{c.guard.invites}</Badge>{/if}
            </div>
          {/if}
        {/if}
        <div>
          <dt>{c.guard.rescue}</dt>
          <dd>
            {#if g.rescueKey.set && g.rescueKey.usedAt}{c.guard.rescueUsed(when(g.rescueKey.usedAt))}
            {:else if g.rescueKey.set && g.rescueKey.createdAt}<Icon name="shield" size={14} />{c.guard.rescueSet(when(g.rescueKey.createdAt))}
            {:else}{c.guard.rescueNone}{/if}
          </dd>
        </div>
      </dl>
    </section>

    <section class="panel k-cut ta-cut" aria-labelledby="ee-hot">
      <h2 id="ee-hot" class="k-section-title">{c.guard.hottest}</h2>
      {#if g.hottest.length}
        <ul class="rows">
          {#each g.hottest as h (h.userId)}
            <li class="heat">
              <span class="id">{h.userId}</span>
              <span class="bar" aria-hidden="true"><span style:width={`${Math.min(100, (h.heat / memberHeat) * 100)}%`} class:hot={h.heat >= memberHeat * 0.7}></span></span>
              <span class="k-readout" aria-label={`${c.guard.heat} ${h.heat}`}>{num(h.heat)}</span>
            </li>
          {/each}
        </ul>
        <p class="foot k-readout">{c.guard.limit(memberHeat)}</p>
      {:else}
        <p class="empty">{c.none}</p>
      {/if}
    </section>

    <section class="panel k-cut ta-cut" aria-labelledby="ee-sweeps">
      <h2 id="ee-sweeps" class="k-section-title">{c.guard.sweeps}</h2>
      {#if g.sweeps.length}
        <ul class="rows">
          {#each g.sweeps as s (s.id)}
            <li class="sweep">
              <div class="line">
                <strong>{c.guard.action[s.action] ?? s.action}</strong>
                <Badge size="sm" variant={sweepVariant(s.status)}>{c.guard.status[s.status] ?? s.status}</Badge>
                <span class="k-readout push">{c.guard.progress(s.done, s.targets)}</span>
              </div>
              <div class="sub">
                {#each filtersOf(s.filters) as f (f)}<span>{f}</span>{/each}
                {#if s.failed}<span class="bad">{c.guard.failed(s.failed)}</span>{/if}
                {#if s.skipped}<span>{c.guard.skipped(s.skipped)}</span>{/if}
                <time datetime={s.createdAt}>{when(s.createdAt)}</time>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{c.noneM}</p>
      {/if}
    </section>
  {:else if (module.id === "appeals" || module.id === "forms") && data.entries}
    {@const pages = data.entries.pages}
    <section class="panel k-cut ta-cut wide" aria-labelledby="ee-entries">
      <div class="head">
        <h2 id="ee-entries" class="k-section-title">{module.id === "appeals" ? c.entries.appeals : c.entries.forms}</h2>
        {#if pending}<Badge size="sm" variant="warning">{c.entries.pending(pending)}</Badge>{/if}
      </div>
      {#if entries.length}
        <ul class="rows">
          {#each entries as e (e.id)}
            <li class="entry">
              <div class="line">
                <strong>{e.userName ?? e.userId}</strong>
                {#if e.kind === "form" && e.formId}<span class="muted">{formTitles.get(e.formId) ?? e.formId}</span>{/if}
                <Badge size="sm" variant={entryVariant(e.status)}>{c.entries.status[e.status] ?? e.status}</Badge>
                <time class="push" datetime={e.createdAt}>{when(e.createdAt)}</time>
              </div>
              <details>
                <summary>{c.entries.answers}</summary>
                <dl class="answers">
                  {#each e.answers as a (a.id)}<div><dt>{a.label}</dt><dd>{a.value}</dd></div>{/each}
                  {#if e.decidedAt}<div><dt>{c.entries.decided(when(e.decidedAt))}</dt><dd>{e.reason ? `${c.entries.reason}: ${e.reason}` : ""}</dd></div>{/if}
                </dl>
              </details>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{c.noneF}</p>
      {/if}
    </section>

    <section class="panel k-cut ta-cut" aria-labelledby="ee-pages">
      <h2 id="ee-pages" class="k-section-title">{c.entries.pages}</h2>
      {#if module.id === "appeals"}
        <dl class="facts">
          <div>
            <dt>{c.entries.appealPage}</dt>
            <dd>{#if pages?.appeals}{@render link(pages.appeals)}{:else if !module.enabled}{c.entries.moduleOff}{:else}{c.entries.noAddress}{/if}</dd>
          </div>
        </dl>
      {:else if pages?.forms?.length}
        <dl class="facts">
          {#each pages.forms as f (f.id)}
            <div>
              <dt>{f.title ?? formTitles.get(f.id) ?? f.id}{#if f.open === false}<Badge size="sm">{c.entries.closed}</Badge>{/if}</dt>
              <dd>{@render link(f.url)}</dd>
            </div>
          {/each}
        </dl>
      {:else}
        <p class="empty">{module.enabled ? c.entries.noAddress : c.entries.moduleOff}</p>
      {/if}
    </section>
  {:else if module.id === "imagine" && data.imagine}
    {@const im = data.imagine}
    <section class="panel k-cut ta-cut" aria-labelledby="ee-imagine">
      <h2 id="ee-imagine" class="k-section-title">{c.imagine.title}</h2>
      {#if !im.licensed}<Alert variant="warning">{c.imagine.unlicensed}</Alert>
      {:else if !im.configured}<Alert variant="warning">{c.imagine.notConfigured}</Alert>{/if}
      <UsageMeter used={im.today} max={Math.max(im.perDay, 1)} unit={c.imagine.unit} locale={app.locale} warnAt={0.8} />
      {#if im.perDay === 0}<p class="foot">{c.imagine.zero}</p>{/if}
      <dl class="facts">
        <div><dt>{c.imagine.plan}</dt><dd>{c.imagine.planNames[im.plan] ?? im.plan}</dd></div>
        {#if im.model}<div><dt>{c.imagine.model}</dt><dd class="id">{im.model}</dd></div>{/if}
        {#if im.priceUsd != null}<div><dt>{c.imagine.price}</dt><dd class="k-readout">US$ {im.priceUsd}</dd></div>{/if}
      </dl>
    </section>
  {:else if module.id === "linked-roles" && data.linked}
    {@const l = data.linked}
    <section class="panel k-cut ta-cut" aria-labelledby="ee-linked">
      <h2 id="ee-linked" class="k-section-title">{c.linked.discord}</h2>
      <dl class="facts">
        <div>
          <dt>{c.linked.state}</dt>
          <dd><StatusLight status={l.registeredAt ? "ok" : "warn"} size="sm">{l.registeredAt ? c.linked.registered(when(l.registeredAt)) : c.linked.notRegistered}</StatusLight></dd>
        </div>
        <div><dt>{c.linked.app}</dt><dd>{l.branded ? c.linked.branded : c.linked.hosted}</dd></div>
        <div><dt>{c.linked.share}</dt><dd>{#if l.shareUrl}{@render link(l.shareUrl)}{:else}—{/if}</dd></div>
      </dl>
      <form class="setup" onsubmit={register}>
        {#if needSecret}
          <label class="secret">
            <span>{c.linked.secret}</span>
            <Input type="password" bind:value={secret} autocomplete="off" spellcheck="false" minlength={8} maxlength={200} required />
          </label>
        {/if}
        <Button type="submit" size="sm" variant={l.registeredAt && !needSecret ? "outline" : "primary"} loading={busy} disabled={busy}>
          {needSecret ? c.linked.secretSave : l.registeredAt ? c.linked.again : c.linked.register}
        </Button>
      </form>
      {#if setup}
        <dl class="facts portal">
          <div><dt>{c.linked.verification}</dt><dd>{@render copyable(setup.verificationUrl)}</dd></div>
          <div><dt>{c.linked.redirect}</dt><dd>{@render copyable(setup.redirectUrl)}</dd></div>
        </dl>
      {/if}
    </section>

    <section class="panel k-cut ta-cut" aria-labelledby="ee-conn">
      <h2 id="ee-conn" class="k-section-title">{c.linked.connections}</h2>
      {#if l.connections.length}
        <ul class="rows">
          {#each l.connections as x (x.userId)}
            <li class="entry">
              <div class="line">
                <strong>{x.userName ?? x.userId}</strong>
                {#if !x.active}<Badge size="sm">{c.linked.inactive}</Badge>{/if}
                {#if x.error}<span class="bad">{x.error}</span>{/if}
              </div>
              {#if x.values}
                <div class="sub">{#each Object.entries(x.values) as [k, v] (k)}<span>{c.linked.values[k] ?? k}: <b class="k-readout">{num(v)}</b></span>{/each}</div>
              {/if}
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{c.none}</p>
      {/if}
    </section>
  {:else if module.id === "security-plus"}
    <section class="panel k-cut ta-cut" aria-labelledby="ee-backups">
      <h2 id="ee-backups" class="k-section-title">{c.security.backups}</h2>
      {#if data.backups?.length}
        <ul class="rows">
          {#each data.backups as b (b.id)}
            <li class="entry">
              <div class="line">
                <strong>{b.label ?? when(b.createdAt)}</strong>
                <Badge size="sm" variant={b.automatic ? "default" : "info"}>{b.automatic ? c.security.auto : c.security.manual}</Badge>
              </div>
              <div class="sub">
                <span>{c.security.counts(b.roles, b.channels)}</span>
                {#if b.label}<time datetime={b.createdAt}>{when(b.createdAt)}</time>{/if}
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{c.noneF}</p>
      {/if}
    </section>

    <section class="panel k-cut ta-cut" aria-labelledby="ee-quarantine">
      <h2 id="ee-quarantine" class="k-section-title">{c.security.quarantine}</h2>
      {#if data.quarantine?.length}
        <ul class="rows">
          {#each data.quarantine as q (q.userId)}
            <li class="entry">
              <div class="line">
                <span class="id">{q.userId}</span>
                <time class="push" datetime={q.at}>{when(q.at)}</time>
              </div>
              <div class="sub">
                {#if q.reason}<span>{q.reason}</span>{/if}
                <span>{c.security.rolesBack(q.roles)}</span>
              </div>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{c.none}</p>
      {/if}
    </section>
  {/if}
</div>

{#snippet link(url: string)}
  <span class="url">
    <a href={url} target="_blank" rel="noopener noreferrer">{c.open}<Icon name="external" size={13} /></a>
    <CopyButton text={url} label={url.replace(/^https?:\/\//, "")} copyLabel={c.copy} copiedLabel={c.copied} />
  </span>
{/snippet}

{#snippet copyable(url: string)}
  <CopyButton text={url} copyLabel={c.copy} copiedLabel={c.copied} />
{/snippet}

<style>
  .ee {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(19rem, 1fr));
    gap: 1rem;
    margin-bottom: 1.25rem;
  }
  .panel {
    padding: 1.125rem 1.25rem;
    min-width: 0;
  }
  .panel.wide {
    grid-column: span 2;
  }
  .panel.alarm {
    --k-edge: var(--ta-danger);
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.625rem;
  }
  .facts {
    display: grid;
    gap: 0.625rem;
    margin: 0;
  }
  .facts > div {
    display: grid;
    gap: 0.125rem;
  }
  .facts dt {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .facts dd {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    font-size: 0.9375rem;
  }
  .facts.portal {
    margin-top: 1rem;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }
  .rows {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rows > li {
    padding: 0.5rem 0;
    border-bottom: 1px solid rgb(var(--ta-border));
  }
  .rows > li:last-child {
    border-bottom: 0;
  }
  .line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem;
    min-width: 0;
  }
  .line strong {
    font-size: 0.9375rem;
  }
  .push {
    margin-left: auto;
  }
  .sub {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    margin-top: 0.25rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  time,
  .muted {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .id {
    font-family: var(--ta-font-mono);
    font-size: 0.8125rem;
  }
  .bad {
    color: rgb(var(--ta-danger));
  }
  .empty,
  .foot {
    margin: 0.25rem 0 0;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
  }
  .foot {
    margin-top: 0.75rem;
  }

  .heat {
    display: grid;
    grid-template-columns: minmax(0, 11rem) 1fr 3ch;
    align-items: center;
    gap: 0.75rem;
  }
  .heat .id {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .heat .k-readout {
    text-align: right;
  }
  .bar {
    height: 0.5rem;
    background: rgb(var(--ta-muted) / 0.25);
  }
  .bar > span {
    display: block;
    height: 100%;
    background: rgb(var(--ta-warning));
  }
  .bar > span.hot {
    background: rgb(var(--ta-danger));
  }

  details {
    margin-top: 0.375rem;
  }
  summary {
    cursor: pointer;
    font-size: 0.8125rem;
    color: rgb(var(--ta-accent));
  }
  .answers {
    display: grid;
    gap: 0.5rem;
    margin: 0.5rem 0 0;
  }
  .answers dt {
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }
  .answers dd {
    margin: 0;
    white-space: pre-wrap;
  }

  .url {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    max-width: 100%;
  }
  .url a {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: 0.875rem;
  }
  .setup {
    display: grid;
    gap: 0.625rem;
    justify-items: start;
    margin-top: 1rem;
  }
  .secret {
    display: grid;
    gap: 0.25rem;
    width: 100%;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  @media (max-width: 900px) {
    .panel.wide {
      grid-column: auto;
    }
  }
</style>
