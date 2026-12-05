<!--
  Publishing, as the kon does it: save, mark the blueprint published, switch its module
  (`blueprint-<id>`) on in each chosen server, and sync that server's slash commands. Each part is a
  step you watch happen; a failure stops there and says why, with the rest left as they were.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { Button, Checkbox, Dialog, Steps, toast, type StepStatus } from "tallao";
  import { confetti } from "tallao/motion";

  import { fx } from "#lib/ktg/fx.svelte.ts";

  import { messageOf } from "#lib/dc/api.ts";

  import type { Studio } from "./state.svelte";

  let { studio, open = $bindable(false) }: { studio: Studio; open?: boolean } = $props();
  const t = $derived(studio.t);

  let picked = $state<Record<string, boolean>>({});
  const chosen = $derived(Object.keys(picked).filter((id) => picked[id]));
  let progress = $state<Array<{ title: string; status: StepStatus; description?: string }>>([]);
  let busy = $state(false);

  const guilds = $derived(studio.guilds.filter((g) => !g.leftAt));
  const blocked = $derived(studio.problems.length > 0);

  // Each time it opens it starts over: no old progress, the first server ticked.
  let wasOpen = false;
  $effect(() => {
    if (open && !wasOpen)
      untrack(() => {
        progress = [];
        if (!chosen.length && guilds[0]) picked[guilds[0].id] = true;
      });
    wasOpen = open;
  });

  async function publish() {
    if (!studio.bot) return;
    busy = true;
    const names = new Map(guilds.map((g) => [g.id, g.name]));
    const plan: Array<{ title: string; run: () => Promise<unknown> }> = [];
    if (studio.dirty) plan.push({ title: t.publishSteps.save, run: () => studio.save() });
    plan.push({ title: t.publishSteps.publish, run: () => studio.markPublished() });
    for (const id of chosen) {
      plan.push({ title: t.publishSteps.enable(names.get(id) ?? id), run: () => studio.api.enableOnServer(id, studio.bot!.id) });
      plan.push({ title: t.publishSteps.sync(names.get(id) ?? id), run: () => studio.api.syncCommands(id) });
    }
    progress = plan.map((p) => ({ title: p.title, status: "pending" as StepStatus }));
    for (const [i, p] of plan.entries()) {
      progress[i].status = "running";
      try {
        await p.run();
        progress[i].status = "done";
      } catch (e) {
        progress[i] = { ...progress[i], status: "failed", description: messageOf(e) };
        for (let j = i + 1; j < progress.length; j++) progress[j].status = "skipped";
        busy = false;
        return;
      }
    }
    busy = false;
    toast.success(t.publishedToast);
    // The bot is live: a short burst, only with full effects (confetti() itself stays still under reduced motion).
    if (fx.ambient) confetti({ count: 90, colors: ["#3dc1ea", "#9045e4", "#6189e8", "#ffffff"] });
  }
</script>

<Dialog bind:open title={t.publishTitle} description={t.publishBody} size="md" closeLabel={t.close}>
  {#if progress.length}
    <Steps steps={progress} label={t.publishTitle} />
  {:else if guilds.length}
    <fieldset>
      <legend>{t.servers}</legend>
      {#each guilds as g (g.id)}
        <Checkbox bind:checked={() => picked[g.id] ?? false, (on) => (picked[g.id] = on)} label={g.name} />
      {/each}
    </fieldset>
  {:else}
    <p class="none">{t.noServers}</p>
  {/if}
  {#if blocked && !progress.length}
    <p class="blocked">{t.fixFirst}: {t.problems(studio.problems.length)}</p>
  {/if}

  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t.close}</Button>
    {#if !progress.length || progress.some((p) => p.status === "failed")}
      <Button variant="primary" onclick={publish} loading={busy} disabled={busy || blocked || !studio.bot}>{t.publishNow}</Button>
    {/if}
  {/snippet}
</Dialog>

<style>
  fieldset {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.5rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: rgb(var(--ta-text-dim));
  }
  .none,
  .blocked {
    margin: 0;
    color: rgb(var(--ta-text-dim));
  }
  .blocked {
    margin-top: 0.75rem;
    color: rgb(var(--ta-danger));
  }
</style>
