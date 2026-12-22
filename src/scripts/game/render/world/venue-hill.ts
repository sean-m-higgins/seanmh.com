// How scenery stands on the hill. Everything repeats over one span, so an
// object that passes the camera comes back at the far end, hidden by the haze
// and the crest, and every gap between objects survives the trip.

import * as THREE from "three/webgpu";
import { Fn, float, mod, normalLocal, smoothstep, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import { FLOOD_SPACING, Z_FAR, Z_NEAR, type SharedUniforms } from "../shared";
import { PERIOD, crestDrop, deckHeight } from "./snow-profile";

/** Whole numbers of snow periods and of pylon gaps, and at least the visible hill. */
export const HILL_SPAN = Math.ceil((Z_NEAR - Z_FAR) / PERIOD) * PERIOD;
export const PYLON_PAIRS = HILL_SPAN / FLOOD_SPACING;

/** World z, wrapped, of something `localZ` along the hill. */
export const hillZ = (u: SharedUniforms, localZ: Node<"float">): Node<"float"> =>
  float(Z_NEAR).sub(mod(float(Z_NEAR).sub(localZ.add(u.dist)), HILL_SPAN));

/** 0..1 size, so nothing appears or vanishes in one frame at either end of the span. */
export const presence = (z: Node<"float">): Node<"float"> =>
  smoothstep(Z_NEAR, Z_NEAR - 4, z).mul(smoothstep(Z_NEAR - HILL_SPAN, Z_NEAR - HILL_SPAN + 40, z));

/** World position of a vertex of an instance placed at (x, y, localZ, turn), turning its normal to match. */
export const standOnHill = (u: SharedUniforms, place: Node<"vec4">, local: Node<"vec3">): Node<"vec3"> =>
  Fn(() => {
    const z = hillZ(u, place.z).toVar();
    const c = place.w.cos().toVar();
    const s = place.w.sin().toVar();
    const turn = (v: Node<"vec3">) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    normalLocal.assign(turn(normalLocal));
    return turn(local).mul(presence(z)).add(vec3(place.x, place.y.add(crestDrop(z)), z));
  })();

export interface Spot {
  x: number;
  localZ: number;
  /** Radians about the vertical. */
  turn: number;
}

/** Packs spots into the `place` attribute, standing each on the snow. */
export function placeAttribute(spots: readonly Spot[]): THREE.InstancedBufferAttribute {
  const data = new Float32Array(spots.length * 4);
  spots.forEach(({ x, localZ, turn }, i) => data.set([x, deckHeight(x, localZ), localZ, turn], i * 4));
  return new THREE.InstancedBufferAttribute(data, 4);
}

/** A copy of `source` drawn `count` times. The source's own attributes are shared, not cloned. */
export function instancedFrom(source: THREE.BufferGeometry, count: number): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(source.index);
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = count;
  return geometry;
}

/** Adds a mesh the GPU places, which three's own culling would get wrong. */
export function addPlaced(scene: THREE.Scene, geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}
