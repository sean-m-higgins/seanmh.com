// The snow's surface detail, drawn once on the GPU at boot into tiling,
// mipmapped textures. Baking rather than evaluating noise per pixel is what
// keeps the hill stable in motion: the mip chain filters it with distance.
//
// Each map stores slopes in 0..1 around 0.5; `unpack` turns them back.

import * as THREE from "three/webgpu";
import {
  Fn, Loop, abs, cos, dot, exp, float, floor, fract, hash, max, mix, mod, round, sin, smoothstep, sqrt, uv, vec2,
  vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { QualityTier } from "../part";
import { UNROLLED } from "./snow-profile";

type F = Node<"float">;
type V2 = Node<"vec2">;
type HeightField = (p: V2) => F;

const TAU = Math.PI * 2;

/** Metres covered by one tile of each map, as (across, down the hill). All divide PERIOD. */
export const GRAIN_TILE = 1.5;
export const GROOVE_TILE = { across: 1, along: 15 } as const;
export const COURSE_TILE = { across: UNROLLED, along: 60 } as const;

export interface SnowMaps {
  /** Loose crystals and crumbs: slope ×2, height, soft blotches. */
  grain: THREE.Texture;
  /** Groomer corduroy and machine-cut wall bands: slope of each, height of each. */
  grooves: THREE.Texture;
  /** What today's riders left in the pipe: slope ×2, wear, ice. */
  course: THREE.Texture;
}

/** Gradient noise in about −0.7..0.7 that repeats every `period` cells. */
const tileNoise = (p: V2, period: V2, seed: number): F => {
  const cell = floor(p);
  const f = fract(p);
  const w = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10));
  const corner = (x: number, y: number): F => {
    const c = mod(cell.add(vec2(x, y)), period);
    const a = hash(c.x.add(c.y.mul(period.x)).add(seed * 7919)).mul(TAU);
    return dot(vec2(cos(a), sin(a)), f.sub(vec2(x, y)));
  };
  return mix(mix(corner(0, 0), corner(1, 0), w.x), mix(corner(0, 1), corner(1, 1), w.x), w.y);
};

/** Octaves of tileNoise over a unit tile, starting at `cells` across it. */
const fbm = (p: V2, cells: [number, number], octaves: number, seed: number): F => {
  let sum: F = float(0);
  for (let o = 0; o < octaves; o++) {
    const period = vec2(cells[0] * 2 ** o, cells[1] * 2 ** o);
    sum = sum.add(tileNoise(p.mul(period), period, seed + o).mul(0.5 ** o));
  }
  return sum;
};

/** Central differences of a height field, in metres per metre. */
const slopeOf = (height: HeightField, p: V2, texel: V2, metres: V2): V2 => {
  const dx = vec2(texel.x, 0);
  const dy = vec2(0, texel.y);
  return vec2(
    height(p.add(dx)).sub(height(p.sub(dx))),
    height(p.add(dy)).sub(height(p.sub(dy)))
  ).div(texel.mul(metres).mul(2));
};

const pack = (slope: V2, range: number): V2 => slope.div(range * 2).add(0.5).clamp();

const GRAIN_RANGE = 0.8;
const GROOVE_RANGE = 1.2;
const COURSE_RANGE = 1;
export const unpackGrain = (t: Node<"vec4">): V2 => t.xy.sub(0.5).mul(GRAIN_RANGE * 2);
export const unpackGrooves = (t: Node<"vec4">): V2 => t.xy.sub(0.5).mul(GROOVE_RANGE * 2);
export const unpackCourse = (t: Node<"vec4">): V2 => t.xy.sub(0.5).mul(COURSE_RANGE * 2);

const grainHeight: HeightField = (p) => {
  const crumbs = fbm(p, [24, 24], 4, 3);
  // Squaring one side of the noise gives lumps sitting on a flat, not a wave
  const lumps = max(fbm(p, [9, 9], 2, 11), 0).pow(2);
  return crumbs.mul(0.007).add(lumps.mul(0.035));
};

const grainMap = (texel: V2) => Fn(() => {
  const p = uv();
  const slope = slopeOf(grainHeight, p, texel, vec2(GRAIN_TILE));
  const blotch = fbm(p, [3, 3], 4, 23);
  return vec4(pack(slope, GRAIN_RANGE), grainHeight(p).mul(28).add(0.5), blotch.add(0.5));
});

const RIDGES = 11; // per metre
const corduroy: HeightField = (p) => {
  const wander = tileNoise(p.mul(vec2(2, 24)), vec2(2, 24), 31).mul(0.16);
  const crumble = fbm(p, [22, 330], 2, 37);
  const ridge = abs(sin(p.x.mul(RIDGES / 2).add(wander.div(TAU)).mul(TAU)));
  return ridge.mul(0.014).add(crumble.mul(0.004));
};
/** The cutter's teeth: bands of every width, nearly unbroken along the pipe. */
const bands: HeightField = (p) => {
  const wide = tileNoise(p.mul(vec2(7, 3)), vec2(7, 3), 41);
  const mid = tileNoise(p.mul(vec2(19, 5)), vec2(19, 5), 43);
  const fine = tileNoise(p.mul(vec2(53, 9)), vec2(53, 9), 47);
  return wide.mul(0.02).add(mid.mul(0.011)).add(fine.mul(0.0045));
};

const groovesMap = (texel: V2) => Fn(() => {
  const p = uv();
  const metres = vec2(GROOVE_TILE.across, GROOVE_TILE.along);
  const slope = vec2(slopeOf(corduroy, p, texel, metres).x, slopeOf(bands, p, texel, metres).x);
  return vec4(pack(slope, GROOVE_RANGE), corduroy(p).mul(60), bands(p).mul(28).add(0.5));
});

const PAST_RIDERS = 34;
/**
 * Lines left by earlier riders: each crosses the pipe wall to wall while
 * drifting downhill. Returns relief (metres) and how disturbed the snow is.
 */
const carveLines = (p: V2): V2 => {
  const relief = float(0).toVar();
  const wear = float(0).toVar();
  const across = p.x;
  const along = p.y.mul(COURSE_TILE.along).add(tileNoise(p.mul(vec2(9, 40)), vec2(9, 40), 61).mul(0.25));
  Loop(PAST_RIDERS, ({ i }) => {
    const id = float(i).mul(7).add(100);
    const run = hash(id).mul(9).add(3).mul(hash(id.add(1)).sub(0.5).sign());
    const bow = hash(id.add(2)).sub(0.5).mul(5);
    const start = hash(id.add(3)).mul(COURSE_TILE.along);
    const age = hash(id.add(4));
    const raw = along.sub(start).sub(run.mul(across)).sub(bow.mul(sin(across.mul(Math.PI))));
    const gap = raw.sub(round(raw.div(COURSE_TILE.along)).mul(COURSE_TILE.along));
    const lean = run.add(bow.mul(Math.PI).mul(cos(across.mul(Math.PI)))).div(COURSE_TILE.across);
    const d = gap.div(sqrt(lean.mul(lean).add(1)));
    const width = mix(0.055, 0.13, hash(id.add(5)));
    const q = d.div(width);
    const groove = exp(q.mul(q).negate());
    const rim = exp(abs(q).sub(1.7).mul(2.2).pow(2).negate());
    // Pressure comes and goes: hard through the transitions, light on the flat
    const bite = smoothstep(0.05, 0.42, abs(across.sub(0.5))).mul(0.5).add(0.5).mul(mix(1, 0.3, age));
    relief.addAssign(rim.mul(0.35).sub(groove).mul(bite).mul(0.04));
    wear.addAssign(rim.mul(0.45).sub(groove.mul(0.8)).mul(bite));
  });
  return vec2(relief, wear);
};

/** Scrapes from edges set high on the wall: short, steep, and bunched together. */
const scrapes: HeightField = (p) => {
  const wall = abs(p.x.sub(0.5)).mul(COURSE_TILE.across);
  const bunch = smoothstep(0.02, 0.4, tileNoise(p.mul(vec2(6, 14)), vec2(6, 14), 71));
  const chop = smoothstep(10.4, 11.7, wall);
  const zone = max(smoothstep(5.5, 8.5, wall).mul(bunch), chop.mul(0.45));
  const lines = fbm(p, [14, 260], 3, 73);
  return lines.mul(zone).mul(0.05);
};

const courseHeight: HeightField = (p) => carveLines(p).x.add(scrapes(p));

const courseMap = (texel: V2) => Fn(() => {
  const p = uv().yx;
  const slope = slopeOf(courseHeight, p, texel, vec2(COURSE_TILE.across, COURSE_TILE.along));
  const wall = abs(p.x.sub(0.5)).mul(COURSE_TILE.across);
  const onWall = smoothstep(3.5, 6.5, wall).mul(smoothstep(10.8, 11.9, wall).mul(-0.6).add(1));
  // Polished by the cutter and by boards, so ice lies in long streaks along the wall
  const streaked = fbm(p, [10, 5], 3, 83).add(fbm(p, [60, 9], 2, 89).mul(0.55));
  const ice = smoothstep(0, 0.55, streaked).mul(onWall);
  const wear = carveLines(p).y.add(scrapes(p).mul(9));
  return vec4(pack(slope, COURSE_RANGE), wear.mul(0.4).add(0.5).clamp(), ice);
});

function bake(
  renderer: THREE.WebGPURenderer,
  width: number,
  height: number,
  anisotropy: number,
  node: Node
): THREE.RenderTarget {
  const target = new THREE.RenderTarget(width, height, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    anisotropy,
  });
  const mat = new THREE.NodeMaterial();
  mat.fragmentNode = node;
  mat.blending = THREE.NoBlending;
  const quad = new THREE.QuadMesh(mat);
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(null);
  mat.dispose();
  return target;
}

/** Soft tiling blotches in one channel, for breaking up puffs of powder. */
export const bakeWisps = (renderer: THREE.WebGPURenderer): THREE.RenderTarget =>
  bake(renderer, 256, 256, 1, Fn(() => vec4(fbm(uv(), [3, 3], 4, 97).add(0.5)))());

export function bakeSnowMaps(renderer: THREE.WebGPURenderer, quality: QualityTier): SnowMaps {
  const low = quality === "low";
  const half = low ? 2 : 1;
  const draw = (w: number, h: number, map: (texel: V2) => () => Node) =>
    bake(renderer, w / half, h / half, low ? 4 : 16, map(vec2(half / w, half / h))());
  return {
    grain: draw(512, 512, grainMap).texture,
    grooves: draw(512, 1024, groovesMap).texture,
    course: draw(4096, 1024, courseMap).texture,
  };
}
