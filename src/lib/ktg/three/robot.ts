/**
 * The KTG robot on a podium of light, in three.js. Loaded on demand (the app's bundle never carries
 * three until a scene shows). Used by the sign-in screen and by the server's home as a live monitor.
 *
 * - The model is `static/models/ktg-robot.glb`, built by `scripts/model.mjs` from the owner's FBX:
 *   meshopt-compressed, no textures. It is painted here: dark chrome that reflects a soft room,
 *   with a rim of light in KTG's gradient (violet at the top, cyan at the feet) that grows with the
 *   viewing angle, like the brand's neon outlines.
 * - It breathes, floats a little, and glances toward the pointer: a small turn of the neck, the body
 *   barely, slowly. `pulse()` flashes the rim and sends a radar ping across the deck
 *   (the home calls it as the server's activity ticks: one ping per message, on average).
 * - `project(bone)` gives a bone's place on screen, for labels pinned to the body.
 * - It stops drawing when off screen or in a hidden tab, and draws one still frame with reduced
 *   motion. `dispose()` frees the GPU.
 * - The `hero` variant (the sign-in) fills the page: the robot from the hips up, three-quarters
 *   toward the form (on the right of a wide screen, above the form on a tall one), cut out of the
 *   dark by a cool key light and two rims, with ribbons of liquid chrome drifting behind it
 *   (ribbon.ts). Its entrance: the robot is printed as a hologram from the hips up while the camera
 *   glides in. It answers the form:
 *   `react("type")` on each key, `react("error")` (red, a shudder) and `react("success")` (a surge,
 *   the camera pushes in). The `monitor` variant (the server's home) shows the whole robot on its
 *   podium of light, with motes rising, on a deck of dots, a satellite riding a tilted orbit
 *   around its chest.
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { chromeStudio, createRibbon, type Ribbon } from "./ribbon.ts";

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
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  // Little ambient light: the night stays dark, and the coloured lights carve the armour.
  scene.environmentIntensity = variant === "hero" ? 0.32 : 0.4;

  const camera = new THREE.PerspectiveCamera(variant === "hero" ? 28 : 30, 1, 0.05, 100);

  // The monitor: light in the brand's colours (violet key from the upper left, cyan rim from behind
  // on the right, a blue fill, a teal glow from the podium). The portrait: a cool, low key light
  // and two strong rims from behind, cyan and violet, that cut the silhouette out of the dark.
  const hero = variant === "hero";
  scene.add(new THREE.HemisphereLight(0x8890c0, 0x0b0c18, hero ? 0.05 : 0.12));
  const key = new THREE.DirectionalLight(hero ? new THREE.Color("#cfd3f7") : VIOLET, hero ? 1.5 : 2.4);
  key.position.set(-2.5, 3.5, 2.5);
  const rim = new THREE.DirectionalLight(CYAN, hero ? 6 : 3.2);
  rim.position.set(2.8, 2.2, -2.6);
  const fill = new THREE.DirectionalLight(BLUE, hero ? 0.2 : 0.45);
  fill.position.set(0.5, 1.2, 4);
  scene.add(key, rim, fill);
  if (hero) {
    const rimLeft = new THREE.DirectionalLight(VIOLET, 1.4);
    rimLeft.position.set(-2.8, 1.8, -2.4);
    scene.add(rimLeft);
  } else {
    const under = new THREE.PointLight(new THREE.Color("#1fb6a6"), 1.6, 3.5, 2);
    under.position.set(0, 0.15, 0.4);
    scene.add(under);
  }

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

  // Bones by name: the model binds each armour piece to its own copy of a bone.
  const bones = new Map<string, THREE.Object3D[]>();
  robot.traverse((o) => {
    if (!o.name.startsWith("Character1_")) return;
    const name = o.name.replace(/^Character1_/, "").replace(/_\d+$/, "");
    bones.set(name, [...(bones.get(name) ?? []), o]);
  });
  // A glance is a turn around the world's vertical (yaw) and the robot's own sideways axis (pitch),
  // applied on top of the bone's rest pose in its parent's space. Adding angles to the bone's Euler
  // instead turned it around its own axes, which in this rig are tilted: the head rolled and twisted.
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  for (const list of bones.values()) for (const b of list) rest.set(b, b.quaternion.clone());
  const UP = new THREE.Vector3(0, 1, 0);
  const SIDE = new THREE.Vector3(1, 0, 0);
  const parentQ = new THREE.Quaternion();
  const bodyQ = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const yawQ = new THREE.Quaternion();
  const pitchQ = new THREE.Quaternion();
  // The copies of a bone can be chained (the model's 15 necks each hang from the one before): only
  // the top of a chain turns and the rest follow it. Turning every copy added the turn up to 15
  // times, at 15 pivots: the head spun around and the helmet came apart.
  const boneName = (o: THREE.Object3D) => o.name.replace(/^Character1_/, "").replace(/_\d+$/, "");
  const glance = (name: string, yaw: number, pitch: number) => {
    pivot.getWorldQuaternion(bodyQ);
    for (const b of bones.get(name) ?? []) {
      if (!b.parent || boneName(b.parent) === name) continue;
      b.parent.getWorldQuaternion(parentQ).invert();
      yawQ.setFromAxisAngle(axis.copy(UP).applyQuaternion(parentQ).normalize(), yaw);
      pitchQ.setFromAxisAngle(axis.copy(SIDE).applyQuaternion(bodyQ).applyQuaternion(parentQ).normalize(), pitch);
      b.quaternion.copy(yawQ).multiply(pitchQ).multiply(rest.get(b)!);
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

  // ── The deck: a floor of dots around the podium, fading out with distance (the panel's own dot
  // grid, in 3D), and the server's pulse as a radar ping running out across it ──
  const deckDots: number[] = [];
  const deckColors: number[] = [];
  const STEP = 0.16;
  for (let x = -2.6; x <= 2.6; x += STEP) {
    for (let z = -2.6; z <= 2.6; z += STEP) {
      const d = Math.hypot(x, z);
      if (d < 1.12 || d > 2.6) continue;
      deckDots.push(x, 0.004, z);
      // Additive light: a darker dot is a fainter one.
      const fade = Math.pow(1 - (d - 1.12) / 1.48, 1.6) * 0.75;
      deckColors.push(0.38 * fade, 0.62 * fade, 0.95 * fade);
    }
  }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute("position", new THREE.Float32BufferAttribute(deckDots, 3));
  deckGeo.setAttribute("color", new THREE.Float32BufferAttribute(deckColors, 3));
  const deck = new THREE.Points(
    deckGeo,
    new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  world.add(deck);
  const ping = ring(1.0, 0.018, CYAN, 0);
  ping.position.y = 0.012;
  world.add(ping);
  /** 0 → 1 while a ping runs out; above 1 at rest. */
  let pingAge = 9;

  // ── An orbit around the chest: a tilted ring of light and a small satellite riding it ──
  const orbit = new THREE.Group();
  const orbitLine = new THREE.Mesh(
    new THREE.RingGeometry(0.74, 0.745, 160),
    new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
  );
  orbitLine.rotation.x = -Math.PI / 2;
  const satellite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture("rgba(160,230,255,1)", "rgba(61,193,234,0)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  satellite.scale.setScalar(0.09);
  orbit.add(orbitLine, satellite);
  orbit.position.y = 1.15;
  orbit.rotation.set(0.32, 0, -0.18);
  world.add(orbit);
  let orbitAngle = 0.6;
  const placeSatellite = () => satellite.position.set(Math.cos(orbitAngle) * 0.7425, 0, Math.sin(orbitAngle) * 0.7425);
  placeSatellite();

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

  // The sign-in has no podium or motes: liquid chrome drifts behind the robot instead.
  const ribbons: Ribbon[] = [];
  let studio: THREE.Texture | null = null;
  if (cinematic) {
    podium.visible = false;
    points.visible = false;
    deck.visible = false;
    orbit.visible = false;
    ping.visible = false;
    studio = chromeStudio(renderer);
    ribbons.push(
      createRibbon({ envMap: studio, length: 26, width: 0.75, y: 1.05, z: -3, amplitude: 0.85, twist: 3.2, phase: 0, tilt: 0.16 }),
      createRibbon({ envMap: studio, length: 24, width: 0.32, y: 0.5, z: -1.6, amplitude: 0.55, twist: 4.2, phase: 2.1, tilt: -0.08 })
    );
    for (const r of ribbons) scene.add(r.mesh);
  }

  const draw = () => renderer.render(scene, camera);

  // ── Framing ──
  // The sign-in looks at the head and shoulders; the home sees the whole robot on its podium.
  const target = new THREE.Vector3(0, 1.0, 0);
  /** The sign-in on a wide screen: the robot stands right of centre, the form on the left. */
  let wide = true;
  /** Where the camera rests once framed; the entrance and the success push move around it. */
  const rest3 = new THREE.Vector3();
  const place = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The sign-in: the robot from the hips up, centred in the half the form leaves free on a wide
    // screen; on a tall one its head and shoulders in the band above the form (the form takes the
    // lower 60 %). The home: the whole robot and its podium.
    wide = camera.aspect >= 1.05;
    if (cinematic) target.set(0, wide ? 1.42 : 0.75, 0);
    const fitHeight = cinematic ? (wide ? 1.9 : 1.95) : 2.45;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    let distance = fitHeight / 2 / Math.tan(vfov / 2);
    if (camera.aspect < 0.7) distance *= 0.7 / camera.aspect;
    const halfWidth = Math.tan(vfov / 2) * distance * camera.aspect;
    world.position.x = cinematic && wide ? halfWidth * 0.5 : 0;
    // Seen a little from below on the sign-in; the home from a little above.
    rest3.set(0, target.y + (cinematic ? -0.05 : 0.25), distance);
    camera.position.copy(rest3);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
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
  // THREE.Clock is deprecated (r183): Timer reads the time once per frame, in update().
  const clock = new THREE.Timer();
  const ENTRANCE = 2.4;
  let born = performance.now();
  let raf = 0;
  let visible = true;

  const animate = (dt: number, t: number) => {
    // The eyes follow the pointer slowly, as someone glancing at you, not a turret.
    look.lerp(pointer, Math.min(1, dt * (follow ? 1.6 : 0)));
    pivot.position.y = Math.sin(t * 0.9) * 0.025;
    // The close-up stands three-quarters toward the form (on the left of the sign-in).
    pivot.rotation.y = (cinematic ? (wide ? -0.42 : -0.2) : 0) + look.x * 0.05 + Math.sin(t * 0.25) * 0.03;
    // Only the neck turns (the top of its chain): the head and the helmet's pieces follow it.
    glance("Neck", look.x * 0.22, look.y * 0.08);
    // Breathing: the chest rises a hair.
    pivot.scale.setScalar(1 + Math.sin(t * 1.3) * 0.004);
    dashes.rotation.z += dt * 0.12;
    middle.rotation.z -= dt * 0.05;
    flash = Math.max(0, flash - dt * 1.6);
    // The portrait keeps the brand's glow to a thin edge: graphite armour, one accent.
    uniforms.uRim.value = (cinematic ? 0.55 : 1.1) + flash * 1.8 + Math.sin(t * 2.0) * 0.08;
    for (const r of ribbons) r.update(t + (still ? 6 : 0));

    if (cinematic) {
      // The entrance runs on the wall clock: a slow GPU drawing few frames still sees it in 2.4 s.
      age = still ? 99 : (performance.now() - born) / 1000;
      // The entrance: printed from the feet up while the camera glides in from afar and above.
      const print = easeOut(age / (ENTRANCE * 0.8));
      // The robot is in frame from the hips: the print runs from there (0.6) over the helmet (2.25).
      uniforms.uReveal.value = age >= ENTRANCE ? 99 : 0.6 + print * 1.65;
      const glide = easeOut(age / ENTRANCE);
      // A refusal turns the light red and makes the robot shudder; a success surges and pushes in.
      alarm = Math.max(0, alarm - dt * 0.9);
      surge = Math.max(0, surge - dt * 0.6);
      uniforms.uTop.value.copy(VIOLET).lerp(CRIMSON, alarm);
      uniforms.uBottom.value.copy(CYAN).lerp(CRIMSON, alarm);
      pivot.position.x = alarm > 0.05 ? Math.sin(t * 60) * 0.025 * alarm : 0;
      uniforms.uRim.value += surge * 3;
      // The camera glides in from further out and lower; the pointer moves it a little (parallax
      // against the page's type); a success pushes it in.
      camera.position.set(
        rest3.x + look.x * 0.22,
        rest3.y - (1 - glide) * 0.5 - look.y * 0.06,
        rest3.z * (1 + (1 - glide) * 1.1) - surge * 0.45
      );
      camera.lookAt(target.x, target.y - (1 - glide) * 0.15, target.z);
    }
    (inner.material as THREE.MeshBasicMaterial).opacity = 0.75 + flash * 0.25;
    // The satellite rides its orbit (a lap in about 40 s); the ping runs out in 1.6 s.
    orbitAngle += dt * 0.16;
    placeSatellite();
    pingAge += dt / 1.6;
    const run = Math.min(pingAge, 1);
    ping.scale.setScalar(0.65 + run * 1.95);
    (ping.material as THREE.MeshBasicMaterial).opacity = pingAge < 1 ? 0.55 * (1 - run) * (1 - run) : 0;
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
    clock.update();
    const dt = Math.min(clock.getDelta(), 0.05);
    animate(dt, clock.getElapsed());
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
      clock.update();
      raf = requestAnimationFrame(frame);
    }
  });
  io.observe(canvas);
  const onVisibility = () => {
    visible = document.visibilityState === "visible";
    if (visible && !still && !raf) {
      clock.update();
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
      // A ping only where things may move: a still scene keeps the flash alone.
      if (!still) pingAge = 0;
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
      scene.environment?.dispose();
      studio?.dispose();
      pmrem.dispose();
      room.dispose?.();
      renderer.dispose();
    },
  };
}
