<!--
  The sign-in screen at its own address: where signing out lands. Without a session the root
  layout shows the sign-in on every address, this one included; once someone is signed in, this
  address only sends them to their first server.
-->
<script lang="ts">
  import { goto } from "$app/navigation";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import Login from "#lib/ktg/Login.svelte";

  const app = useKtg();
  const home = () => goto(app.href("", app.guilds[0]?.id ?? null), { replace: true });

  $effect(() => {
    if (app.account) void home();
  });
</script>

<svelte:head><title>{app.t.login.title} · KTG Bot</title></svelte:head>

{#if !app.account}
  <Login onSignedIn={home} />
{/if}
