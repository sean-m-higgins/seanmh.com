// The rider's own line, cut into the hill. Each frame a short length of track
// is stamped into a texture laid over the last few dozen metres of unrolled
// pipe, wrapping as the hill goes by. The snow material reads it like any
// other relief map.

import * as THREE from "three/webgpu";
import { Fn, abs, attribute, exp, max, mix, smoothstep, texture, uniform, varying, vec2, vec4 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { Frame } from "../../sim/frame";
import { downhillSpeed, type GameEvent } from "../../sim/simulation";
import type { PartContext } from "../part";
import { GRAIN_TILE } from "./snow-maps";
import { UNROLLED } from "./snow-profile";

const LENGTH = 40; // metres of hill remembered
const FADE_FROM = 24; // metres behind the rider
const FADE_TO = 34;
const WIPE_AHEAD = 2; // cleared before the rider gets there; wider than any stamp
/** A frame that moves further than this is a cut (restart, replay seek), not riding. */
const JUMP = 3;

const BOARD = 0.13; // half the width of a clean track, metres
const TUMBLE = 0.55;
const MESSY = 0.35; // wider than this reads as churned snow rather than an edge
const REACH = 1.8; // half-widths covered by a stamp, so the thrown rim fits

export interface Track {
  /** (slope across, slope down the hill, shade −1..1, packed 0..1) at a point on the snow. */
  sample(s: Node<"float">, worldZ: Node<"float">): Node<"vec4">;
  update(f: Readonly<Frame>, dt: number): void;
  event(e: GameEvent): void;
}

/** Height of the snow across the track, in units of its depth; `d` in half-widths. */
const profile = (d: Node<"float">): Node<"float"> => {
  const q = abs(d);
  const trough = smoothstep(0.85, 1.15, q).oneMinus();
  // The board rides on one edge, so that side bites deeper
  const bite = exp(d.sub(0.75).div(0.2).pow(2).negate());
  const rim = exp(q.sub(1.35).div(0.2).pow(2).negate());
  return rim.mul(0.55).sub(trough.mul(0.55)).sub(bite.mul(0.6));
};

function stampMaterial(grain: THREE.Texture): THREE.NodeMaterial {
  const mat = new THREE.NodeMaterial();
  const at = attribute<"vec2">("at", "vec2");
  mat.vertexNode = vec4(at.x.div(UNROLLED / 2), at.y.div(LENGTH / 2).oneMinus(), 0, 1);
  mat.blending = THREE.NoBlending;
  mat.depthTest = false;
  mat.depthWrite = false;
  mat.side = THREE.DoubleSide;
  mat.fragmentNode = Fn(() => {
    const shape = varying(attribute<"vec3">("shape", "vec3"));
    const metres = varying(at);
    const facing = varying(attribute<"vec2">("facing", "vec2"));
    const width = shape.y;
    const depth = shape.z;
    const lumps = texture(grain, metres.div(GRAIN_TILE * 1.5)).a.sub(0.5);
    const churn = smoothstep(MESSY, TUMBLE, width);
    const d = shape.x.add(lumps.mul(mix(0.25, 1.1, churn))).toVar();
    const e = 0.06;
    const steep = profile(d.add(e)).sub(profile(d.sub(e))).div(e * 2).div(width).mul(depth);
    const cut = smoothstep(0, 0.02, depth);
    const inside = smoothstep(0.9, 1.2, abs(d)).oneMinus().mul(cut);
    const shade = max(profile(d), -1).mul(cut).add(lumps.mul(1.5).mul(churn).mul(inside));
    return vec4(facing.mul(steep), shade, inside.mul(churn.oneMinus()));
  })();
  return mat;
}

export function createTrack({ renderer, quality }: PartContext, grain: THREE.Texture): Track {
  const scale = quality === "low" ? 0.5 : 1;
  const target = new THREE.RenderTarget(1024 * scale, 2048 * scale, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    wrapT: THREE.RepeatWrapping,
  });
  /** Rider's position in the ring, metres. Wrapped here to keep shader precision. */
  const head = uniform(0);

  // Two quads, wipe then stamp, each repeated a lap back
  const QUADS = 4;
  const at = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * 2), 2);
  const shape = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * 3), 3);
  const facing = new THREE.BufferAttribute(new Float32Array(QUADS * 4 * 2), 2);
  const geo = new THREE.BufferGeometry();
  for (const a of [at, shape, facing]) a.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute("at", at);
  geo.setAttribute("shape", shape);
  geo.setAttribute("facing", facing);
  geo.setIndex([0, 4, 8, 12].flatMap((v) => [v, v + 1, v + 2, v + 2, v + 1, v + 3]));
  const mat = stampMaterial(grain);
  const stamp = new THREE.Mesh(geo, mat);
  stamp.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(stamp);
  const camera = new THREE.OrthographicCamera(); // unused by the stamp, required by the renderer

  /** Rider at the end of the last frame: where the next length of track starts. */
  const last = { dist: 0, s: 0, width: 0, depth: 0, dirS: 0, dirZ: 1 };
  const now = { ...last };
  let cut = true;
  /** Extra width from the last touchdown, easing back to a clean edge. */
  let splay = 0;
  /** 0..1 pressure, easing in so a landing starts as a point rather than a slab. */
  let press = 0;

  function corner(quad: number, i: number, end: typeof now, across: number, ringZ: number): void {
    const reach = across * REACH * end.width;
    for (const lap of [0, 1]) {
      const v = (quad + lap) * 4 + i;
      // `across` runs along the track's normal: its direction of travel turned a quarter
      at.setXY(v, end.s + end.dirZ * reach, ringZ - end.dirS * reach - lap * LENGTH);
      shape.setXYZ(v, across * REACH, end.width, end.depth);
      facing.setXY(v, end.dirZ, end.dirS);
    }
  }

  function wipe(from: number, to: number): void {
    for (const lap of [0, 1]) {
      for (let i = 0; i < 4; i++) {
        const v = lap * 4 + i;
        at.setXY(v, (i & 1 ? 0.5 : -0.5) * UNROLLED, (i & 2 ? to : from) - lap * LENGTH);
        shape.setXYZ(v, 0, 1, 0);
        facing.setXY(v, 0, 0);
      }
    }
  }

  function read(f: Readonly<Frame>, dt: number): void {
    const down = f.phase === "down";
    const onSnow = f.phase !== "air";
    splay *= Math.exp(-7 * dt);
    press = onSnow ? press + (1 - press) * (1 - Math.exp(-30 * dt)) : 0;
    now.dist = f.dist;
    now.s = f.s;
    now.width = (down ? TUMBLE : BOARD + splay) * (0.3 + 0.7 * press);
    now.depth = press * (down ? 0.1 : 0.05 + splay * 0.12 + (f.pumping ? 0.015 : 0));
    const downhill = downhillSpeed(f.speed);
    const pace = Math.hypot(f.v, downhill);
    now.dirS = f.v / pace;
    now.dirZ = downhill / pace;
  }

  function render(): void {
    const { autoClear } = renderer;
    const before = renderer.getRenderTarget();
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(before);
    renderer.autoClear = autoClear;
  }

  const behind = (worldZ: Node<"float">): Node<"float"> =>
    smoothstep(FADE_FROM, FADE_TO, worldZ).oneMinus().mul(smoothstep(-0.7, -0.4, worldZ));

  return {
    sample(s, worldZ) {
      const at = vec2(s.div(UNROLLED).add(0.5), head.sub(worldZ).div(LENGTH));
      return texture(target.texture, at).mul(behind(worldZ));
    },
    update(f, dt) {
      const jumped = Math.abs(f.dist - last.dist) > JUMP || f.dist < last.dist;
      const fresh = cut || jumped;
      if (fresh) splay = press = 0;
      read(f, dt);
      if (fresh) Object.assign(last, now);
      cut = false;

      // Counted from a little behind the last position, so a stamp can run off
      // the end of the ring, where its copy a lap back catches it, but never off the start
      const lap = Math.floor((last.dist - WIPE_AHEAD) / LENGTH) * LENGTH;
      const from = last.dist - lap;
      const to = now.dist - lap;
      if (fresh) wipe(0, LENGTH);
      else wipe(from + WIPE_AHEAD, to + WIPE_AHEAD);
      corner(2, 0, last, -1, from);
      corner(2, 1, last, 1, from);
      corner(2, 2, now, -1, to);
      corner(2, 3, now, 1, to);
      at.needsUpdate = shape.needsUpdate = facing.needsUpdate = true;
      render();

      head.value = to;
      Object.assign(last, now);
    },
    event(e) {
      if (e.type === "drop") cut = true;
      if (e.type === "land") splay = e.result.quality === "clean" ? 0.14 : 0.24;
    },
  };
}
