// Snow-laden conifers up the banks. Close to the camera a bough is a rounded,
// drooping spray of needles cut out by a texture. Further off it is a single
// blade with snow on its back, and the forest behind is the same tree with
// fewer, broader blades.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, faceDirection, float, mix, mx_noise_float, positionGeometry, sin, smoothstep, step, texture, uv, varying, vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext, QualityTier } from "../part";
import { branchTexture } from "./venue-branch";
import { HILL_SPAN, addPlaced, hillZ, instancedFrom, placeAttribute, standOnHill, type Spot } from "./venue-hill";
import { HillWindow, inDetail } from "./venue-window";

interface Kind {
  whorls: number;
  branches: number;
  /** Bough width relative to its length. */
  breadth: number;
}
const DETAILED_TREE: Kind = { whorls: 19, branches: 9, breadth: 0.52 };
const NEAR_TREE: Kind = { whorls: 21, branches: 11, breadth: 0.27 };
const FAR_TREE: Kind = { whorls: 11, branches: 7, breadth: 0.5 };

/** Distance from the pipe's centre line. The deck stays clear for the crowd. */
const FIRST_ROW = 23;
/** World z beyond which blades will do. */
const DETAIL_Z = -62;
const FOREST_EDGE = 46;
const FOREST_DEPTH = 88;
const NEAR_COUNT: Record<QualityTier, number> = { low: 80, medium: 200, high: 290 };
const FAR_COUNT: Record<QualityTier, number> = { low: 230, medium: 540, high: 800 };

/** Vertices of a tree of unit height. `paint` is (snow, openness): 0 is bare needles, 0 is deep inside. */
class TreeBuilder {
  private readonly position: number[] = [];
  private readonly paint: number[] = [];
  private readonly coords: number[] = [];
  private readonly index: number[] = [];

  corner(x: number, y: number, z: number, snow: number, open: number, u = 0, v = 0): number {
    this.paint.push(snow, open);
    this.coords.push(u, v);
    return this.position.push(x, y, z) / 3 - 1;
  }

  faces(...corners: number[]): void {
    this.index.push(...corners);
  }

  trunk(): void {
    const SIDES = 5;
    const crown = this.corner(0, 0.97, 0, 0, 0.3);
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      const foot = this.corner(Math.cos(a) * 0.017, 0, Math.sin(a) * 0.017, 0, 0.3);
      this.faces(foot, crown, i + 1 < SIDES ? foot + 1 : crown + 1);
    }
  }

  finish(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("paint", new THREE.Float32BufferAttribute(this.paint, 2));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.coords, 2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    return geometry;
  }
}

interface Bough {
  angle: number;
  length: number;
  y: number;
  /** How far the tip hangs below the root. */
  droop: number;
  /** Half the width. */
  half: number;
  /** How much snow it carries, 0..1. */
  load: number;
}

/** Whorls close up toward the top as the boughs shorten, so the crown stays full to the tip. */
function boughs({ whorls, branches, breadth }: Kind, rand: () => number): Bough[] {
  const all: Bough[] = [];
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1);
    const rise = 1 - (1 - t) ** 1.45;
    const reach = 0.205 * (1 - rise) ** 0.85 + 0.02;
    const count = Math.max(4, Math.round(branches * (1 - t * 0.45)));
    const turn = rand() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const length = reach * (0.72 + rand() * 0.46);
      all.push({
        angle: turn + ((i + (rand() - 0.5) * 0.7) / count) * Math.PI * 2,
        length,
        y: 0.12 + 0.83 * rise + (rand() - 0.5) * 0.02,
        droop: length * (0.5 - t * 0.45 + rand() * 0.22),
        half: (length * breadth * (0.8 + rand() * 0.4)) / (1 + t * 0.4),
        load: 0.55 + rand() * 0.45,
      });
    }
  }
  return all;
}

/** Each bough a single folded blade. */
function bladeTree(kind: Kind, rand: () => number): THREE.BufferGeometry {
  const tree = new TreeBuilder();
  tree.trunk();
  for (const { angle, length, y, droop, half, load } of boughs(kind, rand)) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const at = (out: number, side: number, lift: number, snow: number, open: number) =>
      tree.corner(c * out * length - s * side * half, y + lift, s * out * length + c * side * half, snow * load, open);
    const ridge = length * 0.1;
    const rootL = at(0.04, -0.3, -ridge * 0.4, 0.1, 0.15);
    const rootR = at(0.04, 0.3, -ridge * 0.4, 0.1, 0.15);
    const root = at(0.02, 0, ridge * 0.6, 0.5, 0.25);
    const midL = at(0.58, -1, -droop * 0.62, 0.35, 0.75);
    const midR = at(0.58, 1, -droop * 0.62, 0.35, 0.75);
    const mid = at(0.52, 0, -droop * 0.34 + ridge, 1, 0.8);
    const tip = at(1, 0, -droop, 0.8, 1);
    tree.faces(root, midL, rootL, root, mid, midL, root, midR, mid, root, rootR, midR, mid, tip, midL, mid, midR, tip);
  }
  return tree.finish();
}

/** Each bough a rounded sheet, arched along its length and across it, for the branch texture to cut out. */
function sprayTree(kind: Kind, rand: () => number): THREE.BufferGeometry {
  const STEPS = 4;
  const tree = new TreeBuilder();
  tree.trunk();
  for (const { angle, length, y, droop, half, load } of boughs(kind, rand)) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const twist = (rand() - 0.5) * 0.5;
    const rows: number[][] = [];
    for (let i = 0; i <= STEPS; i++) {
      const t = i / STEPS;
      rows.push([-1, 0, 1].map((side) => {
        const out = t * length;
        const lift = length * 0.09 * Math.sin(t * Math.PI) - droop * t ** 1.5 - Math.abs(side) * half * 0.42 + side * twist * half * t;
        return tree.corner(
          c * out - s * side * half, y + lift, s * out + c * side * half, load, 0.3 + 0.7 * t ** 0.7, (side + 1) / 2, t,
        );
      }));
    }
    for (let i = 0; i < STEPS; i++) {
      for (let j = 0; j < 2; j++) {
        const [a, b, d, e] = [rows[i]![j]!, rows[i]![j + 1]!, rows[i + 1]![j]!, rows[i + 1]![j + 1]!];
        tree.faces(a, b, d, d, b, e);
      }
    }
  }
  return tree.finish();
}

/** Random spots at least `gap` metres apart, on both banks between two distances. */
function scatter(count: number, from: number, to: number, gap: number, rand: () => number, blocked: (x: number, z: number) => boolean): Spot[] {
  const spots: Spot[] = [];
  for (let tries = 0; spots.length < count && tries < count * 30; tries++) {
    const x = (rand() < 0.5 ? -1 : 1) * (from + (to - from) * rand() ** 1.25);
    const localZ = rand() * HILL_SPAN;
    if (blocked(x, localZ)) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.localZ - localZ) < gap)) continue;
    spots.push({ x, localZ, turn: rand() * Math.PI * 2 });
  }
  return spots;
}

export interface Trees {
  update(dist: number): void;
  setQuality(tier: QualityTier): void;
}

/** `blocked` keeps trees out of the sightlines to the screens and the judges. */
export function createTrees({ scene, rand, quality, u }: PartContext, blocked: (x: number, localZ: number) => boolean): Trees {
  const place = attribute<"vec4">("place", "vec4");
  const size = attribute<"vec2">("size", "vec2"); // height, girth
  const paint = varying(attribute<"vec2">("paint", "vec2"));
  const close = inDetail(hillZ(u, place.z), DETAIL_Z);

  const stand = (shown: Node<"float">) =>
    Fn(() => {
      const p = positionGeometry.mul(vec3(size.x.mul(size.y), size.x, size.x.mul(size.y))).toVar();
      const breeze = sin(u.time.mul(0.9).add(place.x).add(place.z.mul(0.2))).mul(0.006).mul(p.y).mul(positionGeometry.y);
      return standOnHill(u, place, p.add(vec3(breeze, 0, breeze.mul(0.6))).mul(shown));
    })();
  const NEEDLES = vec3(0.018, 0.036, 0.033);
  const SNOW = vec3(0.62, 0.7, 0.86);
  /** Snow lies on top: the underside of a bough is its back face. */
  const top = step(0, faceDirection);
  const depth = mix(float(0.12), 1, paint.y).mul(top.mul(0.55).add(0.45));

  const blades = (shown: Node<"float">) => {
    const material = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
    material.positionNode = stand(shown);
    const settled = varying(mx_noise_float(positionGeometry.mul(21).add(place.x))).mul(0.55);
    material.colorNode = mix(NEEDLES, SNOW, smoothstep(0.38, 0.62, paint.x.add(settled)).mul(top)).mul(depth);
    return material;
  };
  const spray = branchTexture(rand);
  const sprays = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  sprays.positionNode = stand(close);
  const print = texture(spray, uv());
  // The trunk is built at v = 0, where the texture has only stem
  sprays.opacityNode = print.a;
  sprays.alphaTestNode = float(0.3);
  const lying = smoothstep(0.25, 0.7, print.g.mul(paint.x.mul(0.6).add(0.55))).mul(top.mul(0.88).add(0.12));
  sprays.colorNode = mix(NEEDLES.mul(print.r.mul(3).add(0.5)), SNOW, lying).mul(depth);

  const furnish = (spots: Spot[], tall: readonly [number, number]) => {
    const sizes = new Float32Array(spots.length * 2);
    for (let i = 0; i < spots.length; i++) sizes.set([tall[0] + (tall[1] - tall[0]) * rand(), 0.8 + rand() * 0.45], i * 2);
    return { place: placeAttribute(spots), size: new THREE.InstancedBufferAttribute(sizes, 2) };
  };
  const plant = (source: THREE.BufferGeometry, data: Record<string, THREE.InstancedBufferAttribute>, material: THREE.Material) => {
    const geometry = instancedFrom(source, 0);
    for (const [name, values] of Object.entries(data)) geometry.setAttribute(name, values);
    return { geometry, mesh: addPlaced(scene, geometry, material) };
  };

  const front = furnish(scatter(NEAR_COUNT.high, FIRST_ROW, FOREST_EDGE, 3.2, rand, blocked), [5, 10.5]);
  const window = new HillWindow(front, DETAIL_Z);
  const plain = blades(close.oneMinus());
  const distant = blades(float(1));
  const detailed = plant(sprayTree(DETAILED_TREE, rand), window.attributes, sprays);
  const near = plant(bladeTree(NEAR_TREE, rand), front, plain);
  const forest = furnish(scatter(FAR_COUNT.high, FOREST_EDGE, FOREST_DEPTH, 2.9, rand, blocked), [7, 14]);
  const far = plant(bladeTree(FAR_TREE, rand), forest, distant);

  const setQuality = (tier: QualityTier) => {
    near.geometry.instanceCount = NEAR_COUNT[tier];
    window.limit(NEAR_COUNT[tier]);
    far.geometry.instanceCount = FAR_COUNT[tier];
  };
  setQuality(quality);
  return {
    update(dist) {
      window.update(dist);
      detailed.geometry.instanceCount = window.count;
    },
    setQuality,
  };
}
