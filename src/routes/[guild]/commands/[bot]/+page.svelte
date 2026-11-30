<!--
  The command editor for one custom command bot (KTG Studio), filling the shell's main area.
  The address follows the bot open in it: switching bots in its menu, or creating one, updates it.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import Builder from "#lib/studio/Builder.svelte";
  import { COPY as STUDIO_COPY } from "#lib/studio/copy.ts";
  import { Studio } from "#lib/studio/state.svelte.ts";

  import type { PageProps } from "./$types";

  let { params }: PageProps = $props();
  const app = useKtg();

  const studio = new Studio(app.api, STUDIO_COPY[app.locale]);
  // svelte-ignore state_referenced_locally
  studio.start(params.bot);

  // Address → editor (back/forward): only a change of address opens another bot.
  $effect(() => {
    const want = params.bot;
    untrack(() => {
      if (studio.load.kind === "ready" && studio.bot && studio.bot.id !== want && studio.bots.some((b) => b.id === want)) studio.open(want);
    });
  });
  // Editor → address (its bot menu, a new bot, a template): only a change of bot moves the address.
  $effect(() => {
    const id = studio.bot?.id;
    untrack(() => {
      if (id && id !== params.bot) goto(app.href(`commands/${id}`), { replace: true });
    });
  });
</script>

<Builder {studio} backHref={app.href("commands")} backLabel={app.t.commands.title} />
