// Floodlit mist lying in the pipe where it runs out of sight. The hill's own
// haze is dark, so fading to it alone leaves a black hole at the vanishing
// point; this is the lit air that would really be there.
//
// The snow fades into it, and one card stands across the far end showing the
// same function of position, so where the two meet there is nothing to see.

import * as THREE from "three/webgpu";
import { exp, positionWorld, smoothstep, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import { floodLevel, type SharedUniforms } from "../shared";

const STARTS = 70; // metres downhill
const CARD = 186; // just short of the crest
const HALF_WIDTH = 17;
const FLOOR = -8;
const CEILING = 15;

/** 0..1 at the fragment being shaded. */
export const mistAmount = (): Node<"float"> =>
  smoothstep(STARTS, CARD, positionWorld.z.negate())
    .mul(exp(positionWorld.x.div(HALF_WIDTH).pow2().negate()))
    .mul(smoothstep(3, CEILING, positionWorld.y).oneMinus());

export const mistColor = (u: SharedUniforms): Node<"vec3"> => vec3(0.2, 0.31, 0.62).mul(floodLevel(u));

export function createMist(u: SharedUniforms): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicNodeMaterial> {
  const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.colorNode = mistColor(u);
  mat.opacityNode = mistAmount();
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(HALF_WIDTH * 6, CEILING - FLOOR), mat);
  mesh.position.set(0, (CEILING + FLOOR) / 2, -CARD);
  return mesh;
}
