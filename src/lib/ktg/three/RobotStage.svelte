<!--
  The KTG robot in 3D (three.js, loaded only when this mounts), with optional labels pinned to its
  body: each one follows a bone as the robot moves, and is a link when it has `href`.

    <RobotStage variant="monitor" spots={[{ id: "gw", bone: "Head", label: "Gateway", value: "En línea", tone: "ok" }]} />

  Light by default where 3D would cost too much: on a narrow screen, with data saving on, on a slow
  network, on a modest device (little memory and few cores), on a battery under 20 % that is not
  charging, or with reduced motion, it shows a still image (the sign-in's hero keeps the 3D on a
  narrow screen and a slow network estimate: only reduced motion, data saving or a weak device) of the same scene (static/posters/, about
  60–90 KB instead of three.js and the 790 KB model), with the labels in place and a "View in 3D"
  button that loads the scene and remembers the choice. Without WebGL it shows KTG's mark. The
  labels are ordinary links in the page's order, so a keyboard or a screen reader reaches them
  without the 3D.

  Each label hangs from its bone like a ship's targeting readout: a reticle on the bone (its outer
  ring turns slowly with full effects), a leader line, and the tag with its value and unit. Healthy
  is calm (no glow); only what needs a look glows. The effects level (fx.svelte.ts) decides too:
  "off" shows the still image, "reduced" draws the 3D once and keeps it still; a change rebuilds it.
-->
<script lang="ts" module>
  export interface StageSpot {
    id: string;
    /** A bone of the robot: Head, Neck, Spine2, LeftHand, RightHand, LeftLeg, RightLeg, Hips… */
    bone: string;
    label: string;
    value?: string;
    /** What the value counts ("activos", "en Discord"), dimmer beside it. */
    unit?: string;
    tone?: "ok" | "warn" | "off" | "ai";
    href?: string;
    /** The label sits to the left of the bone instead of the right. */
    side?: "left" | "right";
    /** Said elsewhere too: it steps aside on a stage narrower than this (rem), where labels crowd. */
    needs?: 20 | 26;
  }
</script>

<script lang="ts">
  import { untrack } from "svelte";

  import { Icon } from "tallao";

  import { useKtg } from "../app.svelte.ts";
  import { fx, type FxLevel } from "../fx.svelte.ts";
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
  async function wantsLight(eager: boolean): Promise<boolean> {
    if (localStorage.getItem(CHOICE) === "on") return false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
      deviceMemory?: number;
      getBattery?: () => Promise<{ charging: boolean; level: number }>;
    };
    if (nav.connection?.saveData) return true;
    // The sign-in's scene is the product's face: only an explicit wish (reduced motion, data
    // saving) or a weak device gets the still image there, not a narrow window or a network
    // estimate (Electron and some browsers report "slow-2g" on localhost).
    if (!eager) {
      if (matchMedia("(max-width: 700px)").matches) return true;
      if (/(^|-)2g$|^3g$/.test(nav.connection?.effectiveType ?? "")) return true;
    }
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
  // State: the canvas is keyed on the effects level, so a change gives a new element.
  let canvas = $state<HTMLCanvasElement>() as HTMLCanvasElement;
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

  async function start(level: FxLevel = fx.level) {
    mode = "full";
    try {
      const probe = document.createElement("canvas");
      if (!probe.getContext("webgl2") && !probe.getContext("webgl")) throw new Error("no WebGL");
      const { createRobotStage } = await import("./robot.ts");
      const s = await createRobotStage(canvas, {
        modelUrl: `${__KTG_BASE__}/models/ktg-robot.glb`,
        variant,
        follow,
        reducedMotion: level === "reduced" || matchMedia("(prefers-reduced-motion: reduce)").matches,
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

  // Built for the current effects level, and rebuilt when it changes (the canvas is keyed on it).
  $effect(() => {
    const level = fx.level;
    disposed = false;
    untrack(() => {
      if (level === "off") {
        mode = "light";
        return;
      }
      void wantsLight(variant === "hero").then((light) => {
        if (disposed) return;
        if (light) mode = "light";
        else void start(level);
      });
    });
    return () => {
      disposed = true;
      ro?.disconnect();
      stage?.dispose();
      stage = null;
      places = {};
      failed = false;
      mode = "deciding";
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

<!-- A readout runs from its bone to the stage's edge: the reticle on the bone, the leader across, the
     tag in a column at the edge (so it never leaves the stage, however the robot stands). -->
{#snippet spot(sp: StageSpot, x: string | undefined, top: string | undefined)}
  {@const left = sp.side === "left"}
  <li
    class="spot {sp.tone ?? 'ok'} {sp.side ?? 'right'}"
    class:placed={x !== undefined}
    class:needs-20={sp.needs === 20}
    class:needs-26={sp.needs === 26}
    style:left={x === undefined ? undefined : left ? "0.5rem" : `calc(${x} - 0.875rem)`}
    style:right={x === undefined ? undefined : left ? `calc(100% - ${x} - 0.875rem)` : "0.5rem"}
    style:top
  >
    <svg class="reticle" viewBox="-14 -14 28 28" width="28" height="28" aria-hidden="true">
      <circle class="orbit ta-ambient" r="11.5" />
      <path class="ticks" d="M0-14v4M0 14v-4M-14 0h4M14 0h-4" />
      <circle class="ring" r="6.5" />
      <circle class="core" r="2.75" />
    </svg>
    <span class="leader" aria-hidden="true"></span>
    <svelte:element this={sp.href ? "a" : "span"} class="tag" href={sp.href}>
      <span class="tag-label">{sp.label}</span>
      {#if sp.value}<span class="tag-value k-readout">{sp.value}{#if sp.unit}<span class="tag-unit">{sp.unit}</span>{/if}</span>{/if}
    </svelte:element>
  </li>
{/snippet}

<div class="stage {variant} {className}" bind:this={host} role={label ? "img" : undefined} aria-label={label}>
  {#key fx.level}<canvas bind:this={canvas} class:ready={!!stage} aria-hidden="true"></canvas>{/key}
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
    {#if fx.level !== "off"}<button type="button" class="load3d" onclick={show3d}><Icon name="play" size={14} />{app.t.view3d}</button>{/if}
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
    container-type: inline-size;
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
  /* The sign-in's form covers the lower corners and its mark the top left: the top right is free. */
  .hero .load3d {
    top: 1rem;
    left: auto;
    right: 1rem;
    bottom: auto;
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
  /* A readout hung from a bone: reticle · leader · tag. The reticle's centre sits on the bone. */
  .spot {
    position: absolute;
    display: flex;
    align-items: center;
    transform: translateY(-50%);
    opacity: 0;
    transition: opacity 0.6s ease-out;
    --tone: var(--ta-success);
  }
  .spot.placed {
    opacity: 1;
  }
  .spot.left {
    flex-direction: row-reverse;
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
  .reticle {
    flex: none;
    overflow: visible;
    fill: none;
    stroke: rgb(var(--tone));
  }
  .reticle .core {
    fill: rgb(var(--tone));
    stroke: none;
  }
  .reticle .ring {
    stroke-width: 1.25;
    stroke-opacity: 0.75;
  }
  .reticle .ticks {
    stroke-width: 1.25;
    stroke-opacity: 0.6;
  }
  .reticle .orbit {
    stroke-width: 1;
    stroke-opacity: 0.5;
    stroke-dasharray: 3 3.5;
    transform-box: fill-box;
    transform-origin: center;
    animation: orbit 14s linear infinite;
  }
  @keyframes orbit {
    to {
      rotate: 1turn;
    }
  }
  /* Only what needs a look glows: a setup step left, the AI waiting. Healthy is calm. */
  .spot.warn .reticle,
  .spot.ai .reticle {
    filter: drop-shadow(0 0 5px rgb(var(--tone) / 0.8));
  }
  .leader {
    flex: 1 1 auto;
    min-width: 0.75rem;
    height: 1px;
    background: linear-gradient(90deg, rgb(var(--tone) / 0.8), rgb(var(--tone) / 0.35));
    transform-origin: left center;
  }
  .left .leader {
    transform-origin: right center;
    background: linear-gradient(270deg, rgb(var(--tone) / 0.8), rgb(var(--tone) / 0.35));
  }
  .placed .leader {
    animation: draw 0.45s 0.15s var(--ta-ease-out, ease-out) both;
  }
  @keyframes draw {
    from {
      transform: scaleX(0);
    }
  }
  /* Where the room between the bone and the edge is short, the tag wraps instead of leaving it. */
  .tag {
    flex: 0 1 auto;
    min-width: min-content;
    pointer-events: auto;
    display: grid;
    gap: 0.0625rem;
    padding: 0.375rem 0.625rem 0.375rem 0.6875rem;
    color: rgb(var(--ta-text));
    text-decoration: none;
    background: rgb(var(--ta-surface) / 0.94);
    border: 1px solid rgb(var(--tone) / 0.45);
    border-radius: 0.5rem 0.1875rem;
    corner-shape: bevel round;
    /* A tone bar on the leader's side, as an instrument's channel colour. */
    box-shadow: inset 2px 0 0 rgb(var(--tone) / 0.85);
  }
  .left .tag {
    box-shadow: inset -2px 0 0 rgb(var(--tone) / 0.85);
  }
  .warn .tag,
  .ai .tag {
    box-shadow:
      inset 2px 0 0 rgb(var(--tone) / 0.85),
      0 0 18px -8px rgb(var(--tone) / 0.8);
  }
  .left.warn .tag,
  .left.ai .tag {
    box-shadow:
      inset -2px 0 0 rgb(var(--tone) / 0.85),
      0 0 18px -8px rgb(var(--tone) / 0.8);
  }
  a.tag:hover {
    border-color: rgb(var(--tone));
    background: rgb(var(--ta-elevated) / 0.96);
  }
  a.tag:focus-visible {
    outline: 2px solid rgb(var(--ta-accent));
    outline-offset: 2px;
  }
  .tag-label {
    font-size: 0.75rem;
    color: rgb(var(--ta-text-dim));
  }
  .tag-value {
    font-size: 0.9375rem;
    font-weight: 600;
    color: rgb(var(--tone));
  }
  .tag-unit {
    display: inline-block;
    white-space: nowrap;
    margin-left: 0.3em;
    font-family: var(--ta-font-sans);
    font-size: 0.75rem;
    font-weight: 500;
    color: rgb(var(--ta-text-dim));
  }

  /* A narrow stage: the units and the labels said elsewhere step aside; the rest keeps its room. */
  @container (max-width: 26rem) {
    .tag-unit,
    .spot.needs-26 {
      display: none;
    }
  }
  @container (max-width: 20rem) {
    .spot.needs-20 {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    canvas,
    .spot {
      transition: none;
    }
    .placed .leader {
      animation: none;
    }
  }
</style>
