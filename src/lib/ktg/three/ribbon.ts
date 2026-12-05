/**
 * Liquid chrome for the sign-in: long ribbons of iridescent metal that drift and twist behind the
 * robot, lit by a "studio" of light strips in KTG's colours (the ribbons are dark where they face
 * the black room and flare cyan, violet, white and a little gold where they catch a strip).
 *
 * - `chromeStudio(renderer)` builds that studio once as an environment map.
 * - `createRibbon(options)` is one ribbon: a strip along a slow wave, twisted along its length and
 *   curled across its width. `update(t)` moves it (positions on the CPU, about 10 k vertices, then
 *   normals); nothing else runs per frame.
 */

import * as THREE from "three";

/** The light strips the chrome reflects, as a prefiltered environment map. */
export function chromeStudio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x000000);
  const strip = (color: string, intensity: number, width: number, height: number, at: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide })
    );
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    studio.add(mesh);
  };
  // A long white bar above (the bright crests), cyan on the left, violet on the right, a soft blue
  // floor, warm gold lines behind and a magenta one in front, as in a car studio.
  strip("#ffffff", 3.6, 16, 0.3, [0, 5, 1.5]);
  strip("#3dc1ea", 4.5, 0.8, 9, [-6, 0.5, 1.5]);
  strip("#9045e4", 5, 1.0, 9, [6, 0, -1]);
  strip("#6189e8", 1.2, 12, 1.5, [0, -4.5, 3]);
  strip("#ffd2a1", 4, 6, 0.5, [2.5, 1.8, -6]);
  strip("#ffb978", 3, 0.6, 6, [-3, 2.5, -5]);
  strip("#e05fd0", 2.4, 0.8, 7, [4, -1.5, 4]);
  const texture = pmrem.fromScene(studio, 0).texture;
  studio.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE.Material | undefined)?.dispose();
  });
  pmrem.dispose();
  return texture;
}

export interface RibbonOptions {
  envMap: THREE.Texture;
  /** World length along x. */
  length?: number;
  /** Half the width at its widest. */
  width?: number;
  /** The wave's centre line. */
  y?: number;
  z?: number;
  /** How high the wave rises and falls. */
  amplitude?: number;
  /** Half-turns of twist along the length. */
  twist?: number;
  /** Offsets this ribbon's motion from the others'. */
  phase?: number;
  /** A tilt of the whole ribbon (radians around z): it crosses the frame on a diagonal. */
  tilt?: number;
}

export interface Ribbon {
  mesh: THREE.Mesh;
  update(t: number): void;
}

const SEGMENTS = 320;
const ACROSS = 26;

export function createRibbon(options: RibbonOptions): Ribbon {
  const { envMap, length = 16, width = 1.1, y = 0.9, z = -1.6, amplitude = 0.8, twist = 2.4, phase = 0, tilt = 0 } = options;

  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array((SEGMENTS + 1) * (ACROSS + 1) * 3);
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const index: number[] = [];
  for (let i = 0; i < SEGMENTS; i++) {
    for (let j = 0; j < ACROSS; j++) {
      const a = i * (ACROSS + 1) + j;
      const b = a + ACROSS + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  geometry.setIndex(index);

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#d9ddff"),
    metalness: 1,
    roughness: 0.2,
    iridescence: 1,
    iridescenceIOR: 1.75,
    iridescenceThicknessMinimum: 120,
    iridescenceThicknessMaximum: 1200,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMap,
    envMapIntensity: 1.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.z = tilt;
  mesh.frustumCulled = false;

  const Z = new THREE.Vector3(0, 0, 1);
  const c = new THREE.Vector3();
  const next = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side1 = new THREE.Vector3();
  const side2 = new THREE.Vector3();
  const across = new THREE.Vector3();
  const bulge = new THREE.Vector3();

  const centre = (u: number, t: number, out: THREE.Vector3) => {
    const s = u * Math.PI * 2;
    out.set(
      (u - 0.5) * length,
      y + amplitude * Math.sin(s * 0.9 + t * 0.32 + phase) * (0.7 + 0.3 * Math.sin(t * 0.17 + phase)),
      z + 0.8 * Math.cos(s * 0.7 + t * 0.26 + phase)
    );
    return out;
  };

  const update = (t: number) => {
    let k = 0;
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS;
      const s = u * Math.PI * 2;
      centre(u, t, c);
      centre(u + 0.002, t, next);
      tangent.subVectors(next, c).normalize();
      side1.crossVectors(Z, tangent).normalize();
      side2.crossVectors(tangent, side1);
      // The twist along the length, breathing a little over time.
      const angle = twist * s * 0.5 + Math.sin(t * 0.28 + s * 0.8 + phase) * 0.8;
      across.copy(side1).multiplyScalar(Math.cos(angle)).addScaledVector(side2, Math.sin(angle));
      bulge.crossVectors(tangent, across);
      // Wide in places, a thin twisted neck in others.
      const half = width * (0.35 + 0.65 * Math.pow(Math.sin(s * 0.55 + phase + t * 0.12), 2));
      for (let j = 0; j <= ACROSS; j++) {
        const v = (j / ACROSS) * 2 - 1;
        // Curled across its width, like a sheet of liquid metal.
        const curl = (v * v - 0.5) * half * 1.1;
        positions[k++] = c.x + across.x * half * v + bulge.x * curl;
        positions[k++] = c.y + across.y * half * v + bulge.y * curl;
        positions[k++] = c.z + across.z * half * v + bulge.z * curl;
      }
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
  };
  update(0);

  return { mesh, update };
}
