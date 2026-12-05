<!--
  Asks before unsaved changes are lost. An in-app link, back or forward opens a dialog (discard or
  keep editing); closing or reloading the tab gets the browser's own question. `ask()` serves
  actions that drop changes without navigating, such as opening another bot in the editor.
-->
<script lang="ts">
  import { ConfirmDialog } from "tallao";
  import { beforeNavigate, goto } from "$app/navigation";

  import { useKtg } from "#lib/ktg/app.svelte.ts";

  let { dirty }: { dirty: boolean } = $props();
  const t = useKtg().t.leave;

  let open = $state(false);
  // Where the user was going, kept while the dialog is up.
  let target: URL | null = null;
  let answer: ((ok: boolean) => void) | null = null;
  let leaving = false;

  beforeNavigate((nav) => {
    if (!dirty || leaving) return;
    // Closing or reloading the tab: cancelling makes the browser ask.
    if (nav.type === "leave") return nav.cancel();
    if (!nav.to) return;
    nav.cancel();
    target = nav.to.url;
    answer = null;
    open = true;
  });

  /** Whether the changes may be dropped: true at once when there are none. */
  export function ask(): Promise<boolean> {
    if (!dirty) return Promise.resolve(true);
    target = null;
    open = true;
    return new Promise((resolve) => (answer = resolve));
  }

  function settle(ok: boolean) {
    open = false;
    answer?.(ok);
    answer = null;
    const to = target;
    target = null;
    if (ok && to) {
      leaving = true;
      goto(to).finally(() => (leaving = false));
    }
  }
</script>

<ConfirmDialog
  {open}
  title={t.title}
  description={t.body}
  confirmLabel={t.discard}
  cancelLabel={t.stay}
  variant="danger"
  onConfirm={() => settle(true)}
  onCancel={() => settle(false)}
/>
