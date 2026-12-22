// Stars as instanced points a pixel or two wide: crisp at any resolution,
// which stars painted into a texture never are.

import * as THREE from "three/webgpu";
import { Fn, attribute, exp, max, mix, screenDPR, screenSize, sin, smoothstep, varying, vec4 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext, QualityTier } from "../part";
import { GALAXY_POLE } from "./sky-dome";
import { GLOWS, SKY_ORDER, skyMaterial, skyPosition } from "./sky-space";

const COUNT: Record<QualityTier, number> = { low: 1100, medium: 3500, high: 7000 };
const LOWEST = -0.02;
/** Share of the stars that crowd into the Milky Way. */
const BAND_SHARE = 0.6;

/** Blue-white through amber, weighted the way naked-eye stars are. */
const TINTS = [[0.68, 0.79, 1], [0.86, 0.91, 1], [1, 0.98, 0.95], [1, 0.88, 0.72], [1, 0.74, 0.5]] as const;

export interface Stars {
  setQuality(tier: QualityTier): void;
}

export function createStars({ scene, rand, quality, u }: PartContext, veil: Node<"float">): Stars {
  const place = new Float32Array(COUNT.high * 4); // direction, magnitude
  const look = new Float32Array(COUNT.high * 4); // colour, twinkle phase
  const direction = new THREE.Vector3();
  for (let i = 0; i < COUNT.high; i++) {
    const inBand = rand() < BAND_SHARE;
    do {
      const y = LOWEST + (1 - LOWEST) * rand();
      const angle = rand() * Math.PI * 2;
      const flat = Math.sqrt(1 - y * y);
      direction.set(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
    } while (inBand && rand() > Math.exp(-38 * direction.dot(GALAXY_POLE) ** 2));
    // Each magnitude down has about 2.5 times the stars, so most are barely there
    const brightness = Math.min(0.13 / Math.pow(rand() + 0.004, 0.66), 2.6);
    place.set([direction.x, direction.y, direction.z, inBand ? brightness * 0.5 : brightness], i * 4);
    const tint = TINTS[Math.floor(rand() * rand() * TINTS.length)];
    look.set([...tint, rand()], i * 4);
  }

  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4));
  geometry.setAttribute("look", new THREE.InstancedBufferAttribute(look, 4));
  geometry.instanceCount = COUNT[quality];

  const material = skyMaterial(GLOWS);
  const star = attribute<"vec4">("place", "vec4");
  const tint = attribute<"vec4">("look", "vec4");
  const corner = attribute<"vec3">("position", "vec3").xy;
  const magnitude = star.w;
  material.vertexNode = Fn(() => {
    const clip = skyPosition(star.xyz).toVar();
    const pixels = mix(1.5, 4.2, smoothstep(0.05, 2, magnitude)).mul(screenDPR);
    return vec4(clip.xy.add(corner.mul(pixels).div(screenSize).mul(clip.w)), clip.zw);
  })();
  // Air near the horizon both dims a star and makes it shimmer harder
  const thickAir = smoothstep(0.55, 0.05, star.y);
  const shimmer = sin(u.time.mul(tint.w.mul(3.5).add(1.8)).add(tint.w.mul(251))).mul(mix(0.12, 0.42, thickAir)).add(1);
  const washedOut = veil.mul(smoothstep(0.7, 0.08, magnitude)).mul(0.75).oneMinus();
  const light = varying(tint.xyz.mul(magnitude).mul(shimmer).mul(thickAir.mul(0.6).oneMinus()).mul(washedOut));
  material.emissiveNode = Fn(() => {
    const r = varying(corner).length();
    return light.mul(max(exp(r.mul(r).mul(-5)).sub(0.007), 0));
  })();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = SKY_ORDER.stars;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return {
    setQuality(tier) {
      geometry.instanceCount = COUNT[tier];
    },
  };
}
