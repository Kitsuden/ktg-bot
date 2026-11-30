/**
 * The KTG robot on a podium of light, in three.js. Loaded on demand (the app's bundle never carries
 * three until a scene shows). Used by the sign-in screen and by the server's home as a live monitor.
 *
 * - The model is `static/models/ktg-robot.glb`, built by `scripts/model.mjs` from the owner's FBX:
 *   meshopt-compressed, no textures. It is painted here: dark chrome that reflects a soft room,
 *   with a rim of light in KTG's gradient (violet at the top, cyan at the feet) that grows with the
 *   viewing angle, like the brand's neon outlines.
 * - It breathes, floats a little, and glances toward the pointer: a small turn of the neck, the body
 *   barely, slowly. `pulse()` flashes the rim
 *   (the home calls it as the server's activity ticks).
 * - `project(bone)` gives a bone's place on screen, for labels pinned to the body.
 * - It stops drawing when off screen or in a hidden tab, and draws one still frame with reduced
 *   motion. `dispose()` frees the GPU.
 * - The `hero` variant (the sign-in) is a close-up: the robot's head and shoulders fill the frame,
 *   three-quarters toward the form, before a giant outlined "KTG" in the brand gradient and a halo
 *   of light, on its own night sky, with bloom. Its entrance: the bust is printed as a hologram from
 *   the chest up while the camera glides in. It answers the form:
 *   `react("type")` on each key, `react("error")` (red, a shudder) and `react("success")` (a surge,
 *   the camera pushes in). The `monitor` variant (the server's home) stays light: transparent, no
 *   bloom, no floor.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type StageVariant = "hero" | "monitor";

export interface StageOptions {
  modelUrl: string;
  variant?: StageVariant;
  /** Head follows the pointer (default true). */
  follow?: boolean;
  reducedMotion?: boolean;
  /** Called on every drawn frame, after the robot moved (labels re-project here). */
  onFrame?: () => void;
}

export interface Stage {
  /** Pointer in -1…1 across the stage (0 is the centre). */
  setPointer(x: number, y: number): void;
  /** A bone's position on the canvas in CSS pixels, or null when unknown. */
  project(bone: string): { x: number; y: number } | null;
  /** A flash of the rim light (0…1). */
  pulse(strength?: number): void;
  /** The sign-in's form talking to the scene: a key, a refusal, a success. */
  react(kind: "type" | "error" | "success"): void;
  resize(): void;
  dispose(): void;
}

const VIOLET = new THREE.Color("#9045e4");
const BLUE = new THREE.Color("#6189e8");
const CYAN = new THREE.Color("#3dc1ea");
const CRIMSON = new THREE.Color("#f0527a");

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/**
 * Dark chrome with KTG's gradient rim, added to the emissive light of the standard shader. With the
 * model's own material, it keeps that one's surface detail (panel lines, occlusion, worn and bare
 * metal) and its lights, which glow in KTG's cyan.
 */
function brandMaterial(minY: number, maxY: number, source?: THREE.MeshStandardMaterial) {
  const uniforms = {
    uTop: { value: VIOLET.clone() },
    uBottom: { value: CYAN.clone() },
    uRim: { value: 1.1 },
    uMinY: { value: minY },
    uMaxY: { value: maxY },
    /** Fragments above this world height are not drawn yet: the hologram print. */
    uReveal: { value: 99 },
  };
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#181a2e"),
    metalness: 0.92,
    roughness: 0.3,
    clearcoat: 0.7,
    clearcoatRoughness: 0.18,
    envMapIntensity: 0.9,
  });
  if (source?.normalMap) {
    material.normalMap = source.normalMap;
    material.normalScale.set(1.15, 1.15);
    material.aoMap = source.aoMap;
    material.aoMapIntensity = 1.2;
    // The maps carry the variation; the factors keep the armour dark and glossy overall.
    material.roughnessMap = source.roughnessMap;
    material.roughness = 0.5;
    material.metalnessMap = source.metalnessMap;
    material.metalness = 1;
    material.clearcoat = 0.8;
    material.clearcoatRoughness = 0.12;
    material.emissiveMap = source.emissiveMap;
    material.emissive = CYAN.clone().multiplyScalar(2.2);
  }
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRimWorld;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvRimWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vRimWorld;\nuniform vec3 uTop;\nuniform vec3 uBottom;\nuniform float uRim;\nuniform float uMinY;\nuniform float uMaxY;\nuniform float uReveal;"
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float rimFacing = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0);
        float rimAmount = pow(1.0 - rimFacing, 2.6);
        float rimHeight = clamp((vRimWorld.y - uMinY) / max(uMaxY - uMinY, 0.0001), 0.0, 1.0);
        totalEmissiveRadiance += mix(uBottom, uTop, rimHeight) * rimAmount * uRim;
        if (vRimWorld.y > uReveal) discard;
        float printEdge = smoothstep(uReveal - 0.04, uReveal, vRimWorld.y);
        totalEmissiveRadiance += uBottom * printEdge * 2.6;`
      );
  };
  return { material, uniforms };
}

/** A soft round glow, for the podium and the particles. */
function glowTexture(inner: string, outer: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function createRobotStage(canvas: HTMLCanvasElement, options: StageOptions): Promise<Stage> {
  const variant = options.variant ?? "hero";
  const follow = options.follow ?? true;
  const still = !!options.reducedMotion;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = variant === "hero" ? 1.1 : 0.95;
  renderer.setClearColor(0x000000, 0);
  const cinematic = variant === "hero";

  const scene = new THREE.Scene();
  if (cinematic) {
    // The banner's night, painted on the sky: indigo at the top, teal at the bottom, and fog of the
    // same blue so the floor's grid dissolves into the distance.
    const sky = document.createElement("canvas");
    sky.width = 4;
    sky.height = 256;
    const g = sky.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#1c1745");
    grad.addColorStop(0.6, "#0d0e1d");
    grad.addColorStop(1, "#0b2628");
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 256);
    const skyTexture = new THREE.CanvasTexture(sky);
    skyTexture.colorSpace = THREE.SRGBColorSpace;
    scene.background = skyTexture;
    scene.fog = new THREE.FogExp2(new THREE.Color("#111329"), 0.05);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  // Little ambient light: the night stays dark, and the coloured lights carve the armour.
  scene.environmentIntensity = variant === "hero" ? 0.5 : 0.4;

  const camera = new THREE.PerspectiveCamera(variant === "hero" ? 28 : 30, 1, 0.05, 100);

  // Light in the brand's colours: violet key from the upper left, cyan rim from behind on the
  // right, a blue fill from the front, a teal glow from the podium.
  scene.add(new THREE.HemisphereLight(0x8890c0, 0x0b0c18, 0.12));
  const key = new THREE.DirectionalLight(VIOLET, variant === "hero" ? 3.4 : 2.4);
  key.position.set(-2.5, 3.5, 2.5);
  const rim = new THREE.DirectionalLight(CYAN, 3.2);
  rim.position.set(2.8, 2.2, -2.6);
  const fill = new THREE.DirectionalLight(BLUE, variant === "hero" ? 0.9 : 0.45);
  fill.position.set(0.5, 1.2, 4);
  const under = new THREE.PointLight(new THREE.Color("#1fb6a6"), 1.6, 3.5, 2);
  under.position.set(0, 0.15, 0.4);
  scene.add(key, rim, fill, under);

  // ── The robot ──
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(options.modelUrl);
  const robot = gltf.scene;

  // Stand it on the floor at 2 units tall, centred.
  const box = new THREE.Box3().setFromObject(robot);
  const size = box.getSize(new THREE.Vector3());
  const scale = 2 / size.y;
  robot.scale.setScalar(scale);
  box.setFromObject(robot);
  const centre = box.getCenter(new THREE.Vector3());
  robot.position.x -= centre.x;
  robot.position.z -= centre.z;
  robot.position.y -= box.min.y;
  // Everything that moves sideways together when the stage leaves room for text on the left.
  const world = new THREE.Group();
  scene.add(world);
  const pivot = new THREE.Group();
  pivot.add(robot);
  world.add(pivot);

  let own: THREE.MeshStandardMaterial | undefined;
  robot.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!own && m?.normalMap) own = m;
  });
  const { material, uniforms } = brandMaterial(0, 2, own);
  robot.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = material;
      mesh.frustumCulled = false;
    }
  });

  // Bones by name: the model binds each armour piece to its own copy of a bone, so a turn of the
  // head is applied to every copy of it.
  const bones = new Map<string, THREE.Object3D[]>();
  robot.traverse((o) => {
    if (!o.name.startsWith("Character1_")) return;
    const name = o.name.replace(/^Character1_/, "").replace(/_\d+$/, "");
    bones.set(name, [...(bones.get(name) ?? []), o]);
  });
  const rest = new Map<THREE.Object3D, THREE.Euler>();
  for (const list of bones.values()) for (const b of list) rest.set(b, b.rotation.clone());
  const turn = (name: string, x: number, y: number, z = 0) => {
    for (const b of bones.get(name) ?? []) {
      const r = rest.get(b)!;
      b.rotation.set(r.x + x, r.y + y, r.z + z);
    }
  };

  // ── The podium: glowing rings and a disc of light ──
  const podium = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.05, 64),
    new THREE.MeshBasicMaterial({ map: glowTexture("rgba(97,137,232,0.55)", "rgba(97,137,232,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.002;
  const ring = (radius: number, width: number, color: THREE.Color, opacity: number) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + width, 128),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  const inner = ring(0.62, 0.012, CYAN, 0.85);
  const middle = ring(0.8, 0.006, VIOLET, 0.7);
  // The outer ring is dashed: forty arcs, turning slowly.
  const dashes = new THREE.Group();
  for (let i = 0; i < 40; i++) {
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.0, 6, 1, (i / 40) * Math.PI * 2, (Math.PI * 2) / 40 / 2),
      new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    arc.rotation.x = -Math.PI / 2;
    dashes.add(arc);
  }
  podium.add(disc, inner, middle, dashes);
  podium.position.y = 0.01;
  world.add(podium);

  // ── Motes of light rising around it ──
  const COUNT = variant === "hero" ? 140 : 90;
  const motes = new Float32Array(COUNT * 3);
  const speeds = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.5 + Math.random() * 1.3;
    motes.set([Math.cos(a) * r, Math.random() * 2.6, Math.sin(a) * r - 0.2], i * 3);
    speeds[i] = 0.04 + Math.random() * 0.12;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motes, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.035,
    map: glowTexture("rgba(160,200,255,1)", "rgba(160,200,255,0)"),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color("#9fb8ff"),
  });
  const points = new THREE.Points(moteGeo, moteMat);
  world.add(points);

  // ── The sign-in's close-up: a halo behind the head and a giant outlined KTG behind it all ──
  let wordmark: THREE.Mesh | null = null;
  const drops: THREE.Mesh[] = [];
  let halo: THREE.Sprite | null = null;
  if (cinematic) {
    halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture("rgba(122,92,240,0.75)", "rgba(61,193,234,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    );
    halo.scale.set(1.9, 1.9, 1);
    halo.position.set(0.05, 1.82, -0.55);
    world.add(halo);

    // The letters as a texture: drawn once the page's display face has loaded, stroked in KTG's
    // gradient and left hollow, like the outlined word of a poster.
    await document.fonts?.ready;
    const c = document.createElement("canvas");
    c.width = 2048;
    c.height = 760;
    const g = c.getContext("2d")!;
    g.font = '800 600px "Inter Tight Variable", "Inter Tight", "Inter Variable", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    const stroke = g.createLinearGradient(0, 0, 2048, 0);
    stroke.addColorStop(0, "#9045e4");
    stroke.addColorStop(0.5, "#6189e8");
    stroke.addColorStop(1, "#3dc1ea");
    g.lineWidth = 14;
    g.strokeStyle = stroke;
    g.strokeText("KTG", 1024, 400);
    const letters = new THREE.CanvasTexture(c);
    letters.colorSpace = THREE.SRGBColorSpace;
    letters.anisotropy = 4;
    wordmark = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, (3.6 * 760) / 2048),
      // Brighter than white (no tone mapping): the bloom lights the outline up.
      new THREE.MeshBasicMaterial({ map: letters, color: new THREE.Color(2.4, 2.4, 2.4), transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0.95 })
    );
    wordmark.position.set(-0.1, 1.72, -1.05);
    world.add(wordmark);

    // Drops of liquid glass floating around the robot: real transmission, so they bend the letters,
    // the halo and the armour behind them; a film of iridescence; a surface that ripples like a
    // liquid. They grow in with the entrance.
    for (const [x, y, z, r, phase] of [
      [-0.62, 1.32, 0.42, 0.15, 0],
      [0.66, 2.02, -0.18, 0.11, 1.7],
      [0.58, 1.06, 0.36, 0.085, 3.1],
    ] as const) {
      const uDrop = { value: 0 };
      const glass = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#ffffff"),
        metalness: 0,
        roughness: 0.04,
        transmission: 1,
        thickness: 0.55,
        ior: 1.45,
        iridescence: 0.7,
        iridescenceIOR: 1.3,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        attenuationColor: new THREE.Color("#b9a4ff"),
        attenuationDistance: 1.4,
        envMapIntensity: 1.3,
      });
      glass.onBeforeCompile = (shader) => {
        shader.uniforms.uDrop = uDrop;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", "#include <common>\nuniform float uDrop;")
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            float ripple = sin(position.x * 9.0 + uDrop * 1.3) * sin(position.y * 8.0 + uDrop * 1.1) * sin(position.z * 10.0 + uDrop * 0.9);
            transformed += normal * ripple * 0.012;`
          );
      };
      const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 12), glass);
      drop.position.set(x, y, z);
      drop.userData = { base: new THREE.Vector3(x, y, z), phase, uDrop };
      drops.push(drop);
      world.add(drop);
    }
    // A close-up has no room for the podium.
    podium.visible = false;
  }

  // Bloom for the sign-in: the rim, the rings and the print line glow for real.
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (cinematic) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.32, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  const draw = () => (composer ? composer.render() : renderer.render(scene, camera));

  // ── Framing ──
  // The sign-in looks at the head and shoulders; the home sees the whole robot on its podium.
  const target = variant === "hero" ? new THREE.Vector3(0, 1.5, 0) : new THREE.Vector3(0, 1.0, 0);
  /** Where the camera rests once framed; the entrance and the success push move around it. */
  const rest3 = new THREE.Vector3();
  const place = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Fit the bust (about 1.05 units) or the whole robot and its podium; more when the stage is narrow.
    const fitHeight = variant === "hero" ? 1.5 : 2.45;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    let distance = fitHeight / 2 / Math.tan(vfov / 2);
    if (camera.aspect < 0.7) distance *= 0.7 / camera.aspect;
    world.position.x = 0;
    // The close-up is seen a little from below; the home from a little above.
    rest3.set(0, target.y + (variant === "hero" ? -0.08 : 0.25), distance);
    camera.position.copy(rest3);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    composer?.setSize(w, h);
    bloom?.resolution.set(w / 2, h / 2);
  };
  place();

  // ── Motion ──
  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  let flash = 0;
  /** Seconds since the scene appeared (the entrance), and the reactions' own clocks. */
  let age = cinematic && !still ? 0 : 99;
  let alarm = 0;
  let surge = 0;
  const clock = new THREE.Clock();
  const ENTRANCE = 2.4;
  let born = performance.now();
  let raf = 0;
  let visible = true;

  const animate = (dt: number, t: number) => {
    // The eyes follow the pointer slowly, as someone glancing at you, not a turret.
    look.lerp(pointer, Math.min(1, dt * (follow ? 1.6 : 0)));
    pivot.position.y = Math.sin(t * 0.9) * 0.025;
    // The close-up stands three-quarters toward the form (on the left of the sign-in).
    pivot.rotation.y = (cinematic ? -0.42 : 0) + look.x * 0.05 + Math.sin(t * 0.25) * 0.03;
    // Only the neck turns (every copy of it): the armour hangs from copies of bones at different
    // depths, so turning a bone and its child as well would pull pieces apart.
    turn("Neck", -look.y * 0.05, look.x * 0.18);
    // Breathing: the chest rises a hair.
    pivot.scale.setScalar(1 + Math.sin(t * 1.3) * 0.004);
    dashes.rotation.z += dt * 0.12;
    middle.rotation.z -= dt * 0.05;
    flash = Math.max(0, flash - dt * 1.6);
    uniforms.uRim.value = 1.1 + flash * 1.8 + Math.sin(t * 2.0) * 0.08;

    if (cinematic) {
      // The entrance runs on the wall clock: a slow GPU drawing few frames still sees it in 2.4 s.
      age = still ? 99 : (performance.now() - born) / 1000;
      // The entrance: printed from the feet up while the camera glides in from afar and above.
      const print = easeOut(age / (ENTRANCE * 0.8));
      // Only the upper body is in frame: the print runs from the hips (0.5) over the helmet (2.15).
      uniforms.uReveal.value = age >= ENTRANCE ? 99 : 0.5 + print * 1.65;
      const glide = easeOut(age / ENTRANCE);
      // A refusal turns the light red and makes the robot shudder; a success surges and pushes in.
      alarm = Math.max(0, alarm - dt * 0.9);
      surge = Math.max(0, surge - dt * 0.6);
      uniforms.uTop.value.copy(VIOLET).lerp(CRIMSON, alarm);
      uniforms.uBottom.value.copy(CYAN).lerp(CRIMSON, alarm);
      pivot.position.x = alarm > 0.05 ? Math.sin(t * 60) * 0.025 * alarm : 0;
      uniforms.uRim.value += surge * 3;
      if (bloom) bloom.strength = 0.55 + flash * 0.4 + surge * 1.2;
      // The letters and the halo come up with the print, and breathe with the light.
      if (wordmark) (wordmark.material as THREE.MeshBasicMaterial).opacity = Math.min(0.95, glide * 1.1) * (0.85 + flash * 0.15 + surge * 0.3);
      if (halo) (halo.material as THREE.SpriteMaterial).opacity = glide * (0.42 + Math.sin(t * 1.4) * 0.06 + surge * 0.4);
      for (const d of drops) {
        const { base, phase, uDrop } = d.userData as { base: THREE.Vector3; phase: number; uDrop: { value: number } };
        uDrop.value = t + phase;
        d.position.set(base.x + Math.sin(t * 0.5 + phase) * 0.03, base.y + Math.sin(t * 0.8 + phase) * 0.05, base.z);
        d.rotation.set(t * 0.2 + phase, t * 0.3, 0);
        d.scale.setScalar(Math.max(0.001, easeOut((age - 0.9 - phase * 0.12) / 1.2)) * (1 + surge * 0.15));
      }
      // The camera glides in from further out and lower; the pointer moves it a little (parallax,
      // so the letters behind slide against the robot); a success pushes it in.
      camera.position.set(
        rest3.x + look.x * 0.22,
        rest3.y - (1 - glide) * 0.5 - look.y * 0.06,
        rest3.z * (1 + (1 - glide) * 1.1) - surge * 0.45
      );
      camera.lookAt(target.x, target.y - (1 - glide) * 0.15, target.z);
    }
    (inner.material as THREE.MeshBasicMaterial).opacity = 0.75 + flash * 0.25;
    const pos = moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < COUNT; i++) {
      let y = pos.getY(i) + speeds[i] * dt;
      if (y > 2.7) y = 0;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  };

  const frame = () => {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    animate(dt, clock.elapsedTime);
    draw();
    options.onFrame?.();
    raf = requestAnimationFrame(frame);
  };
  const drawOnce = () => {
    animate(0, 0);
    draw();
    options.onFrame?.();
  };

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && document.visibilityState === "visible";
    if (visible && !still && !raf) {
      clock.getDelta();
      raf = requestAnimationFrame(frame);
    }
  });
  io.observe(canvas);
  const onVisibility = () => {
    visible = document.visibilityState === "visible";
    if (visible && !still && !raf) {
      clock.getDelta();
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener("visibilitychange", onVisibility);

  if (still) drawOnce();
  else raf = requestAnimationFrame(frame);

  const v = new THREE.Vector3();
  return {
    setPointer(x, y) {
      pointer.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      if (still) drawOnce();
    },
    project(name) {
      const b = bones.get(name)?.[0];
      if (!b) return null;
      b.getWorldPosition(v);
      v.project(camera);
      return { x: ((v.x + 1) / 2) * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight };
    },
    pulse(strength = 1) {
      flash = Math.min(1, flash + strength);
      if (still) drawOnce();
    },
    react(kind) {
      if (kind === "type") flash = Math.min(1, flash + 0.22);
      else if (kind === "error") alarm = 1;
      else surge = 1;
      if (still) drawOnce();
    },
    resize() {
      place();
      if (still) drawOnce();
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mat of mats) {
          (mat as THREE.MeshBasicMaterial).map?.dispose();
          mat.dispose();
        }
      });
      composer?.dispose();
      (scene.background as THREE.Texture | null)?.dispose?.();
      scene.environment?.dispose();
      pmrem.dispose();
      room.dispose?.();
      renderer.dispose();
    },
  };
}
