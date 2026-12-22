// The coping: a lit indigo line along both lips. The snow around it needs the
// same brightness to catch its spill, so the glow is a function both share.

import * as THREE from "three/webgpu";
import {
  abs, cameraPosition, clamp, color, float, log, max, mix, normalLocal, normalView, positionLocal,
  positionViewDirection, positionWorld, smoothstep, varying, vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { LIP_X, LIP_Y } from "../../sim/pipe";
import type { PartContext } from "../part";
import { COLORS, Z_FAR, Z_NEAR, type SharedUniforms } from "../shared";
import { crestDrop } from "./snow-profile";

const RADIUS = 0.05;
const SEAT = 0.02; // set into the curve of the lip
const SIDES = 8;
/** Rows close enough together for the tube to widen smoothly with distance. */
const ROWS = [Z_NEAR, 0, -50, -120, -190, -210, -230, -260, Z_FAR];
/** Half a pixel or so: thinner than this and a distant line crawls instead of fading. */
const MIN_ANGULAR_RADIUS = 0.0007;
const PULSE_SPEED = 75; // m/s
const FLASH_DECAY = 6; // how fast shared.ts decays u.flash, 1/s

/** Brightness of the coping at a world z: heat, plus the wave a clean landing sends down the pipe. */
export function copingGlow(u: SharedUniforms, z: Node<"float">, reducedMotion: boolean): Node<"float"> {
  const steady = mix(0.55, 1.25, u.heat);
  if (reducedMotion) return steady;
  const front = log(max(u.flash, 1e-4)).mul(-PULSE_SPEED / FLASH_DECAY);
  const behind = front.sub(abs(z));
  const wave = smoothstep(-2, 0, behind).mul(clamp(behind.div(-9), -20, 0).exp());
  return steady.add(wave.mul(smoothstep(0.0005, 0.02, u.flash)).mul(2.2));
}

function createLipLines(): THREE.BufferGeometry {
  const position: number[] = [];
  const outward: number[] = [];
  const index: number[] = [];
  for (const side of [-1, 1]) {
    const first = position.length / 3;
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * Math.PI * 2;
      ROWS.forEach((z, r) => {
        position.push(side * (LIP_X + SEAT), LIP_Y + SEAT, z);
        outward.push(Math.cos(a), Math.sin(a), 0);
        if (!i || !r) return;
        const v = first + i * ROWS.length + r;
        const before = v - ROWS.length;
        index.push(before - 1, before, v - 1, v - 1, before, v);
      });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(outward, 3));
  geo.setIndex(index);
  return geo;
}

export function createCoping({ u, reducedMotion }: PartContext): THREE.Mesh<THREE.BufferGeometry, THREE.Material> {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x000000 });
  mat.lights = false;
  const reach = positionLocal.distance(cameraPosition).mul(MIN_ANGULAR_RADIUS);
  const radius = max(reach, RADIUS).toVar();
  mat.positionNode = positionLocal.add(normalLocal.mul(radius)).add(vec3(0, crestDrop(positionLocal.z), 0));

  // White-hot along the middle, saturated at the rim, like a lit tube
  const facing = normalView.dot(positionViewDirection).clamp();
  const core = mix(color(COLORS.accent), vec3(0.8, 0.82, 1), facing.pow(5).mul(0.7));
  const thinned = varying(float(RADIUS).div(radius));
  const haze = smoothstep(60, -Z_FAR, positionWorld.z.negate()).oneMinus();
  mat.emissiveNode = core.mul(copingGlow(u, positionWorld.z, reducedMotion)).mul(thinned).mul(haze).mul(2);

  const mesh = new THREE.Mesh(createLipLines(), mat);
  mesh.frustumCulled = false;
  return mesh;
}
