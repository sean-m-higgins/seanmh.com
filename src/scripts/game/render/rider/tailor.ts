// Meshes the wardrobe and skins it to the rig. Half a second of arithmetic, so
// it runs in a worker (tailor.worker.ts) and hands back plain arrays. Imports
// "three" and not "three/webgpu" to keep the renderer out of the worker.

import { Color, Vector3 } from "three";
import { BIND, BODY, BONES, type BoneName } from "./rig";
import { sculpt } from "./sculpt";
import { WARDROBE, type Paint } from "./wardrobe";

/** A stretch of bone that holds on to nearby cloth. */
interface Grasp {
  bone: BoneName;
  a: Vector3;
  b: Vector3;
  radius: number;
  next: readonly BoneName[];
}

const along = (from: BoneName, y0: number, y1: number): [Vector3, Vector3] => [
  new Vector3(0, y0, 0).applyQuaternion(BIND[from].quat).add(BIND[from].pos),
  new Vector3(0, y1, 0).applyQuaternion(BIND[from].quat).add(BIND[from].pos),
];

function grasp(bone: BoneName, y0: number, y1: number, radius: number, next: readonly BoneName[]): Grasp {
  const [a, b] = along(bone, y0, y1);
  return { bone, a, b, radius, next };
}

const limbs = (s: "L" | "R"): Grasp[] => [
  grasp(`shoulder${s}`, 0, 0, 0.075, ["chest", `upperArm${s}`]),
  grasp(`upperArm${s}`, -0.2, -0.07, 0.07, [`shoulder${s}`, `elbow${s}`, "chest"]),
  grasp(`elbow${s}`, 0, 0, 0.065, [`upperArm${s}`, `foreArm${s}`]),
  grasp(`foreArm${s}`, -BODY.foreArm, -0.07, 0.06, [`elbow${s}`]),
  grasp(`hip${s}`, 0, 0, 0.115, ["pelvis", "spine", `thigh${s}`]),
  grasp(`thigh${s}`, -BODY.thigh + 0.1, -0.1, 0.105, [`hip${s}`, `knee${s}`]),
  grasp(`knee${s}`, 0, 0, 0.09, [`thigh${s}`, `shin${s}`]),
  grasp(`shin${s}`, -BODY.shin, -0.09, 0.09, [`knee${s}`]),
];

const GRASPS: readonly Grasp[] = [
  grasp("pelvis", -0.04, 0.05, 0.13, ["spine", "hipL", "hipR"]),
  grasp("spine", 0.01, 0.1, 0.13, ["pelvis", "chest", "hipL", "hipR"]),
  grasp("chest", 0.04, 0.25, 0.13, ["spine", "shoulderL", "upperArmL", "shoulderR", "upperArmR"]),
  ...limbs("L"),
  ...limbs("R"),
];

/** How far, in metres, neighbouring bones share cloth. */
const SOFTNESS = 0.028;
/** And how much further around the shoulder, which swings widest and would fold through itself. */
const SHOULDER_SOFTNESS = 0.03;
const SHOULDER_REACH = 0.22;
const SHOULDERS = [BIND.shoulderL.pos, BIND.shoulderR.pos] as const;
const NEXT = GRASPS.map((g) => GRASPS.map((other) => g === other || g.next.includes(other.bone)));
const BONE_INDEX = GRASPS.map((g) => BONES.indexOf(g.bone));
const gap = new Float64Array(GRASPS.length);
/** A hold weaker than this is dropped. */
const FAINT = 0.02;
const v = new Vector3();
const ab = new Vector3();

/** Distance from `v` to the skin of a grasp's capsule. */
function gapTo({ a, b, radius }: Grasp): number {
  ab.subVectors(b, a);
  const t = ab.lengthSq() && Math.min(Math.max((v.dot(ab) - a.dot(ab)) / ab.lengthSq(), 0), 1);
  return ab.multiplyScalar(t).add(a).distanceTo(v) - radius;
}

/** Nearest bone plus its neighbours, so a sleeve never sticks to the ribs it hangs beside. */
function weigh(x: number, y: number, z: number, index: number[], weight: number[]): void {
  v.set(x, y, z);
  let first = 0;
  for (let i = 0; i < GRASPS.length; i++) {
    gap[i] = gapTo(GRASPS[i]!);
    if (gap[i]! < gap[first]!) first = i;
  }
  const near = Math.min(v.distanceTo(SHOULDERS[0]), v.distanceTo(SHOULDERS[1])) / SHOULDER_REACH;
  const softness = SOFTNESS + SHOULDER_SOFTNESS * Math.exp(-near * near);
  let slots = 0;
  let total = 0;
  for (let i = 0; i < GRASPS.length; i++) {
    const w = NEXT[first]![i] ? Math.exp((gap[first]! - gap[i]!) / softness) : 0;
    // The GPU takes four bones a vertex; a chest never feels both arms at once
    if (w < FAINT || slots === 4) continue;
    index.push(BONE_INDEX[i]!);
    weight.push(w);
    total += w;
    slots++;
  }
  for (let i = weight.length - slots; i < weight.length; i++) weight[i]! /= total;
  for (; slots < 4; slots++) {
    index.push(0);
    weight.push(0);
  }
}

/** Light reaching a point past every other garment: tight folds and undersides go dark. */
function exposure(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
  let dark = 0;
  for (const [reach, share] of [[0.025, 0.4], [0.08, 0.5]] as const) {
    let d = Infinity;
    for (const g of WARDROBE) {
      const { min, max } = g.box;
      const [px, py, pz] = [x + nx * reach, y + ny * reach, z + nz * reach];
      if (px < min[0] || py < min[1] || pz < min[2] || px > max[0] || py > max[1] || pz > max[2]) continue;
      d = Math.min(d, g.field(px, py, pz));
    }
    dark += share * Math.min(Math.max((reach - d) / reach, 0), 1.2);
  }
  return Math.max(1 - dark, 0.3);
}

type Packed = { array: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>; size: number };
export interface TailoredBody {
  attributes: Record<string, Packed>;
  index: Uint32Array<ArrayBuffer>;
}

/**
 * `dye` and `trim` are the two colours a panel can be, `drape` riding along as
 * the dye's fourth number since WebGPU allows only eight attributes. `cloth`
 * packs the signed distance to the seam between them, light exposure,
 * looseness, and roughness; `sewn` packs the crease pattern and the distances to plain seams.
 */
export function tailorBody(coarse: boolean): TailoredBody {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const dye: number[] = [];
  const trim: number[] = [];
  const cloth: number[] = [];
  const sewn: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const paint: Paint = { a: 0, b: 0, edge: 0, roughness: 0, loose: 0, fold: 0, crease: 0, stitch: 1, armhole: 1, drape: 0 };
  const color = new Color();

  for (const garment of WARDROBE) {
    const base = position.length / 3;
    const mesh = sculpt(garment.field, garment.box, garment.cell * (coarse ? 1.6 : 1));
    for (const i of mesh.index) index.push(base + i);
    for (let i = 0; i < mesh.position.length; i += 3) {
      const [x, y, z] = [mesh.position[i]!, mesh.position[i + 1]!, mesh.position[i + 2]!];
      const [nx, ny, nz] = [mesh.normal[i]!, mesh.normal[i + 1]!, mesh.normal[i + 2]!];
      position.push(x, y, z);
      normal.push(nx, ny, nz);
      garment.paint(x, y, z, paint);
      dye.push(...color.set(paint.a).toArray(), paint.drape);
      color.set(paint.b).toArray(trim, trim.length);
      cloth.push(paint.edge, exposure(x, y, z, nx, ny, nz), paint.loose, paint.roughness);
      sewn.push(paint.fold, paint.crease, paint.stitch, paint.armhole);
      if (garment.bone) {
        skinIndex.push(BONES.indexOf(garment.bone), 0, 0, 0);
        skinWeight.push(1, 0, 0, 0);
      } else {
        weigh(x, y, z, skinIndex, skinWeight);
      }
    }
  }

  const floats = (values: number[], size: number): Packed => ({ array: new Float32Array(values), size });
  return {
    attributes: {
      position: floats(position, 3), normal: floats(normal, 3), dye: floats(dye, 4), trim: floats(trim, 3),
      cloth: floats(cloth, 4), sewn: floats(sewn, 4), skinWeight: floats(skinWeight, 4),
      skinIndex: { array: new Uint16Array(skinIndex), size: 4 },
    },
    index: new Uint32Array(index),
  };
}
