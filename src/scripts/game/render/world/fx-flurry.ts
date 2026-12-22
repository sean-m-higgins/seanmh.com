// Falling snow. Every flake lives at a fixed place in a box of air that
// repeats in all directions; the shader slides the pattern down, sideways, and
// back with the hill, and shows whichever copy is nearest the camera.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, cameraPosition, cameraWorldMatrix, exp, float, fract, max, mix, positionGeometry, sin, smoothstep,
  varying, vec3, vec4,
} from "three/tsl";
import type { PartContext, QualityTier } from "../part";
import { airborneLight, streakedCorner } from "./fx-airborne";
import { downhillSpeed } from "../../sim/simulation";

const COUNT: Record<QualityTier, number> = { low: 700, medium: 1700, high: 3000 };
const BOX = [34, 20, 40] as const;
const LEAD = 17; // metres ahead of the lens the box is centred on
const FALL = 1.3; // m/s
const DRIFT = 0.55;
const SHUTTER = 1 / 55; // seconds of motion each flake smears over
const FOCUS = 3.5; // metres; anything nearer goes soft
/** Under this many radians across, a flake keeps its size on screen and dims instead. */
const MIN_ANGLE = 0.0011;

export interface Flurry {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  setQuality(tier: QualityTier): void;
}

export function createFlurry({ u, rand, quality }: PartContext): Flurry {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 2, 1, 3]);
  const seeds = Float32Array.from({ length: COUNT.high * 4 }, rand);
  geo.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 4));

  const box = vec3(...BOX);
  const seed = attribute<"vec4">("seed", "vec4");
  const corner = varying(positionGeometry.xy);
  const strength = varying(float(0), "vFlakeStrength");
  const light = varying(vec3(0), "vFlakeLight");

  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  mat.positionNode = Fn(() => {
    const sway = sin(u.time.mul(seed.w.mul(1.2).add(0.5)).add(seed.w.mul(40)));
    const fall = seed.w.mul(0.7).add(0.65).mul(FALL);
    const drifted = seed.xyz.mul(box).add(vec3(
      u.time.mul(DRIFT).add(sway.mul(0.35)),
      u.time.mul(fall).negate(),
      u.dist.add(sway.mul(0.2))
    ));
    const ahead = cameraWorldMatrix.mul(vec4(0, 0, -LEAD, 0)).xyz;
    const centre = cameraPosition.add(ahead);
    const cell = fract(drifted.sub(centre).div(box)).sub(0.5).toVar();
    const p = centre.add(cell.mul(box)).toVar();

    const away = p.distance(cameraPosition).toVar();
    const own = mix(0.009, 0.022, seed.w.mul(seed.x.add(seed.y).mul(0.5)));
    // Out-of-focus flakes swell and thin; distant ones stop shrinking and dim
    const blur = max(float(FOCUS).div(away).sub(1), 0).mul(0.014);
    const size = max(own.add(blur), away.mul(MIN_ANGLE)).toVar();
    const downhill = mix(downhillSpeed(0), downhillSpeed(1), u.speed);
    const travel = vec3(DRIFT, fall.negate(), downhill).mul(SHUTTER);
    const { offset, streak } = streakedCorner(p, travel, positionGeometry.xy, size);

    const edge = smoothstep(0.36, 0.5, max(max(cell.x.abs(), cell.y.abs()), cell.z.abs())).oneMinus();
    const spread = own.div(size);
    const thinned = spread.mul(spread).mul(0.75).add(spread.mul(0.25)).div(streak.sqrt());
    strength.assign(thinned.mul(edge).mul(smoothstep(0.5, 1.6, away)));
    light.assign(airborneLight(u, p, false));
    return p.add(offset);
  })();
  mat.colorNode = light;
  mat.opacityNode = exp(corner.dot(corner).mul(-3.2)).sub(0.04).max(0).mul(strength);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const setQuality = (tier: QualityTier) => (geo.instanceCount = COUNT[tier]);
  setQuality(quality);
  return { mesh, setQuality };
}
