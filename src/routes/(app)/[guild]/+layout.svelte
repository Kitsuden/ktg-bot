<!--
  Every server page sits in the shell; the server in the address is the one open.
  Between server pages, with every effect on (fx.ambient), the page flies: forward into a deeper
  address, back to a shallower one, while the frame stays (the root layout's cross-fade otherwise).
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { onNavigate } from "$app/navigation";
  import { page } from "$app/state";
  import { depthTransition } from "tallao/motion";

  import { useKtg } from "#lib/ktg/app.svelte.ts";
  import { fx, inGuild } from "#lib/ktg/fx.svelte.ts";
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
  const full = $derived(page.route.id === "/(app)/[guild]/commands/[bot]");

  const depth = (path: string) => path.split("/").filter(Boolean).length;
  onNavigate((navigation) => {
    const { from, to } = navigation;
    if (!fx.ambient || !document.startViewTransition || !from || !to) return;
    if (!inGuild(from.route.id) || !inGuild(to.route.id) || from.url.pathname === to.url.pathname) return;
    const direction = depth(to.url.pathname) < depth(from.url.pathname) ? "back" : "forward";
    return new Promise<void>((resolve) => {
      depthTransition(
        async () => {
          resolve();
          await navigation.complete;
        },
        { direction },
      ).catch(() => {});
    });
  });
</script>

<Shell {full}>
  {@render children()}
</Shell>

<style>
  /* The frame stays; the page (`k-page` in surface.css) is what flies (tallao's depth keyframes). */
  :global(html[data-ta-depth-transition]:root::view-transition-old(root)),
  :global(html[data-ta-depth-transition]:root::view-transition-new(root)) {
    animation: none;
  }
  :global(html[data-ta-depth-transition="forward"]::view-transition-old(k-page)) {
    animation: ta-vt-depth-recede var(--ta-vt-duration, 420ms) var(--ta-ease-in-out, ease-in-out) both;
  }
  :global(html[data-ta-depth-transition="forward"]::view-transition-new(k-page)) {
    animation: ta-vt-depth-arrive var(--ta-vt-duration, 420ms) var(--ta-ease-out, ease-out) both;
  }
  :global(html[data-ta-depth-transition="back"]::view-transition-old(k-page)) {
    animation: ta-vt-depth-approach var(--ta-vt-duration, 420ms) var(--ta-ease-in-out, ease-in-out) both;
  }
  :global(html[data-ta-depth-transition="back"]::view-transition-new(k-page)) {
    animation: ta-vt-depth-emerge var(--ta-vt-duration, 420ms) var(--ta-ease-out, ease-out) both;
  }
</style>
