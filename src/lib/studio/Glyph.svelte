<!--
  Which tallao icon stands for each step category and entry kind: the shape says what kind of
  thing it is before the words do. Decorative: the label next to it is what assistive tech reads.
-->
<script lang="ts" module>
  import type { IconName } from "tallao";

  const GLYPHS: Record<string, IconName> = {
    Messages: "message",
    Discord: "hash",
    Rewards: "coin",
    "Flow and data": "branch",
    "Kons and AI": "chip",
    command: "slash",
    subcommand: "slash",
    component: "pill",
    modal: "form",
    trigger: "bolt",
  };
</script>

<script lang="ts">
  import { Icon } from "tallao";

  let { name, size = 18 }: { name: string; size?: number } = $props();
</script>

<Icon name={GLYPHS[name] ?? "bolt"} {size} strokeWidth={1.6} />
