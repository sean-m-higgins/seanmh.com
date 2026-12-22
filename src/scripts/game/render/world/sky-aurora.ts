// The aurora. Each curtain is a real sheet standing in the upper atmosphere,
// a hundred kilometres up, and hung along a path that wanders and doubles back
// on itself. Looking along a sheet means looking through more glowing air, so
// folds brighten by themselves, rays converge overhead, and far curtains sink
// toward the horizon: the things a flat noise texture always gets wrong.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, cos, dot, exp, float, max, mix, normalize, sin, smoothstep, texture, uniform, varying, vec2, vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext, QualityTier } from "../part";
import { AURORA_COLORS, GLOWS, SKY_ORDER, rgb, skyMaterial, skyPosition } from "./sky-space";

interface Curtain {
  /** Path on the ground plane in hundreds of km; -z is down the pipe. */
  path: readonly (readonly [number, number])[];
  /** How far the folds swing, and how many there are per unit of path. */
  swing: number;
  folds: number;
  /** Heat at which it starts to show, and how strongly it burns. */
  wakes: number;
  strength: number;
}

/** In order of importance: lower tiers draw fewer. */
const CURTAINS: readonly Curtain[] = [
  // The hero: touches down behind the saddle at the end of the pipe, winds
  // toward the rider, and passes over their head
  { path: [[4.5, -17], [1.6, -11.5], [0.9, -8], [-1.9, -6.6], [-2.6, -4.6], [-0.7, -3.4], [-1.7, -2], [-4.6, -1.5], [-9, 1.5]], swing: 0.4, folds: 1.15, wakes: 0, strength: 1 },
  // Its answer on the right, broken by the moon
  { path: [[15, -13], [9, -8.4], [5.4, -7.2], [4.6, -5], [2.6, -3.9], [2.9, -2.3], [5.4, -1.2], [10, 1]], swing: 0.42, folds: 1.35, wakes: 0.26, strength: 0.8 },
  // Low and far, glowing behind the summits
  { path: [[-22, -9], [-12, -13.5], [-5, -12], [0, -15], [8, -13.5], [18, -14]], swing: 0.9, folds: 0.7, wakes: 0.12, strength: 0.6 },
  // Off to the left, filling the shoulder of the frame
  { path: [[-19, -12], [-11, -8], [-7.4, -7.4], [-5.2, -4.4], [-5.8, -2.4], [-9, 0]], swing: 0.5, folds: 1.1, wakes: 0.5, strength: 0.75 },
];
const CURTAIN_COUNT: Record<QualityTier, number> = { low: 3, medium: 4, high: 4 };

/** Radians over which a fold's edge melts away. */
const FOLD_SOFTNESS = 0.15;
/** How far the folds shift with altitude, and the lean of the field lines: no edge stands ruler-straight. */
const TWIST = 0.3;
const LEAN = vec2(0.13, 0.05);

const COLUMNS = 640;
const ROWS = 10;
/** Altitudes in hundreds of km from the lower edge; a little scattered light hangs beneath it. */
const TOP = 3;
const BENEATH = 0.32;
/** Seconds for a landing's swell to build and to fade. */
const SWELL_ATTACK = 0.12;
const SWELL_RELEASE = 1.1;

function curtainGeometry(): THREE.BufferGeometry {
  const base: number[] = []; // x, z, tangent x, tangent z
  const bend: number[] = []; // curvature of the path
  const cloth: number[] = []; // distance along the path, altitude 0..1, position along 0..1, curtain
  const index: number[] = [];
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const next = new THREE.Vector3();
  CURTAINS.forEach((curtain, c) => {
    const curve = new THREE.CatmullRomCurve3(curtain.path.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    curve.arcLengthDivisions = 400;
    const length = curve.getLength();
    const first = base.length / 4;
    for (let column = 0; column <= COLUMNS; column++) {
      const along = column / COLUMNS;
      curve.getPointAt(along, point);
      curve.getTangentAt(along, tangent);
      curve.getTangentAt(Math.min(along + 1 / COLUMNS, 1), next);
      const curvature = ((tangent.x * next.z - tangent.z * next.x) * COLUMNS) / length;
      for (let row = 0; row <= ROWS; row++) {
        base.push(point.x, point.z, tangent.x, tangent.z);
        bend.push(curvature);
        cloth.push(along * length + c * 37, row / ROWS, along, c);
        if (row < ROWS && column < COLUMNS) {
          const a = first + column * (ROWS + 1) + row;
          const b = a + ROWS + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((base.length / 4) * 3), 3));
  geometry.setAttribute("base", new THREE.Float32BufferAttribute(base, 4));
  geometry.setAttribute("bend", new THREE.Float32BufferAttribute(bend, 1));
  geometry.setAttribute("cloth", new THREE.Float32BufferAttribute(cloth, 4));
  geometry.setIndex(index);
  return geometry;
}

/** Tiling value noise; four independent channels. */
function noiseTexture(rand: () => number): THREE.DataTexture {
  const SIZE = 256;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(rand() * 256);
  const tex = new THREE.DataTexture(data, SIZE, SIZE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export interface Aurora {
  /** Light it throws on the land and air. */
  readonly glow: Node<"vec3">;
  /** 0..1, how far it outshines the stars. */
  readonly veil: Node<"float">;
  swell(): void;
  update(heat: number, dt: number): void;
  setQuality(tier: QualityTier): void;
}

export function createAurora({ scene, rand, quality, reducedMotion }: PartContext): Aurora {
  const power = uniform(0);
  const swelling = uniform(0);
  /** Own clock, because a hot sky also moves faster. */
  const drift = uniform(0);

  const geometry = curtainGeometry();
  const noise = noiseTexture(rand);
  const setQuality = (tier: QualityTier) => geometry.setDrawRange(0, CURTAIN_COUNT[tier] * COLUMNS * ROWS * 6);
  setQuality(quality);

  const base = attribute<"vec4">("base", "vec4");
  const cloth = attribute<"vec4">("cloth", "vec4");
  const pick = (value: (c: Curtain) => number) =>
    CURTAINS.reduce<Node<"float">>((node, c, i) => cloth.w.equal(i).select(float(value(c)), node), float(0));

  const along = cloth.x;
  const swing = varying(pick((c) => c.swing));
  const folds = pick((c) => c.folds);

  // Swinging across the path and along it at twice the rate makes the sheet
  // overtake itself, the way a hanging cloth folds
  const tangent = base.zw;
  const across = vec2(tangent.y.negate(), tangent.x);
  const altitude = cloth.y.mul(cloth.y).mul(TOP + BENEATH).sub(BENEATH); // rows crowd toward the sharp lower edge
  const bend = attribute<"float">("bend", "float");
  /** The cloth `ahead` of this point along the path: its phase, how it swings, and which way it heads. */
  const hang = (ahead: number) => {
    const s = along.add(ahead);
    const wander = s.mul(0.43).sub(drift.mul(0.13));
    const slow = s.mul(folds).add(drift.mul(0.21)).add(sin(wander).mul(1.4)).add(altitude.mul(TWIST));
    const slowRate = folds.add(cos(wander).mul(0.43 * 1.4));
    const quick = s.mul(folds).mul(2.7).sub(drift.mul(0.34));
    const sway = sin(slow).mul(0.7).add(sin(quick).mul(0.24)).mul(swing);
    const fold = sin(slow.mul(2)).mul(swing).mul(0.62);
    // The exact derivative along the path: brightness follows from it, and any error shows as a hard cut
    const swayRate = cos(slow).mul(0.7).mul(slowRate).add(cos(quick).mul(0.24 * 2.7).mul(folds)).mul(swing);
    const foldRate = cos(slow.mul(2)).mul(slowRate).mul(swing).mul(1.24);
    const heading = tangent.mul(foldRate.add(1).sub(bend.mul(sway))).add(across.mul(swayRate.add(bend.mul(fold))));
    return { slow, sway, fold, heading };
  };
  const { slow, sway, fold, heading } = hang(0);
  const ground = base.xy.add(across.mul(sway)).add(tangent.mul(fold)).add(LEAN.mul(altitude));
  const climb = across.mul(cos(slow).mul(0.7)).add(tangent.mul(cos(slow.mul(2)).mul(1.24))).mul(swing).mul(TWIST).add(LEAN);

  const place = vec3(ground.x, altitude.add(1), ground.y);

  // Radius of the curve the cloth makes here, as an angle seen from the ground
  const STEP = 0.02;
  const next = hang(STEP).heading;
  const turning = heading.x.mul(next.y).sub(heading.y.mul(next.x)).abs().div(STEP);
  const roundness = varying(heading.length().pow(3).div(turning.add(0.001)).div(place.length()).min(4));

  const material = skyMaterial(GLOWS);
  material.vertexNode = skyPosition(normalize(place));

  const waking = varying(
    smoothstep(pick((c) => c.wakes).sub(0.12), pick((c) => c.wakes).add(0.5), power).mul(pick((c) => c.strength)),
  );
  // The broad patterns change slowly enough along the cloth to be read per vertex
  const patches = varying(
    smoothstep(0.25, 0.72, texture(noise, vec2(along.mul(0.0031), drift.mul(0.00045))).level(float(0)).r),
  );
  const wide = varying(texture(noise, vec2(along.mul(0.0098), drift.mul(0.0009).add(0.37))).level(float(0)).g);
  material.emissiveNode = Fn(() => {
    const s = varying(along).toVar();
    const up = varying(altitude).toVar();
    const sight = normalize(varying(place));
    const across3 = varying(vec3(heading.x, 0, heading.y)).cross(varying(vec3(climb.x, 1, climb.y))).normalize();
    // Glowing air crossed by this line of sight. At a fold the sheet turns edge-on and
    // stops. How far away that is follows from how tightly the cloth curves, and the
    // glow eases out over that distance, so no fold ends in a cut edge
    const facing = dot(across3, sight).abs().toVar();
    const rays = texture(noise, vec2(s.mul(0.047).add(drift.mul(0.0006)), drift.mul(0.0016).add(up.mul(0.0016)).add(0.71))).b.toVar();
    const threads = texture(noise, vec2(s.mul(0.19).sub(drift.mul(0.0011)), drift.mul(0.0026).add(up.mul(0.003)))).a.toVar();
    const toFold = facing.mul(facing).mul(roundness).mul(0.5);
    // Rays reach the edge unevenly, which frays it
    const depth = smoothstep(0, rays.add(threads).mul(FOLD_SOFTNESS).add(0.004), toFold).div(facing.add(0.16)).mul(0.88);
    const comb = wide.mul(0.38).add(rays.mul(0.4)).add(threads.mul(0.22)).toVar();
    const streak = smoothstep(0.22, 0.8, comb).toVar();

    const foot = up.sub(wide.mul(0.12)).sub(rays.mul(0.05)).toVar();
    const rise = mix(0.2, 1.05, streak.mul(streak).mul(patches.mul(0.5).add(0.5))).mul(power.mul(0.65).add(0.55)).mul(swelling.mul(0.45).add(1)).toVar();
    const edge = smoothstep(-0.02, mix(0.05, 0.16, wide), foot).toVar();
    const scattered = exp(foot.abs().mul(-9)).mul(0.16).mul(smoothstep(-BENEATH, -0.1, up));
    const body = exp(foot.max(0).div(rise).negate()).mul(edge).add(scattered).toVar();
    const pattern = mix(streak.mul(0.75).add(0.3), streak.mul(1.55), smoothstep(0.05, 0.7, foot));

    const tint = mix(
      mix(rgb(AURORA_COLORS.green), rgb(AURORA_COLORS.teal), smoothstep(0.1, 0.42, foot)),
      mix(rgb(AURORA_COLORS.indigo), rgb(AURORA_COLORS.violet), smoothstep(0.7, 1.9, foot)),
      smoothstep(0.22, 0.95, foot),
    ).toVar();
    // Nitrogen burns magenta just under the green when the display is violent
    const fringe = smoothstep(0.075, 0.01, foot).mul(edge).mul(power);
    tint.assign(mix(tint, vec3(0.62, 0.1, 0.85), fringe.mul(0.55)));

    const ends = smoothstep(0, 0.12, varying(cloth.z)).mul(smoothstep(1, 0.88, varying(cloth.z)));
    const ceiling = smoothstep(TOP, TOP * 0.55, up);
    const level = power.mul(power).mul(0.95).add(power.mul(0.24)).add(0.04).mul(swelling.mul(0.9).add(1));
    const light = body.mul(pattern).mul(depth).mul(ends).mul(ceiling).mul(waking);
    return tint.mul(light).mul(level).mul(patches.mul(1.05).add(0.2));
  })();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = SKY_ORDER.aurora;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const strength = power.mul(power).mul(0.75).add(power.mul(0.12)).mul(swelling.mul(0.8).add(1));
  let sinceLanding = Infinity;

  return {
    glow: mix(vec3(0.05, 0.42, 0.5), vec3(0.16, 0.26, 0.72), sin(drift.mul(0.11)).mul(0.5).add(0.5)).mul(max(strength, 0.004)),
    veil: power.mul(0.6),
    swell() {
      sinceLanding = 0;
    },
    update(heat, dt) {
      power.value = heat;
      if (reducedMotion) return;
      drift.value += dt * (0.55 + heat * 1.5 + swelling.value * 2);
      sinceLanding += dt;
      const target = sinceLanding < SWELL_ATTACK ? 1 : 0;
      const time = target ? SWELL_ATTACK * 0.5 : SWELL_RELEASE;
      swelling.value += (target - swelling.value) * (1 - Math.exp(-dt / time));
    },
    setQuality,
  };
}
