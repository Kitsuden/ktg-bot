<!-- One line of docs or legal text: code between backticks, bare addresses as links. -->
<script lang="ts">
  import { inline } from "./inline.ts";

  let { text }: { text: string } = $props();
</script>

{#each inline(text) as part, i (i)}{#if part.kind === "code"}<code>{part.value}</code>{:else if part.kind === "link"}<a href={part.value} rel="noopener noreferrer">{part.value}</a>{:else}{part.value}{/if}{/each}
