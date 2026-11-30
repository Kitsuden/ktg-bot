<!--
  The sign-in screen at its own address. Without a session every page shows it (the root layout
  does); here it can also be opened on purpose, and the demo uses it to show the screen.
-->
<script lang="ts">
  import { goto } from "$app/navigation";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import Login from "#lib/ktg/Login.svelte";

  const app = useKtg();
</script>

<svelte:head><title>{app.t.login.title} · KTG Bot</title></svelte:head>

<Login onSignedIn={() => goto(app.href("", app.guilds[0]?.id ?? null))} />
