// One spectator, sculpted. Jackets are quilted, sleeves gather at the elbow,
// and everyone is built wearing everything: which of the extras an individual
// shows (hood, scarf, pack, goggles, pom-pom, phone) is decided in the shader.

import * as THREE from "three/webgpu";
import { merge } from "./venue-build";

/** Joints of the right arm, hanging. The left mirrors it. */
export const SHOULDER = { x: 0.195, y: 1.4 } as const;
export const UPPER_ARM = 0.27;
/** From the elbow to the middle of the glove. */
export const FOREARM = 0.34;

export const CLOTH = { jacket: 0, trousers: 1, skin: 2, hat: 3, dark: 4, lens: 5 } as const;
/** `none` is always worn. */
export const KIT = { none: 0, hood: 1, scarf: 2, pack: 3, goggles: 4, pom: 5, phone: 6 } as const;
/** Cloth and kit share a channel: cloth + CLOTHS × kit. */
export const CLOTHS = 8;

/** Height, half-width, half-depth, and how far forward its centre sits. */
type Ring = readonly [y: number, x: number, z: number, forward?: number];

/** Skins a stack of rings into a closed, smooth-shaded form. */
function loft(rings: readonly Ring[], sides: number): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  rings.forEach(([y, x, z, forward = 0], r) => {
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      position.push(Math.sin(angle) * x, y, Math.cos(angle) * z + forward);
      if (!r) continue;
      const next = (i + 1) % sides;
      const [below, here] = [(r - 1) * sides, r * sides];
      index.push(below + i, below + next, here + i, here + i, below + next, here + next);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const JACKET: readonly Ring[] = [
  [0.75, 0.15, 0.12], [0.75, 0.2, 0.155], [0.79, 0.222, 0.178], [0.85, 0.205, 0.162], [0.92, 0.226, 0.182],
  [0.99, 0.206, 0.166], [1.06, 0.228, 0.18], [1.13, 0.21, 0.168], [1.2, 0.234, 0.18], [1.27, 0.22, 0.166],
  [1.34, 0.23, 0.162], [1.4, 0.218, 0.148], [1.445, 0.172, 0.13], [1.48, 0.112, 0.112], [1.5, 0.096, 0.1], [1.565, 0.102, 0.108], [1.56, 0.07, 0.07],
];
const SLEEVE: readonly Ring[] = [
  [-0.525, 0.03, 0.03], [-0.52, 0.056, 0.056], [-0.47, 0.072, 0.072], [-0.42, 0.062, 0.062], [-0.36, 0.076, 0.076],
  [-0.3, 0.064, 0.066], [-0.25, 0.078, 0.076], [-0.19, 0.068, 0.068], [-0.12, 0.082, 0.082], [-0.05, 0.076, 0.08],
  [0.0, 0.078, 0.082], [0.035, 0.058, 0.066], [0.052, 0.02, 0.02],
];
const TROUSER: readonly Ring[] = [
  [0.08, 0.075, 0.085, 0.01], [0.13, 0.1, 0.108, 0.01], [0.22, 0.086, 0.09], [0.38, 0.094, 0.096, 0.01], [0.48, 0.084, 0.092, 0.02],
  [0.62, 0.1, 0.104, 0.01], [0.8, 0.112, 0.13],
];
const BOOT: readonly Ring[] = [
  [0, 0.05, 0.12, 0.045], [0.012, 0.064, 0.15, 0.045], [0.06, 0.066, 0.148, 0.04], [0.1, 0.06, 0.1, 0.01], [0.17, 0.06, 0.07],
];
const GLOVE: readonly Ring[] = [
  [-0.7, 0.012, 0.01], [-0.69, 0.034, 0.024], [-0.64, 0.052, 0.036], [-0.58, 0.056, 0.042], [-0.53, 0.046, 0.044], [-0.5, 0.064, 0.062], [-0.47, 0.066, 0.064],
];
const HEAD: readonly Ring[] = [
  [1.5, 0.05, 0.055], [1.545, 0.062, 0.078, 0.012], [1.59, 0.082, 0.1, 0.008], [1.64, 0.09, 0.106], [1.7, 0.088, 0.1], [1.75, 0.05, 0.06],
];
const BEANIE: readonly Ring[] = [
  [1.672, 0.09, 0.1, -0.012], [1.666, 0.108, 0.12, -0.012], [1.69, 0.114, 0.126, -0.008], [1.715, 0.104, 0.115, -0.01],
  [1.76, 0.095, 0.103, -0.015], [1.8, 0.066, 0.07, -0.02], [1.822, 0.012, 0.012, -0.024],
];
const SCARF_END: readonly Ring[] = [[-0.27, 0.01, 0.006], [-0.265, 0.036, 0.012], [-0.16, 0.03, 0.018], [-0.06, 0.036, 0.022], [0.02, 0.02, 0.02]];
const PACK: readonly Ring[] = [
  [0.93, 0.08, 0.05, -0.2], [0.95, 0.135, 0.09, -0.21], [1.1, 0.15, 0.105, -0.225], [1.24, 0.142, 0.09, -0.22], [1.36, 0.115, 0.07, -0.2], [1.4, 0.04, 0.03, -0.19],
];

const EYES = 1.64;
/** Crowded bodies shade each other, so light runs out toward the snow. */
const shadeAt = (y: number) => 0.22 + 0.78 * THREE.MathUtils.smoothstep(y, 0.25, 1.35);

/**
 * `anatomy` is (side, forearm, cloth + kit, shade): side is ±1 on an arm and 0
 * elsewhere, forearm 0..1 across the elbow. Arms hang straight; poses bend them.
 */
export function personGeometry(detailed: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, cloth: number, { kit = 0, side = 0 } = {}) => {
    geometry.deleteAttribute("uv");
    const position = geometry.getAttribute("position");
    const anatomy = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      const forearm = side ? THREE.MathUtils.smoothstep(-y, UPPER_ARM - 0.06, UPPER_ARM + 0.06) : 0;
      anatomy.set([side, forearm, cloth + CLOTHS * kit, side ? 0.9 : cloth === CLOTH.skin ? 1 - 0.6 * THREE.MathUtils.smoothstep(y, 1.59, EYES) : shadeAt(y)], i * 4);
    }
    geometry.setAttribute("anatomy", new THREE.BufferAttribute(anatomy, 4));
    if (side) geometry.translate(side * SHOULDER.x, SHOULDER.y, 0);
    parts.push(geometry);
  };
  /** Every ring up close; every other one, and fewer sides, at a distance. */
  const form = (rings: readonly Ring[], sides: number) =>
    detailed ? loft(rings, sides) : loft(rings.filter((_, i) => i % 3 === 1 || i === rings.length - 1), Math.max(4, Math.round(sides * 0.5)));

  add(form(JACKET, 12), CLOTH.jacket);
  add(form(HEAD, 9), CLOTH.skin);
  add(form(BEANIE, 9), CLOTH.hat);
  for (const side of [-1, 1]) {
    add(form(TROUSER, 7).translate(side * 0.1, 0, 0), CLOTH.trousers);
    add(form(SLEEVE, 8), CLOTH.jacket, { side });
    add(form(GLOVE, 6), CLOTH.dark, { side });
  }
  add(form(PACK, 8), CLOTH.dark, { kit: KIT.pack });
  add(new THREE.BoxGeometry(0.078, 0.155, 0.014).translate(0, -0.7, 0.045), CLOTH.lens, { kit: KIT.phone, side: 1 });
  if (!detailed) return merge(parts);

  add(new THREE.SphereGeometry(0.018, 6, 4).scale(0.9, 1.5, 1.2).translate(0, 1.606, 0.112), CLOTH.skin);
  add(new THREE.BoxGeometry(0.013, 0.6, 0.03).translate(0, 1.1, 0.168), CLOTH.dark); // zip
  for (const side of [-1, 1]) {
    add(loft(BOOT, 8).translate(side * 0.105, 0, 0), CLOTH.dark);
    add(new THREE.SphereGeometry(0.02, 5, 4).scale(1, 2.1, 1).rotateZ(side * -0.5).translate(side * -0.055, -0.575, 0.012), CLOTH.dark, { side });
  }
  const wrap = (radius: number, thickness: number) => new THREE.TorusGeometry(radius, thickness, 6, 10).rotateX(Math.PI / 2);
  add(wrap(0.1, 0.05).scale(1.1, 1.15, 1.15).rotateX(0.35).translate(0, 1.5, -0.045), CLOTH.jacket, { kit: KIT.hood });
  add(wrap(0.09, 0.04).scale(1.1, 1.3, 1.1).translate(0, 1.52, 0.01), CLOTH.hat, { kit: KIT.scarf });
  add(loft(SCARF_END, 6).rotateZ(0.16).translate(0.045, 1.5, 0.178), CLOTH.hat, { kit: KIT.scarf });
  add(new THREE.SphereGeometry(0.108, 8, 3, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.38, Math.PI * 0.2).translate(0, 1.635, 0.006), CLOTH.lens, { kit: KIT.goggles });
  add(new THREE.IcosahedronGeometry(0.038, 1), CLOTH.hat, { kit: KIT.pom });
  const pom = parts.at(-1)!;
  pom.translate(0, 1.845, -0.024);
  pom.setIndex([...Array(pom.getAttribute("position").count).keys()]);
  return merge(parts);
}
