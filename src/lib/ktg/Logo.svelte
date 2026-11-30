<!--
  KTG's mark: the K, T and G as one maze of monoline strokes in a circle, in the brand gradient
  (violet at the top left, through blue, to cyan at the bottom right).
  The strokes come from KTG's own logo as a mask (`ktg-mark.png`, white on transparent) and the
  gradient is painted under it, so the mark keeps its colours on dark and on light themes.
  Decorative next to the wordmark; with `label` it names itself.
-->
<script lang="ts">
  import mark from "./ktg-mark.png";

  let { size = 28, label, glow = false }: { size?: number; label?: string; glow?: boolean } = $props();
</script>

<!-- The glow sits on the wrapper: a mask is applied after filters, so it would cut the light off. -->
<span class="wrap" class:glow role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : "true"}>
  <span class="logo" style:--size="{size}px" style:--mark="url({mark})"></span>
</span>

<style>
  .wrap {
    flex: none;
    display: inline-flex;
  }
  .logo {
    display: inline-block;
    width: var(--size);
    height: var(--size);
    background: var(--k-brand);
    -webkit-mask: var(--mark) center / contain no-repeat;
    mask: var(--mark) center / contain no-repeat;
  }
  /* A soft light behind the strokes, for a mark shown large on its own. */
  .glow {
    filter: drop-shadow(0 0 10px rgb(var(--k-violet) / 0.45)) drop-shadow(0 0 18px rgb(var(--k-cyan) / 0.25));
  }
</style>
