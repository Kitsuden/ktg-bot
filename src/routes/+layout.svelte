<!--
  What every page shares: the fonts, the kit's tokens and KTG's look, and the kit's own words in the
  page's language. The app (sign-in, servers) is the `(app)` group; the public pages (home, pricing,
  docs, legal) are `(site)`, rendered on the server.
-->
<script lang="ts">
  // Kitsuden's fonts.md, product panels opened to users: Inter Tight, Inter, JetBrains Mono.
  // Self-hosted, variable, normal style only; the first screen's two latin files are preloaded.
  import "@fontsource-variable/inter";
  import "@fontsource-variable/inter-tight";
  import "@fontsource-variable/jetbrains-mono";
  import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
  import interTightLatin from "@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2?url";
  import "tallao/tokens.css";
  import "tallao/base.css";
  import "#lib/ktg/neon.css";
  import "#lib/ktg/surface.css";

  import { en, es, setLabels } from "tallao";

  import { pt } from "#lib/ktg/tallao-labels.pt.ts";

  import type { LayoutProps } from "./$types";

  let { data, children }: LayoutProps = $props();

  // tallao's own words (close, search, move up…) follow the page's language. Set for every
  // language, English too: on the server the kit's words outlive a request, and the next page
  // rendered must not keep the previous visitor's.
  // svelte-ignore state_referenced_locally
  setLabels({ es, en, pt }[data.locale]);
</script>

<svelte:head>
  <link rel="preload" href={interLatin} as="font" type="font/woff2" crossorigin="anonymous" />
  <link rel="preload" href={interTightLatin} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

{@render children()}
