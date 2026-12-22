// The night itself: gradient, Milky Way, and the moon. Drawn after the rest of
// the opaque world so the GPU only shades sky that is actually visible.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, dot, exp, float, max, mix, mx_fractal_noise_float, mx_noise_float, normalize, positionGeometry, saturate,
  smoothstep, texture, uv, varying, vec2, vec3, vec4,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PartContext } from "../part";
import { COLORS, MOON_DIR, hazeColor } from "../shared";
import { COVERS, SKY_ORDER, bake, dither, skyMaterial, skyPosition } from "./sky-space";

/** After every other opaque object. */
const DOME_ORDER = 100;

/** Pole of the galaxy: puts the band diagonally across the sky down the pipe. */
export const GALAXY_POLE = new THREE.Vector3(0.74, 0.5, 0.45).normalize();
/** Looking straight at the bright core. */
const GALAXY_CORE = new THREE.Vector3(-0.5, 0.62, -0.6);

const MOON_RADIUS = 0.0135; // radians; about three times life size
const MOON_HALO = 0.26;
const FACE_MARGIN = 1.1; // spare texture round the baked disc

const vector = (v: THREE.Vector3) => vec3(v.x, v.y, v.z);

/** Star clouds and dust on an octahedral map, so no pole pinches and no edge shows. */
function bakeMilkyWay(renderer: THREE.WebGPURenderer, size: number): THREE.RenderTarget {
  const node = Fn(() => {
    const p = uv().mul(2).sub(1).toVar();
    const y = float(1).sub(p.x.abs()).sub(p.y.abs()).toVar();
    const d = normalize(vec3(p.x, y, p.y)).toVar();
    const wander = mx_noise_float(d.mul(2.3)).mul(0.07);
    const off = dot(d, vector(GALAXY_POLE)).add(wander).toVar();
    const core = smoothstep(-0.2, 1, dot(d, vector(GALAXY_CORE).normalize())).toVar();
    const clouds = mx_fractal_noise_float(d.mul(9), 6).mul(0.5).add(0.5).toVar();
    const dust = mx_fractal_noise_float(d.mul(13).add(7.7), 6).toVar();
    const band = exp(off.mul(off).mul(-42)).mul(clouds.mul(1.3).sub(0.1).max(0)).toVar();
    const lane = exp(off.add(0.02).mul(off.add(0.02)).mul(-260)).mul(smoothstep(-0.25, 0.3, dust)).mul(0.85);
    const glow = band.mul(lane.oneMinus()).mul(core.mul(0.85).add(0.25));
    return vec4(mix(vec3(0.4, 0.52, 1), vec3(0.66, 0.68, 1), core.mul(band)).mul(glow), 1);
  })();
  return bake(renderer, size, size, node, { minFilter: THREE.LinearFilter });
}

/** Maria, relief, and phase. Baked, because the halo's quad is a hundred times the size of the disc. */
function bakeMoonFace(renderer: THREE.WebGPURenderer): THREE.RenderTarget {
  const node = Fn(() => {
    const q = uv().mul(2).sub(1).mul(FACE_MARGIN).toVar();
    const face = vec3(q.x, q.y, float(1).sub(q.dot(q)).max(0).sqrt()).toVar();
    const maria = smoothstep(-0.05, 0.5, mx_fractal_noise_float(face.mul(1.3).add(3.1), 4)).mul(0.62);
    const relief = mx_fractal_noise_float(face.mul(5), 3).mul(0.14);
    const phase = smoothstep(-0.12, 0.5, face.dot(vec3(-0.62, 0.34, 0.7)));
    return vec4(vec3(1, 0.96, 0.9).mul(float(1.02).sub(maria).add(relief)).mul(phase).mul(0.95).add(0.012), 1);
  })();
  return bake(renderer, 256, 256, node, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
}

/** `glow` is the aurora's light; `veil` (0..1) is how far it washes out the faint things. */
export function createDome({ scene, renderer, quality, u }: PartContext, glow: Node<"vec3">, veil: Node<"float">): void {
  const milkyWay = bakeMilkyWay(renderer, quality === "low" ? 512 : 1024);
  const moonFace = bakeMoonFace(renderer);

  const domeMaterial = skyMaterial();
  domeMaterial.vertexNode = skyPosition(positionGeometry);
  domeMaterial.colorNode = Fn(() => {
    const d = normalize(varying(positionGeometry)).toVar();
    const up = saturate(d.y).toVar();
    const sky = new THREE.Color(COLORS.sky);
    const zenith = vec3(sky.r, sky.g, sky.b).mul(vec3(0.42, 0.42, 0.6));
    const middle = vec3(sky.r, sky.g, sky.b).mul(vec3(1.15, 1.25, 1.7));
    const base = mix(mix(hazeColor(u), middle, smoothstep(0, 0.3, up)), zenith, smoothstep(0.2, 0.95, up)).toVar();

    // Fold the upper hemisphere onto the square; below the horizon there is only haze
    const folded = vec2(d.x, d.z).div(d.x.abs().add(up).add(d.z.abs())).mul(0.5).add(0.5);
    const stars = texture(milkyWay.texture, folded).rgb.mul(0.026).mul(smoothstep(0.06, 0.45, up)).mul(veil.oneMinus());
    const ahead = saturate(d.z.negate().mul(0.6).add(0.4));
    const lift = glow.mul(ahead).mul(mix(0.1, 0.022, smoothstep(0, 0.8, up))).mul(smoothstep(0, 0.07, d.y));
    return vec4(base.add(stars).add(lift).add(dither()), 1);
  })();
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), domeMaterial);
  dome.renderOrder = DOME_ORDER;
  dome.frustumCulled = false;
  scene.add(dome);

  const moonMaterial = skyMaterial(COVERS);
  const corner = attribute<"vec3">("position", "vec3").xy;
  const right = new THREE.Vector3(0, 1, 0).cross(MOON_DIR).normalize();
  const above = MOON_DIR.clone().cross(right);
  moonMaterial.vertexNode = skyPosition(
    normalize(vector(MOON_DIR).add(vector(right).mul(corner.x.mul(MOON_HALO))).add(vector(above).mul(corner.y.mul(MOON_HALO)))),
  );
  const p = varying(corner).mul(MOON_HALO);
  const q = p.div(MOON_RADIUS);
  const disc = smoothstep(1.04, 0.96, q.length());
  moonMaterial.colorNode = vec4(0, 0, 0, disc);
  moonMaterial.emissiveNode = Fn(() => {
    const r = p.length().toVar();
    const surface = texture(moonFace.texture, q.div(FACE_MARGIN).mul(0.5).add(0.5)).rgb;
    const edge = smoothstep(MOON_HALO, MOON_HALO * 0.3, r);
    const corona = exp(r.mul(-60)).mul(0.2).add(exp(r.mul(-17)).mul(0.055)).mul(edge);
    const halo = vec3(0.55, 0.68, 1).mul(corona).mul(disc.oneMinus());
    return max(surface.mul(disc).add(halo).add(dither().mul(edge)), 0);
  })();
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), moonMaterial);
  moon.renderOrder = SKY_ORDER.moon;
  moon.frustumCulled = false;
  scene.add(moon);
}
