<!--
  The room behind the panel, alive: ribbons of liquid chrome drawn by one small fragment shader
  (WebGL, no library), in place of the still image (backdrops/ribbons.webp, body::before in
  neon.css). It is the same picture, slowly drifting.

  Light by design:
  - it starts late (after the page is idle) and draws at half resolution, at most 30 frames a second;
  - it pauses while the tab is hidden and stops in the light theme (where the room has no chrome);
  - it never starts below "full" effects (fx.svelte.ts), with reduced motion, data saving, a narrow
    screen or a modest device: the still image stays, and it stays too if WebGL is missing or the
    context is lost. Choosing fewer effects stops it at once.
  Its brightness is capped like the image's, and it sits under the same opacity and mask, so the
  text over the panels keeps its measured contrast.
-->
<script lang="ts">
  import { fx } from "./fx.svelte.ts";

  let canvas: HTMLCanvasElement;
  let live = $state(false);

  const VERTEX = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
  // Four ribbons: a dark metal body tinted violet to cyan, and a thin specular line that slides
  // across each one as it turns. Premultiplied alpha: where there is no ribbon, nothing is drawn.
  const FRAGMENT = `
precision mediump float;
uniform vec2 r;
uniform float t;
const vec3 violet = vec3(0.565, 0.271, 0.894);
const vec3 cyan = vec3(0.239, 0.757, 0.918);
const vec3 blue = vec3(0.380, 0.537, 0.910);
void main() {
  vec2 uv = gl_FragCoord.xy / r;
  vec2 p = vec2(uv.x * r.x / r.y, uv.y);
  vec3 col = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    float i = float(k);
    float centre = 0.22 + i * 0.17;
    float speed = 0.05 + 0.018 * i;
    float wave = sin(p.x * (1.6 + i * 0.35) + t * speed * 6.0 + i * 1.7) * 0.07
               + sin(p.x * (0.55 + i * 0.2) - t * speed * 3.5 + i * 3.1) * 0.05;
    float width = 0.028 + 0.012 * sin(p.x * 0.9 + t * 0.2 + i);
    float d = (p.y - centre - wave) / width;
    float body = smoothstep(1.0, 0.0, abs(d));
    float turn = 0.45 * sin(p.x * 1.1 - t * 0.35 + i * 2.0);
    float spec = pow(max(0.0, 1.0 - abs(d - turn)), 14.0);
    vec3 tint = mix(mix(violet, blue, 0.5 + 0.5 * sin(p.x * 1.3 + t * 0.12 + i)), cyan, 0.5 + 0.5 * sin(p.x * 0.7 - t * 0.09 + i * 1.3));
    col += body * (tint * 0.28 * (1.0 - abs(d) * 0.6) + vec3(spec) * 0.75);
  }
  col = min(col, vec3(0.92));
  float a = max(max(col.r, col.g), col.b);
  gl_FragColor = vec4(col, a);
}`;

  $effect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    if (!fx.ambient) return;
    if (matchMedia("(max-width: 767.98px)").matches) return;
    if (nav.connection?.saveData) return;
    if ((nav.deviceMemory ?? 8) <= 4 && (navigator.hardwareConcurrency ?? 8) <= 4) return;

    let stop = () => {};
    const begin = () => {
      const gl = canvas.getContext("webgl", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "low-power" });
      if (!gl) return;
      const shader = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERTEX));
      gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAGMENT));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      const uR = gl.getUniformLocation(prog, "r");
      const uT = gl.getUniformLocation(prog, "t");

      const size = () => {
        // Half resolution: the ribbons are soft, and the GPU does a quarter of the work.
        const scale = 0.5;
        canvas.width = Math.max(1, Math.round(innerWidth * scale));
        canvas.height = Math.max(1, Math.round(innerHeight * scale));
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uR, canvas.width, canvas.height);
      };
      size();

      const dark = () => document.documentElement.dataset.tallaoTheme !== "light";
      const start = performance.now();
      let frame = 0;
      let last = 0;
      const draw = (now: number) => {
        frame = requestAnimationFrame(draw);
        if (now - last < 33) return;
        last = now;
        gl.uniform1f(uT, (now - start) / 1000);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const run = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        const on = !document.hidden && dark();
        if (on) frame = requestAnimationFrame(draw);
        live = dark();
        document.documentElement.classList.toggle("k-live-room", live);
      };
      run();

      const themeWatch = new MutationObserver(run);
      themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tallao-theme"] });
      document.addEventListener("visibilitychange", run);
      addEventListener("resize", size);
      const lost = (e: Event) => {
        e.preventDefault();
        stop();
      };
      canvas.addEventListener("webglcontextlost", lost);
      stop = () => {
        cancelAnimationFrame(frame);
        themeWatch.disconnect();
        document.removeEventListener("visibilitychange", run);
        removeEventListener("resize", size);
        canvas.removeEventListener("webglcontextlost", lost);
        live = false;
        document.documentElement.classList.remove("k-live-room");
      };
    };

    // Late: once the page has settled.
    // Safari has no requestIdleCallback: a timer there.
    const idle = "requestIdleCallback" in window;
    const handle = idle ? requestIdleCallback(begin, { timeout: 2500 }) : setTimeout(begin, 1200);
    return () => {
      if (idle) cancelIdleCallback(handle as number);
      else clearTimeout(handle as ReturnType<typeof setTimeout>);
      stop();
    };
  });
</script>

<canvas bind:this={canvas} class="room" class:live aria-hidden="true"></canvas>

<style>
  .room {
    position: fixed;
    inset: 0;
    z-index: -1;
    width: 100%;
    height: 100%;
    pointer-events: none;
    opacity: 0;
    transition: opacity 1.2s ease-out;
    -webkit-mask: radial-gradient(130% 100% at 60% 55%, #000 35%, transparent 85%);
    mask: radial-gradient(130% 100% at 60% 55%, #000 35%, transparent 85%);
  }
  /* The same opacity as the still image it replaces (neon.css, --k-backdrop-opacity). */
  .room.live {
    opacity: var(--k-backdrop-opacity, 0.24);
  }
</style>
