/**
 * How much the panel moves and glows: the person's choice, in the account menu.
 *
 * - full: the 3D robot alive, the room's shader, glass on what floats, every transition.
 * - reduced: the 3D robot drawn once and still, the room still, solid bars, no idle motion (rings
 *   that turn, a light that pings). What answers a click or shows work in progress stays.
 * - off: no 3D (its still image), no animation at all, solid bars.
 *
 * It also answers WCAG 2.2.2: everything that moves on its own for more than five seconds stops
 * here, for everyone, not only for whoever set "reduce motion" in their system.
 *
 * app.html sets `data-ktg-fx` before the first paint (from the stored choice, else from the
 * system's wishes); KTG's CSS reads that attribute (glass, solid bars), and components read
 * `fx.level`. A stored choice also sets tallao's motion level (`data-tallao-motion`: full, calm,
 * reduce), which stills tallao's own ambient loops and every `.ta-ambient`; with no choice,
 * tallao follows the system setting.
 *
 * How quickly the light/dark switch is revealed is a third (`ktg-theme-speed`): quick by default,
 * since the page's capture already costs ~200 ms before the reveal starts.
 *
 * Sound is a second choice beside it, off until the person turns it on (`ktg-sound`). It drives
 * tallao/sound, so a page only needs `{@attach sound("click")}` or `play("success")`, both
 * re-exported here; while it is off they do nothing.
 */
import { motion, setMotionLevel, type MotionLevel } from "tallao/motion";
import { setSoundEnabled } from "tallao/sound";

export { play, sound, SOUND_NAMES, type SoundName } from "tallao/sound";

export type FxLevel = "full" | "reduced" | "off";
export type ThemeSpeed = "quick" | "normal" | "slow";
/** The theme reveal's length for each speed, in ms (tallao's own default is 650). */
export const THEME_SPEED_MS: Record<ThemeSpeed, number> = { quick: 350, normal: 650, slow: 1000 };

const KEY = "ktg-fx";
const SOUND_KEY = "ktg-sound";
const SPEED_KEY = "ktg-theme-speed";
const LEVELS: FxLevel[] = ["full", "reduced", "off"];
const MOTION: Record<FxLevel, MotionLevel> = { full: "full", reduced: "calm", off: "reduce" };

function initial(): FxLevel {
  if (typeof document === "undefined") return "full";
  const set = document.documentElement.dataset.ktgFx as FxLevel | undefined;
  return set && LEVELS.includes(set) ? set : "full";
}

function initialSound(): boolean {
  if (typeof localStorage === "undefined") return false;
  try {
    const on = localStorage.getItem(SOUND_KEY) === "on";
    setSoundEnabled(on);
    return on;
  } catch {
    return false;
  }
}

function initialSpeed(): ThemeSpeed {
  if (typeof localStorage === "undefined") return "quick";
  try {
    const v = localStorage.getItem(SPEED_KEY);
    return v === "normal" || v === "slow" ? v : "quick";
  } catch {
    return "quick";
  }
}

class Fx {
  level = $state<FxLevel>(initial());
  /** Interface sounds: off unless the person turned them on. */
  sound = $state(initialSound());
  /** How quickly the light/dark switch is revealed. */
  themeSpeed = $state<ThemeSpeed>(initialSpeed());

  /** Whether things may move on their own (rings, pings, the room's shader). */
  get ambient() {
    return this.level === "full" && motion.ambient;
  }

  set(level: FxLevel) {
    this.level = level;
    document.documentElement.dataset.ktgFx = level;
    setMotionLevel(MOTION[level]);
    try {
      localStorage.setItem(KEY, level);
    } catch {
      // Private mode: for this visit only.
    }
  }

  setThemeSpeed(speed: ThemeSpeed) {
    this.themeSpeed = speed;
    try {
      localStorage.setItem(SPEED_KEY, speed);
    } catch {
      // Private mode: for this visit only.
    }
  }

  setSound(on: boolean) {
    this.sound = on;
    setSoundEnabled(on);
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {
      // Private mode: for this visit only.
    }
  }
}

export const fx = new Fx();

/** Whether a route is a server page (under the shell): where pages fly between each other. */
export const inGuild = (routeId: string | null | undefined) => !!routeId?.startsWith("/(app)/[guild]");
