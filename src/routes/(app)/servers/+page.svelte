<!--
  The way in: straight to the first server, or, with none, how to get the bot into one.
-->
<script lang="ts">
  import { goto } from "$app/navigation";
  import { Button, Field, Icon, Input, toast } from "tallao";

  import { messageOf } from "#lib/dc/api.ts";
  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import Logo from "#lib/ktg/Logo.svelte";

  const app = useKtg();
  const t = app.t;

  $effect(() => {
    const first = app.guilds[0];
    if (first) goto(app.href("", first.id), { replace: true });
  });

  let id = $state("");
  let name = $state("");
  let busy = $state(false);

  async function register(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    try {
      const g = await app.api.registerGuild(id.trim(), name.trim());
      app.guilds = [...app.guilds, g];
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      busy = false;
    }
  }
</script>

{#if !app.guilds.length}
  <main class="empty">
    <div class="card k-cut ta-cut">
      <Logo size={56} glow />
      <h1>{t.noServers.title}</h1>
      <p>{t.noServers.body}</p>
      {#if app.status?.inviteUrl}
        <Button variant="primary" href={app.status.inviteUrl} target="_blank" rel="noopener">
          <Icon name="external" size={16} />{t.noServers.invite}
        </Button>
      {/if}
      <form onsubmit={register}>
        <p class="hint">{t.noServers.manual}</p>
        <div class="row">
          <Field label={t.noServers.idLabel}><Input bind:value={id} required pattern={"\\d{15,20}"} inputmode="numeric" /></Field>
          <Field label={t.noServers.nameLabel}><Input bind:value={name} required maxlength={100} /></Field>
        </div>
        <Button type="submit" variant="outline" loading={busy}>{t.noServers.register}</Button>
      </form>
    </div>
  </main>
{/if}

<style>
  .empty {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: 2rem 1rem;
  }
  .card {
    display: grid;
    justify-items: start;
    gap: 1rem;
    max-width: 36rem;
    padding: 2.25rem;
  }
  h1 {
    font-size: 1.625rem;
  }
  p {
    margin: 0;
    color: rgb(var(--ta-text-dim));
    line-height: 1.55;
  }
  form {
    display: grid;
    gap: 0.75rem;
    width: 100%;
    margin-top: 0.75rem;
    padding-top: 1.25rem;
    border-top: 1px solid rgb(var(--ta-border));
  }
  .hint {
    font-size: 0.875rem;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  @media (max-width: 560px) {
    .row {
      grid-template-columns: 1fr;
    }
  }
</style>
