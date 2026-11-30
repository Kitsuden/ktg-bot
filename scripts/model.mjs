/**
 * The 3D robot for the login and the dashboards: an FBX in, a small GLB out.
 *
 *   node scripts/model.mjs inspect <file.fbx>
 *   node scripts/model.mjs build <file.fbx> static/models/ktg-robot.glb [--ratio 0.5] [--textures <dir>] [--size 2048]
 *
 * `build` reads the FBX with three.js, drops its materials (the app paints the robot in KTG's
 * colours), keeps the skeleton and animations, writes a GLB, then welds, simplifies to `--ratio` of
 * the triangles, quantizes and compresses it with meshopt (three's GLTFLoader reads it with the
 * MeshoptDecoder). Runs offline; nothing is downloaded.
 *
 * `--textures <dir>` adds the armour's surface detail, never its paint: the normal map (panel
 * lines), ambient occlusion, roughness, metalness and the glow of the lights. The model's textures
 * are UDIM tiles (1001, 1002 along U; 1011, 1012 above), which glTF does not have: each channel's
 * four tiles are stitched into one atlas of `--size` px and the UVs are moved into it. The folder
 * needs, for each tile <t>, files ending in Normal.<t>.png, Roughness.<t>.png, Metalness.<t>.png,
 * Emissive.<t>.png and AO.<t>.png. (The ScifiArmor model's AO.rar has them as Grayscale,
 * Grayscale_3, Grayscale_1 and Grayscale_5 for 1001, 1002, 1011, 1012: matched by correlation
 * with each tile's base colour.) Its base colour is left out on purpose: red paint, and a "UNSC"
 * stencil and an emblem that are another franchise's insignia.
 */
import { readFile, writeFile } from "node:fs/promises";

// ── The few browser globals three's FBXLoader and GLTFExporter touch ──
const fakeElement = () => ({ style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null });
globalThis.self ??= globalThis;
globalThis.window ??= globalThis;
globalThis.document ??= { createElementNS: fakeElement, createElement: fakeElement };
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b;
      this.onloadend?.();
      this.onload?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = `data:${blob.type || "application/octet-stream"};base64,${Buffer.from(b).toString("base64")}`;
      this.onloadend?.();
      this.onload?.();
    });
  }
};

const THREE = await import("three");
const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");

const [cmd, input, output] = process.argv.slice(2);
const ratioArg = process.argv.indexOf("--ratio");
const ratio = ratioArg > 0 ? Number(process.argv[ratioArg + 1]) : 0.5;
const texArg = process.argv.indexOf("--textures");
const texDir = texArg > 0 ? process.argv[texArg + 1] : null;
const sizeArg = process.argv.indexOf("--size");
const atlasSize = sizeArg > 0 ? Number(process.argv[sizeArg + 1]) : 2048;
if (!cmd || !input) {
  console.error("node scripts/model.mjs inspect|build <file.fbx> [out.glb] [--ratio 0.5] [--textures <dir>] [--size 2048]");
  process.exit(2);
}

const file = await readFile(input);
const scene = new FBXLoader().parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), "");

let meshes = 0;
let triangles = 0;
let skinned = 0;
const bones = [];
scene.traverse((o) => {
  if (o.isMesh) {
    meshes++;
    if (o.isSkinnedMesh) skinned++;
    const g = o.geometry;
    triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
  }
  if (o.isBone) bones.push(o.name);
});
const box = new THREE.Box3().setFromObject(scene);
const size = box.getSize(new THREE.Vector3());
console.log(
  JSON.stringify(
    {
      meshes,
      skinned,
      triangles: Math.round(triangles),
      bones: bones.length,
      someBones: bones.slice(0, 40),
      animations: scene.animations.map((a) => ({ name: a.name, seconds: Number(a.duration.toFixed(2)), tracks: a.tracks.length })),
      size: [size.x, size.y, size.z].map((n) => Number(n.toFixed(2))),
    },
    null,
    2
  )
);

if (cmd !== "build") process.exit(0);
if (!output) {
  console.error("build needs an output path");
  process.exit(2);
}

// One plain material per mesh: the app replaces it with KTG's own.
scene.traverse((o) => {
  if (o.isMesh) {
    const list = Array.isArray(o.material) ? o.material : [o.material];
    const named = list.map((m) => new THREE.MeshStandardMaterial({ name: m?.name || "body", color: 0x888888, metalness: 1, roughness: 0.35 }));
    o.material = Array.isArray(o.material) ? named : named[0];
  }
});

const { GLTFExporter } = await import("three/examples/jsm/exporters/GLTFExporter.js");
const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: scene.animations, onlyVisible: true });

const { NodeIO } = await import("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } = await import("@gltf-transform/extensions");
const { dedup, prune, weld, simplify, quantize, meshopt, resample } = await import("@gltf-transform/functions");
const { MeshoptEncoder, MeshoptSimplifier } = await import("meshoptimizer");
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const doc = await io.readBinary(new Uint8Array(glb));
if (texDir) await addSurfaceDetail(doc, texDir, atlasSize);
await doc.transform(
  dedup(),
  prune(),
  resample(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }),
  quantize({ quantizeTexcoord: 14 }),
  meshopt({ encoder: MeshoptEncoder, level: "medium" })
);
doc.createExtension(EXTMeshoptCompression).setRequired(true);
const bytes = await io.writeBinary(doc);
await writeFile(output, bytes);
console.log(`wrote ${output}: ${(bytes.byteLength / 1024).toFixed(0)} KB`);

/**
 * Stitches the UDIM tiles of each channel into one atlas and points the material at them; moves
 * every UV from tile space (u, v in 0..2, v up) into the atlas (0..1, v down as glTF reads it).
 */
async function addSurfaceDetail(doc, dir, size) {
  const { readdir } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const sharp = (await import("sharp")).default;
  const files = await readdir(dir);
  const TILES = { 1011: [0, 0], 1012: [1, 0], 1001: [0, 1], 1002: [1, 1] }; // [column, row] from the top left
  const half = size / 2;
  const tile = (channel, t) => {
    const name = files.find((f) => f.endsWith(`${channel}.${t}.png`));
    if (!name) throw new Error(`no ${channel}.${t}.png in ${dir}`);
    return join(dir, name);
  };
  /** One channel's atlas as raw 8-bit pixels: 3 per pixel, or 1 for a grey map. */
  const atlas = async (channel, grey) => {
    const parts = await Promise.all(
      Object.entries(TILES).map(async ([t, [c, r]]) => {
        let img = sharp(tile(channel, t)).removeAlpha().resize(half, half, { kernel: "lanczos3" });
        if (grey) img = img.greyscale();
        return { input: await img.toColourspace("srgb").png().toBuffer(), left: c * half, top: r * half };
      })
    );
    const full = await sharp({ create: { width: size, height: size, channels: 3, background: "#000" } })
      .composite(parts)
      .removeAlpha()
      .raw()
      .toBuffer();
    if (!grey) return full;
    const one = Buffer.alloc(size * size);
    for (let i = 0; i < one.length; i++) one[i] = full[i * 3];
    return one;
  };
  const webp = (raw, channels, quality, px = size) =>
    sharp(raw, { raw: { width: size, height: size, channels } }).resize(px, px).webp({ quality, effort: 6 }).toBuffer();

  const normal = await webp(await atlas("Normal", false), 3, 86);
  // Occlusion in red, roughness in green, metalness in blue: one image for glTF's two slots.
  const [ao, rough, metal] = await Promise.all([atlas("AO", true), atlas("Roughness", true), atlas("Metalness", true)]);
  const orm = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    orm[i * 3] = ao[i];
    orm[i * 3 + 1] = rough[i];
    orm[i * 3 + 2] = metal[i];
  }
  // The lights as brightness only, at half size: the app tints them in KTG's colours.
  const glow = await atlas("Emissive", true);
  const glowRgb = Buffer.alloc(size * size * 3);
  for (let i = 0; i < glow.length; i++) glowRgb[i * 3] = glowRgb[i * 3 + 1] = glowRgb[i * 3 + 2] = glow[i];

  const texture = (name, bytes) => doc.createTexture(name).setMimeType("image/webp").setImage(new Uint8Array(bytes));
  const tNormal = texture("normal", normal);
  const tOrm = texture("orm", await webp(orm, 3, 70));
  const tGlow = texture("glow", await webp(glowRgb, 3, 85, half));
  doc.createExtension(EXTTextureWebP).setRequired(true);

  for (const material of doc.getRoot().listMaterials()) {
    material
      .setBaseColorFactor([0.1, 0.105, 0.17, 1])
      .setMetallicFactor(1)
      .setRoughnessFactor(1)
      .setNormalTexture(tNormal)
      .setOcclusionTexture(tOrm)
      .setMetallicRoughnessTexture(tOrm)
      .setEmissiveTexture(tGlow)
      .setEmissiveFactor([1, 1, 1]);
  }

  const done = new Set();
  let outside = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute("TEXCOORD_0");
      if (!uv || done.has(uv)) continue;
      done.add(uv);
      const el = [0, 0];
      for (let i = 0; i < uv.getCount(); i++) {
        uv.getElement(i, el);
        if (el[0] < -0.001 || el[0] > 2.001 || el[1] < -0.001 || el[1] > 2.001) outside++;
        uv.setElement(i, [el[0] / 2, 1 - el[1] / 2]);
      }
    }
  }
  const kb = (t) => `${t.getName()} ${(t.getImage().byteLength / 1024).toFixed(0)} KB`;
  console.log(`textures: ${[tNormal, tOrm, tGlow].map(kb).join(", ")}; ${done.size} UV sets moved${outside ? `, ${outside} UVs outside the four tiles` : ""}`);
}
