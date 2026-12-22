// What the rider is made of. Every surface shares one rim light, so the
// silhouette holds against both floodlit snow and night sky.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, color, faceDirection, float, fract, fwidth, length, mix, mx_noise_float, normalLocal, normalView,
  normalWorld, positionGeometry, positionLocal, positionView, positionViewDirection, positionWorld, reflectVector,
  sin, smoothstep, step, uniform, uv, vec2, vec3,
} from "three/tsl";
import type { Node, UniformNode } from "three/webgpu";
import { COLORS, type SharedUniforms } from "../shared";
import { DYE } from "./wardrobe";

// Absolute, because cloth pinched in a joint can turn its normal away while still in view,
// and must not light up as if it were an outline
const facing = normalView.dot(positionViewDirection).abs().clamp(0, 1);
const fresnel = facing.oneMinus();

/** Cool light from above and behind, as if the whole sky were a bounce card. */
const rim = (strength: number) =>
  mix(color(COLORS.accentLight), color(COLORS.snow), 0.45)
    .mul(fresnel.pow(2.4))
    .mul(normalWorld.y.mul(0.5).add(0.62))
    .mul(strength);

/** Tilt the normal by a height in metres, given its change to the next pixel each way (Mikkelsen 2010). */
const relief = Fn(([across, down]: [Node<"float">, Node<"float">]) => {
  const dx = positionView.dFdx();
  const dy = positionView.dFdy();
  const r1 = dy.cross(normalView);
  const r2 = normalView.cross(dx);
  const det = dx.dot(r1).mul(faceDirection);
  const slope = r1.mul(across).add(r2.mul(down)).mul(det.sign());
  return det.abs().mul(normalView).sub(slope).normalize();
});

/** Zero at every whole turn, one at every half. */
const triangle = (turns: Node<"float">) => fract(turns).mul(2).sub(1).abs().oneMinus();

/** A thigh in rig space, for the jacket to lie on. */
export interface Lap {
  hip: UniformNode<"vec3", THREE.Vector3>;
  /** Toward the knee. */
  down: UniformNode<"vec3", THREE.Vector3>;
  /** The side a jacket rests on: the front when standing, the top when crouched. */
  top: UniformNode<"vec3", THREE.Vector3>;
}

const createLap = (): Lap => ({
  hip: uniform(new THREE.Vector3()), down: uniform(new THREE.Vector3(0, -1, 0)), top: uniform(new THREE.Vector3(0, 0, 1)),
});

/** How far cloth at `at` must rise to clear a thigh, trousers and all. */
const lift = ({ hip, down, top }: Lap, at: Node<"vec3">) => {
  const d = at.sub(hip);
  const along = d.dot(down);
  const height = d.dot(top);
  // Tapers toward the knee, and is round behind the hip
  const radius = along.max(0).mul(-0.07).add(0.142);
  const aside2 = d.dot(d).sub(along.mul(along)).sub(height.mul(height));
  const over = radius.mul(radius).sub(along.min(0).pow2()).sub(aside2).max(0).sqrt();
  return top.mul(over.sub(height).max(0).mul(smoothstep(0, 0.05, over)));
};

export interface ClothMaterial {
  material: THREE.MeshStandardNodeMaterial;
  laps: { L: Lap; R: Lap };
}

export function createClothMaterial(u: SharedUniforms, detailed: boolean): ClothMaterial {
  const mat = new THREE.MeshStandardNodeMaterial();
  const dye = attribute<"vec4">("dye", "vec4");
  const trim = attribute<"vec3">("trim", "vec3");
  const cloth = attribute<"vec4">("cloth", "vec4");
  const seam = cloth.x;
  const light = cloth.y;
  const loose = cloth.z;
  const roughness = cloth.w;
  const sewn = attribute<"vec4">("sewn", "vec4");
  const blur = fwidth(seam).max(0.0006);

  const panel = mix(dye.xyz, trim, smoothstep(blur.negate(), blur, seam));
  // A sewn groove along every panel line, fading before it can shimmer
  const line = (d: Node<"float">, w: Node<"float">) => smoothstep(0.005, 0.002, d.abs()).mul(smoothstep(0.006, 0.002, w));
  const groove = line(seam, blur).max(line(sewn.z, fwidth(sewn.z))).max(line(sewn.w, fwidth(sewn.w)));
  // Pinched creases: sharp along the top, broad between. Far finer than the mesh, so they live here
  const fold = sewn.x.add(mx_noise_float(positionGeometry.mul(9)).mul(0.55));
  const ridge = (turns: Node<"float">) => triangle(turns).pow(2.2);
  const pinch = ridge(fold);
  const crease = sewn.y.mul(smoothstep(0.5, 0.2, fwidth(fold)));
  const valley = mix(1, pinch.mul(0.5).add(0.62), crease);
  const wear = mx_noise_float(positionGeometry.mul(9)).mul(0.07).add(1);
  // Fibres catch light at grazing angles
  const fuzz = fresnel.pow(2).mul(roughness).mul(0.35).add(1);
  mat.colorNode = panel.mul(wear).mul(fuzz).mul(groove.mul(0.55).oneMinus()).mul(light.mul(0.5).add(0.5)).mul(valley);
  mat.aoNode = light;
  mat.roughnessNode = roughness;
  mat.metalnessNode = float(0);
  // Partly dyed by the cloth, or the pale rim would bleach yellow to cream
  mat.emissiveNode = rim(0.85).mul(mix(vec3(1), panel.mul(1.8), 0.6)).mul(light);
  if (detailed) {
    const fabric = smoothstep(0.55, 0.75, roughness);
    const crinkle = mx_noise_float(positionGeometry.mul(vec3(34, 22, 34))).mul(0.0022);
    const flat = crinkle.mul(fabric);
    // Step along the smooth fold line and not the sharp height, whose pixel derivatives come in 2x2 blocks
    const height = crease.mul(0.007);
    mat.normalNode = relief(
      flat.dFdx().add(ridge(fold.add(fold.dFdx())).sub(pinch).mul(height)),
      flat.dFdy().add(ridge(fold.add(fold.dFdy())).sub(pinch).mul(height)),
    );
  }

  // Loose cloth chatters at speed
  const wave = sin(positionGeometry.dot(vec3(31, 43, 27)).sub(u.time.mul(34)))
    .mul(sin(positionGeometry.dot(vec3(-17, 25, 38)).sub(u.time.mul(23))));
  const flutter = normalLocal.mul(wave.mul(loose).mul(u.speed.mul(0.011).add(0.001)));

  // Skinning alone would let a raised thigh through the front of the jacket
  const laps = { L: createLap(), R: createLap() };
  const raised = lift(laps.L, positionLocal).add(lift(laps.R, positionLocal)).mul(dye.w);
  mat.positionNode = positionLocal.add(flutter).add(raised);
  return { material: mat, laps };
}

/** Mirrored lens: a small painted sky, bent by the reflection and tinted by a thin film. */
export function createLensMaterial(u: SharedUniforms): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x05060d, roughness: 0.12, metalness: 0 });
  const r = reflectVector;
  const teal = color(0x3fe0c0);
  const violet = color(0x9b5cf6);
  const film = mix(color(COLORS.accent), violet, smoothstep(0.25, 0.8, fresnel));
  const curtain = sin(r.x.mul(5).add(r.y.mul(3)).add(u.time.mul(0.25))).mul(0.5).add(0.5);
  const aurora = mix(violet, teal, curtain).mul(smoothstep(0.02, 0.3, r.y)).mul(smoothstep(0.95, 0.4, r.y));
  const horizon = smoothstep(0.1, 0, r.y.abs()).mul(0.5);
  const snow = smoothstep(0, -0.35, r.y).mul(0.22);
  mat.emissiveNode = film.mul(0.34)
    .add(aurora.mul(u.heat.mul(0.55).add(0.4)))
    .add(color(COLORS.snow).mul(horizon.add(snow)))
    .add(film.mul(fresnel.pow(4)).mul(0.8));
  return mat;
}

const ink = color(DYE.ink);
const indigo = color(COLORS.accent);
const pale = color(COLORS.snow);

/** Ridge line `i` of the topsheet's mountain range, across the board at `x`. */
const ridge = (x: Node<"float">, i: number) =>
  sin(x.mul(7 + i * 1.7).add(i * 2.3)).mul(0.3).add(sin(x.mul(17 - i * 2).add(i)).mul(0.12)).add(0.62 - i * 0.42);

export function createBoardMaterial(): { material: THREE.MeshStandardNodeMaterial; bend: UniformNode<"float", number> } {
  const bend = uniform(0);
  const mat = new THREE.MeshStandardNodeMaterial();
  const face = attribute<"float">("face", "float");
  const at = vec2(positionGeometry.x, positionGeometry.z.div(0.148));

  // Topsheet: a mountain range at night, one ridge behind another
  let top: Node<"vec3"> = mix(color(DYE.indigo), color(0xb9c0ff), smoothstep(0.2, 1.1, at.y));
  const shades = [0x4a4bd0, 0x2c2d86, 0x191b4a, DYE.rubber];
  shades.forEach((shade, i) => {
    const d = ridge(at.x, i).sub(at.y);
    const w = fwidth(d).max(0.004);
    top = mix(top, color(shade), smoothstep(w.negate(), w, d));
    top = mix(top, pale, smoothstep(w.add(0.018), 0.01, d.abs()).mul(0.55 - i * 0.12));
  });

  // Base: rings opening toward the nose, bold enough to read from the far deck
  const d = length(vec2(positionGeometry.x.add(0.3), positionGeometry.z));
  const band = sin(d.sub(0.02).mul(46));
  const soft = fwidth(band).max(0.02);
  const rings = mix(indigo, ink, smoothstep(soft.negate(), soft, band));
  const base = mix(rings, pale, step(d, 0.085));

  const side = mix(color(DYE.indigoDeep), color(DYE.steel), step(1.5, face));
  mat.colorNode = mix(mix(top, side, step(0.5, face)), base, step(2.5, face));
  const steel = step(1.5, face).mul(step(face, 2.5));
  mat.roughnessNode = mix(float(0.36), float(0.24), steel);
  mat.metalnessNode = steel.mul(0.5);
  mat.emissiveNode = mat.colorNode.mul(0.12).add(rim(0.22));
  mat.positionNode = positionLocal.add(vec3(0, bend.mul(0.5).mul(positionLocal.x.mul(positionLocal.x)), 0));
  return { material: mat, bend };
}

export function createScarfMaterial(): THREE.MeshStandardNodeMaterial {
  const mat = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  const knit = sin(uv().x.mul(70)).mul(0.12).add(0.94);
  const stripe = step(0.8, uv().y).mul(step(uv().y, 0.88));
  mat.colorNode = mix(color(DYE.indigo), pale, stripe).mul(knit);
  mat.emissiveNode = color(DYE.indigo).mul(0.16).add(rim(0.4));
  return mat;
}

export interface GhostMaterial {
  glow: THREE.MeshBasicNodeMaterial;
  /** Fills depth first, so only the ghost's outer surface shows. */
  depth: THREE.MeshBasicNodeMaterial;
  fade: UniformNode<"float", number>;
}

/** Bright enough to hold against the night sky after the stage's exposure. */
const GHOST_GLOW = 1.9;

/** The personal best: a hologram, all edge and no substance. */
export function createGhostMaterial(u: SharedUniforms): GhostMaterial {
  const fade = uniform(1);
  const glow = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  // Scan lines dissolve before they get thin enough to shimmer
  const line = positionWorld.y.mul(150).sub(u.time.mul(3));
  const lines = smoothstep(-0.2, 0.9, sin(line)).mul(smoothstep(2.2, 0.8, fwidth(positionWorld.y).mul(150)));
  const drift = mx_noise_float(positionWorld.mul(5).add(vec3(0, u.time.mul(-0.5), 0))).mul(0.5).add(0.5);
  const edge = fresnel.pow(1.7);
  glow.colorNode = mix(color(COLORS.accent), color(0xb4baff), edge).mul(lines.mul(0.25).add(1)).mul(GHOST_GLOW);
  glow.opacityNode = edge.mul(0.7).add(0.3).mul(lines.mul(0.2).add(0.8)).mul(drift.mul(0.4).add(0.75)).clamp(0, 1).mul(fade);
  const depth = new THREE.MeshBasicNodeMaterial({
    transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  return { glow, depth, fade };
}
