// The shape of the hill: the pipe's cross-section swept downhill, with groomed
// decks and rolling banks outside the lip. Inside the lip the surface is
// exactly sim/pipe.ts; all relief there lives in the material.

import * as THREE from "three/webgpu";
import { max } from "three/tsl";
import type { Node } from "three/webgpu";
import { FLAT_HALF, LIP_X, LIP_Y, S_FLAT, S_LIP, S_TRANS, normalAt, surfaceAt } from "../../sim/pipe";
import { smoothstep } from "../../math";
import { Z_FAR, Z_NEAR } from "../shared";

/** The hill repeats every PERIOD metres, so sliding the mesh by `dist % PERIOD` is seamless. */
export const PERIOD = 120;
/** Everything baked into textures assumes the pipe is this wide, unrolled (just over 2 × S_LIP). */
export const UNROLLED = 24;

/** Past this the hill steepens and drops away, so its far end is hidden behind its own crest. */
const CREST = 190;
const CREST_FALL = 0.0032;

const ROW = 4; // metres of hill between rows; divides PERIOD and the visible span
const LIP_RADIUS = 0.16;
const LIP_ARC = (LIP_RADIUS * Math.PI) / 2;
const DECK_EDGE = 110;
const TRANSITION_STEPS = 30;
const LIP_STEPS = 6;
const DECK_STEPS = 26;

const TAU = Math.PI * 2;

/**
 * Height of the snow outside the lip. `localZ` is fixed to the hill
 * (world z − dist). Level out to |x| = 13, where the lights and crowd stand.
 */
export function deckHeight(x: number, localZ: number): number {
  const ax = Math.abs(x);
  const phase = x < 0 ? 2.1 : 0;
  const wave = (cycles: number, shift: number) => Math.sin((TAU * cycles * localZ) / PERIOD + shift + phase);
  const lipRoll = LIP_RADIUS * (1 - smoothstep(LIP_X + LIP_RADIUS, LIP_X + 1.6, ax));
  const roll = 0.22 * wave(5, ax * 0.3) + 0.16 * wave(9, -ax * 0.5);
  const bank = 4.2 + 1.3 * wave(2, 0) + 0.7 * wave(5, ax * 0.12);
  return LIP_Y + lipRoll + smoothstep(13, 19, ax) * roll + smoothstep(20, 52, ax) * bank;
}

/** The same drop as a shader offset; anything that follows the pipe into the distance needs it. */
export const crestDrop = (worldZ: Node<"float">): Node<"float"> =>
  max(worldZ.negate().sub(CREST), 0).pow(2).mul(-CREST_FALL);

/** One vertex column: arc-length from the centre line, position, and normal at a given localZ. */
interface Column {
  s: number;
  at(localZ: number, pos: THREE.Vector3, normal: THREE.Vector3): void;
}

function pipeColumn(s: number): Column {
  const p = surfaceAt(s);
  const n = normalAt(s);
  return {
    s,
    at(localZ, pos, normal) {
      pos.set(p.x, p.y, localZ);
      normal.set(n.nx, n.ny, 0);
    },
  };
}

/** `angle` 0 meets the vert, π/2 meets the deck. */
function lipColumn(side: 1 | -1, angle: number): Column {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    s: side * (S_LIP + LIP_RADIUS * angle),
    at(localZ, pos, normal) {
      pos.set(side * (LIP_X + LIP_RADIUS * (1 - cos)), LIP_Y + LIP_RADIUS * sin, localZ);
      normal.set(-side * cos, sin, 0);
    },
  };
}

function deckColumn(side: 1 | -1, out: number): Column {
  const x = side * (LIP_X + LIP_RADIUS + out);
  const e = 0.05;
  return {
    s: side * (S_LIP + LIP_ARC + out),
    at(localZ, pos, normal) {
      pos.set(x, deckHeight(x, localZ), localZ);
      const dx = deckHeight(x + e, localZ) - deckHeight(x - e, localZ);
      const dz = deckHeight(x, localZ + e) - deckHeight(x, localZ - e);
      normal.set(-dx, 2 * e, -dz).normalize();
    },
  };
}

/** Centre line to the far bank on one side, not including the centre itself. */
function halfSection(side: 1 | -1): Column[] {
  const cols = [pipeColumn((side * FLAT_HALF) / 2)];
  for (let i = 0; i <= TRANSITION_STEPS; i++) {
    cols.push(pipeColumn(side * (S_FLAT + ((S_TRANS - S_FLAT) * i) / TRANSITION_STEPS)));
  }
  for (let i = 0; i <= LIP_STEPS; i++) cols.push(lipColumn(side, (Math.PI / 2) * (i / LIP_STEPS)));
  // Fine by the lip, coarse out on the banks
  for (let i = 1; i <= DECK_STEPS; i++) {
    cols.push(deckColumn(side, (DECK_EDGE - LIP_X) * (i / DECK_STEPS) ** 2.4));
  }
  return cols;
}

/** `uv` is (s, localZ) in metres: the coordinates every snow texture is laid out in. */
export function createHillGeometry(): THREE.BufferGeometry {
  const cols = [...halfSection(-1).reverse(), pipeColumn(0), ...halfSection(1)];
  const rows = (Z_NEAR - (Z_FAR - PERIOD)) / ROW + 1;
  const count = cols.length * rows;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index: number[] = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let r = 0; r < rows; r++) {
    const localZ = Z_NEAR - r * ROW;
    for (let c = 0; c < cols.length; c++) {
      const i = r * cols.length + c;
      cols[c].at(localZ, p, n);
      p.toArray(position, i * 3);
      n.toArray(normal, i * 3);
      uv[i * 2] = cols[c].s;
      uv[i * 2 + 1] = localZ;
      if (r && c) {
        const near = i - cols.length;
        index.push(near - 1, near, i - 1, i - 1, near, i);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}
