<!--
  The KTG robot in 3D (three.js, loaded only when this mounts), with optional labels pinned to its
  body: each one follows a bone as the robot moves, and is a link when it has `href`.

    <RobotStage variant="monitor" spots={[{ id: "gw", bone: "Head", label: "Gateway", value: "En línea", tone: "ok" }]} />

  Light by default where 3D would cost too much: on a narrow screen, with data saving on, on a slow
  network, on a modest device (little memory and few cores), on a battery under 20 % that is not
  charging, or with reduced motion, it shows a still image of the same scene (static/posters/, about
  60–90 KB instead of three.js and the 790 KB model), with the labels in place and a "View in 3D"
  button that loads the scene and remembers the choice. Without WebGL it shows KTG's mark. The
  labels are ordinary links in the page's order, so a keyboard or a screen reader reaches them
  without the 3D.
-->
<script lang="ts" module>
  export interface StageSpot {
    id: string;
    /** A bone of the robot: Head, Neck, Spine2, LeftHand, RightHand, LeftLeg, RightLeg, Hips… */
    bone: string;
    label: string;
    value?: string;
    tone?: "ok" | "warn" | "off" | "ai";
    href?: string;
    /** The label sits to the left of the bone instead of the right. */
    side?: "left" | "right";
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";

  import { Icon } from "tallao";

  import { useKtg } from "../app.svelte.ts";
  import Logo from "../Logo.svelte";
  import type { Stage, StageVariant } from "./robot.ts";

  /** Still images of each scene, taken from the 3D itself. */
  const POSTERS: Record<StageVariant, string> = {
    hero: `${__KTG_BASE__}/posters/robot-hero.webp`,
    monitor: `${__KTG_BASE__}/posters/robot-full.webp`,
  };
  /** Where each bone sits on the monitor's still image (% of its 4:5 box), measured on the 3D. */
  const POSTER_BONES: Record<string, { x: number; y: number }> = {
    Head: { x: 50, y: 9.7 },
    Spine2: { x: 50, y: 30.2 },
    LeftHand: { x: 70.4, y: 49.4 },
    RightHand: { x: 29.6, y: 49.4 },
    LeftLeg: { x: 60.3, y: 67.2 },
  };
  const CHOICE = "ktg-3d";

  /** Whether this device should get the still image rather than the 3D scene. */
  async function wantsLight(): Promise<boolean> {
    if (localStorage.getItem(CHOICE) === "on") return false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    if (matchMedia("(max-width: 700px)").matches) return true;
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
      deviceMemory?: number;
      getBattery?: () => Promise<{ charging: boolean; level: number }>;
    };
    if (nav.connection?.saveData) return true;
    if (/(^|-)2g$|^3g$/.test(nav.connection?.effectiveType ?? "")) return true;
    if ((nav.deviceMemory ?? 8) <= 4 && (navigator.hardwareConcurrency ?? 8) <= 4) return true;
    try {
      const battery = await nav.getBattery?.();
      if (battery && !battery.charging && battery.level < 0.2) return true;
    } catch {
      // No battery API: nothing to go by.
    }
    return false;
  }

  let {
    variant = "hero",
    spots = [],
    follow = true,
    beat = 0,
    label,
    onReady,
    class: className = "",
  }: {
    variant?: StageVariant;
    spots?: StageSpot[];
    follow?: boolean;
    /** Flashes the robot's light each `beat` milliseconds (0: never), e.g. the server's pace. */
    beat?: number;
    /** What the scene shows, for screen readers. */
    label?: string;
    /** The scene once it is drawn: the sign-in talks to it (`react`). */
    onReady?: (stage: Stage) => void;
    class?: string;
  } = $props();

  const app = useKtg();

  let host: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let stage = $state<Stage | null>(null);
  let failed = $state(false);
  let places = $state<Record<string, { x: number; y: number }>>({});
  /** deciding → light (the still image) or full (the 3D scene). */
  let mode = $state<"deciding" | "light" | "full">("deciding");
  let disposed = false;
  let ro: ResizeObserver | undefined;

  const reproject = () => {
    if (!stage) return;
    const next: Record<string, { x: number; y: number }> = {};
    for (const sp of spots) {
      const p = stage.project(sp.bone);
      if (p) next[sp.id] = p;
    }
    places = next;
  };

  async function start() {
    mode = "full";
    try {
      const probe = document.createElement("canvas");
      if (!probe.getContext("webgl2") && !probe.getContext("webgl")) throw new Error("no WebGL");
      const { createRobotStage } = await import("./robot.ts");
      const s = await createRobotStage(canvas, {
        modelUrl: `${__KTG_BASE__}/models/ktg-robot.glb`,
        variant,
        follow,
        reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
        onFrame: () => {
          if (spots.length) reproject();
        },
      });
      if (disposed) return s.dispose();
      stage = s;
      onReady?.(s);
      ro = new ResizeObserver(() => s.resize());
      ro.observe(host);
      reproject();
    } catch {
      failed = true;
    }
  }

  /** The person asked for the 3D on a device that got the still image: load it and remember. */
  function show3d() {
    try {
      localStorage.setItem(CHOICE, "on");
    } catch {
      // Private mode: only this time.
    }
    void start();
  }

  onMount(() => {
    void wantsLight().then((light) => {
      if (disposed) return;
      if (light) mode = "light";
      else void start();
    });
    return () => {
      disposed = true;
      ro?.disconnect();
      stage?.dispose();
      stage = null;
    };
  });

  // The server's pace: a flash of the rim on every beat.
  $effect(() => {
    if (!stage || !beat) return;
    const s = stage;
    const id = setInterval(() => s.pulse(0.7), Math.max(600, beat));
    return () => clearInterval(id);
  });

  function onPointer(e: PointerEvent) {
    if (!stage || !follow) return;
    const r = host.getBoundingClientRect();
    stage.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  }
</script>

<svelte:window onpointermove={onPointer} />

{#snippet spot(sp: StageSpot, left: string | undefined, top: string | undefined)}
  <li class="spot {sp.tone ?? 'ok'} {sp.side ?? 'right'}" class:placed={left !== undefined} style:left style:top>
    <span class="dot" aria-hidden="true"></span>
    <svelte:element this={sp.href ? "a" : "span"} class="tag" href={sp.href}>
      <span class="tag-label">{sp.label}</span>
      {#if sp.value}<span class="tag-value k-readout">{sp.value}</span>{/if}
    </svelte:element>
  </li>
{/snippet}

<div class="stage {variant} {className}" bind:this={host} role={label ? "img" : undefined} aria-label={label}>
  <canvas bind:this={canvas} class:ready={!!stage} aria-hidden="true"></canvas>
  {#if mode === "light"}
    <div class="poster">
      <div class="poster-box">
        <img src={POSTERS[variant]} alt="" decoding="async" />
        {#if spots.length}
          <ul class="spots">
            {#each spots as sp (sp.id)}
              {@const p = POSTER_BONES[sp.bone]}
              {#if p}{@render spot(sp, `${p.x}%`, `${p.y}%`)}{/if}
            {/each}
          </ul>
        {/if}
      </div>
    </div>
    <button type="button" class="load3d" onclick={show3d}><Icon name="play" size={14} />{app.t.view3d}</button>
  {:else if !stage}
    <div class="placeholder" aria-hidden="true"><Logo size={variant === "hero" ? 120 : 96} glow /></div>
  {/if}
  {#if failed}
    <span class="st-visually-hidden">3D</span>
  {/if}
  {#if spots.length && mode === "full"}
    <ul class="spots">
      {#each spots as sp (sp.id)}
        {@const p = places[sp.id]}
        {@render spot(sp, p ? `${p.x}px` : undefined, p ? `${p.y}px` : undefined)}
      {/each}
    </ul>
  {/if}
</div>

<style>
  .stage {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 18rem;
    overflow: hidden;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    transition: opacity 0.9s var(--ta-ease-out, ease-out);
  }
  canvas.ready {
    opacity: 1;
  }
  /* The still image: the monitor's keeps its 4:5 box (the labels are placed in it), the sign-in's
     covers the stage like the 3D does. */
  /* The box is the largest 4:5 that fits the stage either way (container units, so it never
     overflows a narrow stage). */
  .poster {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    container-type: size;
  }
  .poster-box {
    position: relative;
    width: min(100cqw, 80cqh);
    aspect-ratio: 4 / 5;
  }
  .poster img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .hero .poster-box {
    width: 100%;
    height: 100%;
    aspect-ratio: auto;
  }
  .hero .poster img {
    object-fit: cover;
    object-position: 50% 30%;
  }
  .poster .spots {
    position: absolute;
    inset: 0;
  }
  /* On the still image a long value wraps instead of leaving the stage. */
  .poster .tag {
    max-width: 40cqw;
    white-space: normal;
  }
  .load3d {
    position: absolute;
    right: 0.75rem;
    bottom: 0.75rem;
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 2.75rem;
    padding: 0 0.875rem;
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 600;
    color: #eef0ff;
    background: rgb(22 24 44 / 0.6);
    border: 1px solid rgb(255 255 255 / 0.16);
    border-radius: 999px;
    backdrop-filter: blur(10px);
    cursor: pointer;
  }
  .load3d:hover {
    border-color: rgb(var(--ta-accent));
  }
  .load3d:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .hero .load3d {
    right: auto;
    bottom: auto;
    top: 0.75rem;
    left: 0.75rem;
  }

  .placeholder {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    opacity: 0.7;
  }

  .spots {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    pointer-events: none;
  }
  .spot {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    transform: translate(-0.3125rem, -50%);
    opacity: 0;
    transition: opacity 0.6s ease-out;
    --tone: var(--ta-success);
  }
  .spot.placed {
    opacity: 1;
  }
  .spot.left {
    flex-direction: row-reverse;
    transform: translate(calc(-100% + 0.3125rem), -50%);
  }
  .spot.warn {
    --tone: var(--ta-warning);
  }
  .spot.off {
    --tone: var(--ta-subtle);
  }
  .spot.ai {
    --tone: var(--ta-accent-2);
  }
  .dot {
    flex: none;
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 50%;
    background: rgb(var(--tone));
    box-shadow:
      0 0 0 3px rgb(var(--tone) / 0.25),
      0 0 14px rgb(var(--tone) / 0.8);
  }
  .tag {
    pointer-events: auto;
    display: grid;
    gap: 0.0625rem;
    padding: 0.375rem 0.625rem;
    color: rgb(var(--ta-text));
    text-decoration: none;
    white-space: nowrap;
    background: rgb(var(--ta-surface) / 0.72);
    border: 1px solid rgb(var(--tone) / 0.45);
    border-radius: var(--ta-radius);
    backdrop-filter: blur(10px);
  }
  a.tag:hover {
    border-color: rgb(var(--tone));
  }
  a.tag:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .tag-label {
    font-size: 0.6875rem;
    color: rgb(var(--ta-text-dim));
  }
  .tag-value {
    font-size: 0.875rem;
    color: rgb(var(--tone));
  }

  @media (prefers-reduced-motion: reduce) {
    canvas,
    .spot {
      transition: none;
    }
  }
</style>
