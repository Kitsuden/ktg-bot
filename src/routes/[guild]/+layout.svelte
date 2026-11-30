<!-- Every server page sits in the shell; the server in the address is the one open. -->
<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import Shell from "#lib/ktg/Shell.svelte";

  import type { LayoutProps } from "./$types";

  let { params, children }: LayoutProps = $props();
  const app = useKtg();

  // Only the address opens a server; what opening reads and writes must not re-run it.
  $effect(() => {
    const id = params.guild;
    untrack(() => app.openGuild(id));
  });

  // The command editor fills the main area.
  const full = $derived(page.route.id === "/[guild]/commands/[bot]");
</script>

<Shell {full}>
  {@render children()}
</Shell>
