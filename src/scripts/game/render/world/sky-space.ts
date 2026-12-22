// Shared ground for everything painted on the sky: directions, colours, and
// textures the GPU bakes once at boot. The sky is infinitely far away, so its
// meshes are directions rather than places and only the camera's rotation
// moves them.

import * as THREE from "three/webgpu";
import {
  Fn, cameraFar, cameraProjectionMatrix, cameraViewMatrix, dot, float, fract, screenCoordinate, sin, vec2, vec3, vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";

/** Painter's order inside the transparent queue; everything else in the world draws at 0 and up. */
export const SKY_ORDER = { stars: -40, moon: -35, aurora: -30, mountains: -20 } as const;

export const AURORA_COLORS = {
  green: [0.05, 0.92, 0.52],
  teal: [0.05, 0.62, 0.78],
  indigo: [0.2, 0.2, 0.98],
  violet: [0.5, 0.12, 0.92],
} as const satisfies Record<string, readonly [number, number, number]>;

/** Clip position of a direction, just inside the far plane. */
export const skyPosition = (dir: Node<"vec3">): Node<"vec4"> => {
  const turned = cameraViewMatrix.mul(vec4(dir.mul(cameraFar.mul(0.9)), 0)).xyz;
  return cameraProjectionMatrix.mul(vec4(turned, 1));
};

/**
 * Unlit and out of the fog. Built on a lit type because only those have an
 * emissive input, which is what feeds the stage's bloom.
 */
export const skyMaterial = (options: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertNodeMaterial =>
  new THREE.MeshLambertNodeMaterial({ lights: false, fog: false, depthWrite: false, side: THREE.DoubleSide, ...options });

/** Adds light to what is already drawn. */
export const GLOWS: THREE.MeshLambertMaterialParameters = { color: 0x000000, transparent: true, blending: THREE.AdditiveBlending };

/** Colour already multiplied by coverage: light and cover in one draw. */
export const COVERS: THREE.MeshLambertMaterialParameters = {
  transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
};

/** Half a display step of noise, so long dark gradients never band. */
export const dither = Fn(() => {
  const n = fract(sin(dot(screenCoordinate, vec2(12.9898, 78.233))).mul(43758.5453));
  return n.sub(0.5).mul(1 / 1800);
});

/** Pseudo-random gradient in [-1, 1]² for a lattice point. */
const gradient = Fn(([p]: [Node<"vec2">]) => {
  const q = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973))).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.xx.add(q.yz).mul(q.zy)).mul(2).sub(1);
});

/** Gradient noise with its analytic slope: (value, d/dx, d/dy). */
export const noiseWithSlope = Fn(([p]: [Node<"vec2">]) => {
  const i = p.floor().toVar();
  const f = p.fract().toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const du = f.mul(f).mul(30).mul(f.mul(f.sub(2)).add(1)).toVar();
  const ga = gradient(i).toVar();
  const gb = gradient(i.add(vec2(1, 0))).toVar();
  const gc = gradient(i.add(vec2(0, 1))).toVar();
  const gd = gradient(i.add(vec2(1, 1))).toVar();
  const va = dot(ga, f).toVar();
  const vb = dot(gb, f.sub(vec2(1, 0))).toVar();
  const vc = dot(gc, f.sub(vec2(0, 1))).toVar();
  const vd = dot(gd, f.sub(vec2(1, 1))).toVar();
  const twist = va.sub(vb).sub(vc).add(vd).toVar();
  const value = va.add(u.x.mul(vb.sub(va))).add(u.y.mul(vc.sub(va))).add(u.x.mul(u.y).mul(twist));
  const slope = ga
    .add(gb.sub(ga).mul(u.x))
    .add(gc.sub(ga).mul(u.y))
    .add(ga.sub(gb).sub(gc).add(gd).mul(u.x.mul(u.y)))
    .add(du.mul(u.yx.mul(twist).add(vec2(vb, vc)).sub(va)));
  return vec3(value, slope);
});

/** Draws `node` over a fresh target once. The caller owns, and disposes, the target. */
export function bake(
  renderer: THREE.WebGPURenderer,
  width: number,
  height: number,
  node: Node<"vec4">,
  options: THREE.RenderTargetOptions,
): THREE.RenderTarget {
  const target = new THREE.RenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false, ...options });
  const material = new THREE.NodeMaterial();
  material.fragmentNode = node;
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  new THREE.QuadMesh(material).render(renderer);
  renderer.setRenderTarget(previous);
  material.dispose();
  return target;
}

export const rgb = (c: readonly [number, number, number]) => vec3(float(c[0]), float(c[1]), float(c[2]));
