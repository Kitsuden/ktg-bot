<!--
  The person's own account: who they are, their name, their password, whether the second factor is
  on, the devices with a session open, and signing out.

    ┌ (avatar) Name                                       Administrador · Cuenta de Kitsuden ┐
    │          correo · @usuario · desde 3 de noviembre                                    │
    ├ Tus datos ─────────────────────┬ Verificación en dos pasos ─────────────────────────┤
    │ Nombre [______] Guardar        │ ● Activada                                         │
    │ Correo (solo lectura)          ├ Salir ─────────────────────────────────────────────┤
    ├ Contraseña ────────────────────┤ [Cerrar sesión]                                    │
    │ actual · nueva · repetir       │                                                    │
    ├ Sesiones abiertas ──────────────────────────────────────────── [Cerrar las demás] ─┤
    │ ▭ Chrome en Windows · Este equipo · 190.x · activa ahora                             │
    │ ▯ Chrome en Android · 201.x · activa hace 2 horas                           [Cerrar] │
    └──────────────────────────────────────────────────────────────────────────────────────┘

  Everything goes through better-auth's own routes for the session's user (lib/dc/auth.ts), so the
  page can only ever touch the account that is signed in. Someone who signs in with Discord (the
  hosted KTG Bot) has no password, second factor or Kitsuden sessions here: they see who they are
  and how to sign out.
-->
<script lang="ts">
  import { Alert, Avatar, Badge, Button, Checkbox, Field, InlineConfirm, Input, PasswordInput, PasswordStrength, Skeleton, toast } from "tallao";

  import { AuthError, deviceOf, type DeviceSession } from "#lib/dc/auth.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";

  const app = useKtg();
  const t = app.t;
  const a = t.account;
  const me = $derived(app.account);
  const kitsuden = $derived(me?.via === "kitsuden");

  const day = new Intl.DateTimeFormat(app.locale, { dateStyle: "long" });
  const rtf = new Intl.RelativeTimeFormat(app.locale, { numeric: "auto" });
  /** "hace 2 horas", "ahora". */
  function ago(iso: string) {
    const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
    if (!Number.isFinite(s)) return "";
    const abs = Math.abs(s);
    if (abs < 60) return rtf.format(0, "second");
    if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
    if (abs < 86_400) return rtf.format(Math.round(s / 3600), "hour");
    return rtf.format(Math.round(s / 86_400), "day");
  }
  const errorOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

  // ── Their details ──
  let name = $state(app.account?.name ?? "");
  let savingName = $state(false);
  const nameChanged = $derived(!!me && name.trim() !== "" && name.trim() !== me.name);
  async function saveName(e: SubmitEvent) {
    e.preventDefault();
    if (!nameChanged || !app.account) return;
    savingName = true;
    try {
      await app.auth.rename(name.trim());
      app.account.name = name.trim();
      toast.success(a.saved);
    } catch (err) {
      toast.error(errorOf(err));
    } finally {
      savingName = false;
    }
  }

  // ── Password ──
  let hasPassword = $state<boolean | null>(null);
  let current = $state("");
  let next = $state("");
  let again = $state("");
  let signOutOthers = $state(true);
  let changing = $state(false);
  let passwordError = $state("");
  async function changePassword(e: SubmitEvent) {
    e.preventDefault();
    passwordError = next.length < 8 ? a.tooShort : next !== again ? a.mismatch : next === current ? a.same : "";
    if (passwordError) return;
    changing = true;
    try {
      await app.auth.changePassword(current, next, signOutOthers);
      current = next = again = "";
      toast.success(a.changed);
      void loadSessions();
    } catch (err) {
      // better-auth answers a wrong current password with 400 INVALID_PASSWORD.
      passwordError = err instanceof AuthError && err.status === 400 && /password/i.test(err.message) ? a.wrongCurrent : errorOf(err);
    } finally {
      changing = false;
    }
  }

  // ── Devices ──
  let sessions = $state<DeviceSession[] | null>(null);
  let sessionsError = $state("");
  let revoking = $state<string | null>(null);
  async function loadSessions() {
    try {
      sessions = await app.auth.sessions();
      sessionsError = "";
    } catch (err) {
      sessionsError = errorOf(err) || a.loadFailed;
    }
  }
  const device = (s: DeviceSession) => deviceOf(s.userAgent, a.device, a.unknownDevice);
  async function revoke(s: DeviceSession) {
    revoking = s.id;
    try {
      await app.auth.revokeSession(s.token);
      sessions = sessions?.filter((x) => x.id !== s.id) ?? null;
      toast.success(a.revoked);
    } catch (err) {
      toast.error(errorOf(err));
    } finally {
      revoking = null;
    }
  }
  async function revokeOthers() {
    revoking = "others";
    try {
      await app.auth.revokeOtherSessions();
      sessions = sessions?.filter((x) => x.current) ?? null;
      toast.success(a.othersRevoked);
    } catch (err) {
      toast.error(errorOf(err));
    } finally {
      revoking = null;
    }
  }

  // ── Leaving ──
  let leaving = $state(false);
  async function signOut() {
    leaving = true;
    try {
      await app.signOut();
    } catch (err) {
      leaving = false;
      toast.error(errorOf(err));
    }
  }

  $effect(() => {
    if (!kitsuden) return;
    app.auth.hasPassword().then(
      (has) => (hasPassword = has),
      () => (hasPassword = true),
    );
    void loadSessions();
  });
</script>

<svelte:head><title>{a.title} · KTG Bot</title></svelte:head>

<header class="k-page-head">
  <div>
    <h1>{a.title}</h1>
  </div>
</header>

{#if me}
  <div class="grid">
    <section class="card k-cut ta-cut k-reveal wide who" aria-label={me.name}>
      <Avatar name={me.name} src={me.image} size="lg" decorative />
      <div class="who-text">
        <p class="who-name">{me.name}</p>
        <p class="note">
          {#if me.email}<span>{me.email}</span>{/if}
          {#if me.username}<span>@{me.username}</span>{/if}
          {#if me.createdAt}<span>{a.since(day.format(new Date(me.createdAt)))}</span>{/if}
        </p>
      </div>
      <div class="tags">
        {#if me.role}<Badge size="sm" variant="accent">{a.roles[me.role] ?? me.role}</Badge>{/if}
        <Badge size="sm">{a.via[me.via]}</Badge>
      </div>
    </section>

    {#if kitsuden}
      <section class="card k-cut ta-cut k-reveal" aria-labelledby="details-title">
        <h2 id="details-title" class="k-section-title">{a.profileTitle}</h2>
        <form class="stack" onsubmit={saveName}>
          <Field label={a.name}>
            <div class="inline">
              <Input bind:value={name} autocomplete="name" maxlength={100} required />
              <Button type="submit" variant={nameChanged ? "primary" : "outline"} disabled={!nameChanged} loading={savingName}>{a.save}</Button>
            </div>
          </Field>
          {#if me.email}
            <Field label={a.email}>
              <Input value={me.email} readonly autocomplete="off" />
            </Field>
          {/if}
        </form>
      </section>

      <section class="card k-cut ta-cut k-reveal mfa" class:on={me.twoFactor} aria-labelledby="mfa-title">
        <h2 id="mfa-title" class="k-section-title">{a.twoFactorTitle}</h2>
        <p class="mfa-state"><span class="dot" aria-hidden="true"></span>{me.twoFactor ? a.twoFactorOn : a.twoFactorOff}</p>
        <p class="note">{me.twoFactor ? a.twoFactorOnNote : a.twoFactorOffNote}</p>
      </section>

      <section class="card k-cut ta-cut k-reveal" aria-labelledby="pw-title">
        <h2 id="pw-title" class="k-section-title">{a.passwordTitle}</h2>
        {#if hasPassword === null}
          <Skeleton height="9rem" />
        {:else if hasPassword}
          <p class="note">{a.passwordLead}</p>
          <form class="stack" onsubmit={changePassword}>
            <!-- The username lets a password manager file the new password under the right account. -->
            <input class="sr-only" type="text" autocomplete="username" value={me.email ?? me.username ?? ""} readonly tabindex="-1" aria-hidden="true" />
            <Field label={a.current}><PasswordInput bind:value={current} toggleLabel={t.login.show} autocomplete="current-password" maxlength={256} required /></Field>
            <Field label={a.next}><PasswordInput bind:value={next} toggleLabel={t.login.show} autocomplete="new-password" minlength={8} maxlength={256} required aria-describedby="pw-strength" /></Field>
            <PasswordStrength id="pw-strength" value={next} label={a.strength} userInputs={[me.name, me.email, me.username].filter((x): x is string => !!x)} />
            <Field label={a.confirm}><PasswordInput bind:value={again} toggleLabel={t.login.show} autocomplete="new-password" minlength={8} maxlength={256} required /></Field>
            <Checkbox bind:checked={signOutOthers} label={a.signOutOthers} />
            {#if passwordError}<Alert variant="error">{passwordError}</Alert>{/if}
            <div><Button type="submit" variant="primary" loading={changing}>{a.change}</Button></div>
          </form>
        {:else}
          <p class="note">{a.noPassword(t.account.via.discord)}</p>
        {/if}
      </section>
    {/if}

    <section class="card k-cut ta-cut k-reveal leave" aria-labelledby="leave-title">
      <h2 id="leave-title" class="k-section-title">{a.signOutTitle}</h2>
      <div><Button variant="danger" loading={leaving} onclick={signOut}>{a.signOut}</Button></div>
    </section>

    {#if kitsuden}
      <section class="card k-cut ta-cut k-reveal wide" aria-labelledby="sessions-title">
        <div class="head">
          <div>
            <h2 id="sessions-title" class="k-section-title">{a.sessionsTitle}</h2>
          </div>
          {#if sessions && sessions.some((s) => !s.current)}
            <InlineConfirm tone="danger" question={a.revokeOthersAsk} confirmLabel={a.revokeOthersYes} cancelLabel={t.cancel} disabled={!!revoking} onconfirm={revokeOthers}>{a.revokeOthers}</InlineConfirm>
          {/if}
        </div>
        {#if sessionsError}
          <Alert variant="error">{sessionsError}</Alert>
        {:else if !sessions}
          <Skeleton height="6rem" />
        {:else}
          <ul class="devices">
            {#each sessions as s (s.id)}
              {@const d = device(s)}
              <li class:current={s.current}>
                <span class="device-icon" aria-hidden="true">
                  {#if d.mobile}
                    <svg viewBox="0 0 24 24" width="20" height="20"><rect x="7" y="2.5" width="10" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M11 18.5h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
                  {:else}
                    <svg viewBox="0 0 24 24" width="20" height="20"><rect x="3" y="4" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8" /><path d="M8 20h8M12 16v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
                  {/if}
                </span>
                <span class="device-text">
                  <span class="device-name">{d.label}{#if s.current}<Badge size="sm" variant="success">{a.thisDevice}</Badge>{/if}</span>
                  <span class="device-meta">
                    {#if s.ip}<span class="k-readout">{s.ip}</span>{/if}
                    <span>{a.lastSeen(ago(s.updatedAt))}</span>
                  </span>
                </span>
                {#if !s.current}
                  <Button size="sm" variant="danger-ghost" aria-label={a.revokeLabel(d.label)} loading={revoking === s.id} disabled={!!revoking} onclick={() => revoke(s)}>{a.revoke}</Button>
                {/if}
              </li>
            {/each}
          </ul>
          {#if sessions.length === 1}<p class="note">{a.onlyThis}</p>{/if}
        {/if}
      </section>
    {/if}
  </div>
{/if}

<style>
  .grid {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 1rem;
    align-items: start;
  }
  .card {
    padding: 1.25rem 1.5rem 1.5rem;
  }
  .wide {
    grid-column: 1 / -1;
  }
  .note {
    margin: 0 0 0.75rem;
    font-size: 0.875rem;
    color: rgb(var(--ta-text-dim));
    line-height: 1.5;
  }
  .stack {
    display: grid;
    gap: 0.875rem;
  }
  .inline {
    display: flex;
    gap: 0.5rem;
  }
  .inline :global(input) {
    flex: 1;
    min-width: 0;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  /* Who: the avatar, the name, how they sign in. */
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem 1.25rem;
    padding: 1.25rem 1.5rem;
  }
  .who-text {
    flex: 1;
    min-width: 12rem;
  }
  .who-name {
    margin: 0 0 0.25rem;
    font-family: var(--k-font-display);
    font-size: 1.375rem;
    font-weight: 600;
  }
  .who .note {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  /* The second factor: a light that is green when on. */
  .mfa-state {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.5rem;
    font-weight: 600;
    color: rgb(var(--ta-warning));
  }
  .mfa.on .mfa-state {
    color: rgb(var(--ta-success));
  }
  .mfa.on {
    --k-edge: var(--ta-success);
  }
  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 8px currentColor;
  }

  /* Devices. */
  .devices {
    display: grid;
    margin: 0.25rem 0 0;
    padding: 0;
    list-style: none;
  }
  .devices li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.875rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid rgb(var(--ta-border) / 0.6);
  }
  .devices li:last-child {
    border-bottom: 0;
  }
  .device-icon {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 0.75rem;
    color: rgb(var(--ta-text-dim));
    background: rgb(var(--ta-surface) / 0.7);
    border: 1px solid rgb(var(--k-glass-edge));
  }
  .current .device-icon {
    color: rgb(var(--ta-accent));
    border-color: rgb(var(--ta-accent) / 0.45);
    box-shadow: 0 0 14px -4px rgb(var(--ta-accent) / 0.7);
  }
  .device-text {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }
  .device-name {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-weight: 600;
  }
  .device-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.125rem 0.875rem;
    font-size: 0.8125rem;
    color: rgb(var(--ta-text-dim));
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  @media (max-width: 860px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
