// A pool of thrown snow. A particle is written once, when it is born; from
// then on the vertex shader works out where drag, gravity, and the wall have
// taken it from its age alone. That makes it exact at any frame rate or time
// scale, and costs the CPU nothing after birth.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, cameraPosition, cos, exp, float, length, max, mix, positionGeometry, sin, smoothstep, texture,
  uniform, varying, vec2, vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { FLAT_HALF, LIP_X, LIP_Y, R } from "../../sim/pipe";
import type { PartContext, QualityTier } from "../part";
import { airborneLight, streakedCorner } from "./fx-airborne";

type F = Node<"float">;
type V3 = Node<"vec3">;

const CAPACITY: Record<QualityTier, number> = { low: 900, medium: 2000, high: 3600 };
const SHUTTER = 1 / 70;
const NEAREST = 2.2; // metres from the lens
/** Lit powder has to outshine the snow behind it or it cannot be seen. */
const LIT = [1.28, 1.48, 1.86] as const;
const SHADED = [0.42, 0.54, 0.86] as const;

/** Fine powder hangs and swells; grains are lumps that fly, fall, and streak. */
export const MIST = 0;
export const GRAIN = 1;
export type Kind = typeof MIST | typeof GRAIN;

/** Everything about a particle at birth. Velocity is relative to the hill, z included. Reused; never kept. */
export interface Birth {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  opacity: number;
}

export interface Powder {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  /** Moves time on. Call before the frame's births. */
  advance(dt: number, dist: number): void;
  emit(kind: Kind, b: Readonly<Birth>): void;
  /** Sends the frame's births to the GPU. */
  flush(): void;
  /** Drops everything in the air, for a restart or a replay cut. */
  clear(): void;
  setQuality(tier: QualityTier): void;
}

/** Signed distance to the snow in the cross-section, and the way out of it. */
const clearance = (x: F, y: F): V3 => {
  const side = x.sign();
  const ax = x.abs();
  const fromAxis = vec2(ax.sub(FLAT_HALF), y.sub(R));
  const reach = max(length(fromAxis), 1e-3);
  const inCurve = ax.greaterThan(FLAT_HALF).and(y.lessThan(R));
  const wall = vec3(float(LIP_X).sub(ax), side.negate(), 0);
  const onDeck = ax.greaterThan(LIP_X).and(y.greaterThan(LIP_Y - 0.5));
  const curve = vec3(float(R).sub(reach), side.mul(fromAxis.x).div(reach).negate(), fromAxis.y.div(reach).negate());
  const ground = vec3(y.sub(onDeck.select(float(LIP_Y), float(0))), 0, 1);
  const open = onDeck.or(ax.lessThanEqual(FLAT_HALF));
  // Above the lip the wall has ended, so nothing is in the way
  const steep = y.greaterThan(LIP_Y).select(vec3(10, 0, 0), wall);
  return open.select(ground, inCurve.select(curve, steep));
};

export function createPowder(ctx: PartContext, wispMap: THREE.Texture): Powder {
  const { u, rand, reducedMotion } = ctx;
  const capacity = CAPACITY.high;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const buffer = (name: string): THREE.InstancedBufferAttribute => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, a);
    return a;
  };
  const origin = buffer("origin"); // x, y, z, hill distance at birth
  const launch = buffer("launch"); // velocity, time of birth
  const nature = buffer("nature"); // size, life, opacity, kind + seed
  const clock = uniform(1);
  const dist = uniform(0);
  /** Particles born before this are gone. */
  const epoch = uniform(1);

  const vCorner = varying(positionGeometry.xy);
  const vLight = varying(vec3(0), "vPowderLight");
  const vPos = varying(vec3(0), "vPowderPos");
  const vFade = varying(vec2(0), "vPowderFade"); // opacity, how far it has broken up
  const traits = attribute<"vec4">("nature", "vec4");
  const isGrain = traits.w.floor();
  const seed = traits.w.fract();
  const vSeed = varying(vec2(seed, isGrain));

  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = Fn(() => {
    const o = attribute<"vec4">("origin", "vec4");
    const v = attribute<"vec4">("launch", "vec4");
    const age = clock.sub(v.w).toVar();
    const t = age.div(traits.y).toVar();
    const drag = mix(3.6, 0.9, isGrain).mul(seed.mul(0.6).add(0.7)).toVar();
    const gravity = mix(2.2, 13, isGrain);
    const slowed = exp(drag.mul(age).negate()).toVar();
    const carried = slowed.oneMinus().div(drag).toVar();
    const terminal = gravity.div(drag).toVar();
    const p = o.xyz.add(v.xyz.mul(carried)).toVar();
    p.y.subAssign(terminal.mul(age.sub(carried)));
    p.z.addAssign(dist.sub(o.w));
    // Powder curls as it slows; no two puffs the same way
    const turn = seed.mul(60).add(age.mul(3));
    const curl = vec3(sin(turn), cos(turn.mul(1.3)).mul(0.6), sin(turn.mul(0.7).add(2)));
    p.addAssign(curl.mul(age.mul(isGrain.oneMinus()).mul(0.28)));

    const size = traits.x.mul(mix(t.sqrt().mul(2.8).add(0.6), t.mul(t).mul(0.6).oneMinus(), isGrain)).toVar();
    const gap = clearance(p.x, p.y).toVar();
    const rest = size.mul(mix(0.45, 0.8, isGrain));
    p.xy.addAssign(gap.yz.mul(max(rest.sub(gap.x), 0)));

    const velocity = v.xyz.mul(slowed).sub(vec3(0, terminal.mul(slowed.oneMinus()), 0));
    const { offset, streak } = streakedCorner(p, velocity.mul(SHUTTER).mul(isGrain), positionGeometry.xy, size);
    // A puff in the lens hides the rider and fills the screen, the costliest thing it could do
    const clearOfLens = smoothstep(NEAREST, NEAREST * 2.5, p.distance(cameraPosition)).toVar();
    const alive = t.lessThan(1).and(v.w.greaterThanEqual(epoch)).and(clearOfLens.greaterThan(0));
    const fadeOut = mix(t.oneMinus().pow(1.4), smoothstep(0.7, 1, t).oneMinus(), isGrain);
    vFade.assign(vec2(
      traits.z.mul(smoothstep(0, 0.06, t)).mul(fadeOut).div(streak.sqrt()).mul(clearOfLens),
      t
    ));
    vLight.assign(airborneLight(u, p, reducedMotion));
    p.addAssign(offset);
    vPos.assign(p);
    return alive.select(p, vec3(0, -1000, 0));
  })();

  const r2 = vCorner.dot(vCorner);
  const wisps = texture(wispMap, vCorner.mul(0.34).add(vSeed.x.mul(vec2(7.3, 3.1)))).x;
  const ball = exp(r2.mul(-2.4)).sub(0.09).max(0);
  // Puffs thin out from the holes in the noise as they age
  const worn = vFade.y.mul(0.35).add(0.12);
  const puff = ball.mul(smoothstep(worn, worn.add(0.5), wisps.mul(0.75).add(ball.mul(0.5)))).mul(1.5);
  const lump = smoothstep(0.35, 1, r2).oneMinus();
  // Sinks softly into the snow instead of slicing through it
  const above = clearance(vPos.x, vPos.y).x.toVar();
  const buried = smoothstep(0, 0.22, above);
  mat.opacityNode = mix(puff.mul(buried), lump, vSeed.y).mul(vFade.x);
  // Shaded as one cloud, not as separate balls: bright on top, blue where light comes through from above
  const top = above.mul(0.45).add(vCorner.y.mul(0.22)).add(wisps.sub(0.5).mul(1.6)).add(0.35).clamp();
  mat.colorNode = vLight.mul(mix(vec3(...SHADED), vec3(...LIT), max(top, vSeed.y.mul(0.8))));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  let live = 0;
  let next = 0;
  let born = 0;
  let now = 1;
  let hill = 0;
  const buffers = [origin, launch, nature];
  // One range object, reused, so emitting allocates nothing
  const range = { start: 0, count: 0 };

  function setQuality(tier: QualityTier): void {
    live = CAPACITY[tier];
    geo.instanceCount = live;
    next %= live;
  }
  setQuality(ctx.quality);

  return {
    mesh,
    advance(dt, d) {
      now += dt;
      hill = d;
      clock.value = now;
      dist.value = d;
    },
    emit(kind, b) {
      origin.setXYZW(next, b.x, b.y, b.z, hill);
      launch.setXYZW(next, b.vx, b.vy, b.vz, now);
      nature.setXYZW(next, b.size, b.life, b.opacity, kind + rand() * 0.999);
      next = (next + 1) % live;
      born++;
    },
    flush() {
      if (!born) return;
      const first = next - born;
      const everything = live * 4;
      // The renderer empties the list when it uploads; until then, births add up
      const unsent = origin.updateRanges.length > 0;
      if (!unsent) range.start = Math.max(first, 0) * 4;
      if (first < 0 || (unsent && (range.count === everything || first * 4 < range.start))) {
        range.start = 0;
        range.count = everything;
      } else {
        range.count = next * 4 - range.start;
      }
      for (const a of buffers) {
        if (!unsent) a.updateRanges.push(range);
        a.needsUpdate = true;
      }
      born = 0;
    },
    clear() {
      // Strictly later than anything already written
      now += 0.001;
      clock.value = epoch.value = now;
    },
    setQuality,
  };
}
