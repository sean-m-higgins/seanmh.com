// A small kit for building venue objects out of merged primitives, so that
// each kind of object is one geometry and one draw call.

import * as THREE from "three/webgpu";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export interface Finish {
  color: THREE.ColorRepresentation;
  /** Brightness as a light source; 0 for ordinary surfaces. */
  glow?: number;
}

/** Gives every vertex the same colour, with its glow in the fourth channel. */
export function finish(geometry: THREE.BufferGeometry, { color, glow = 0 }: Finish): THREE.BufferGeometry {
  const { r, g, b } = new THREE.Color(color);
  const count = geometry.getAttribute("position").count;
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) data.set([r, g, b, glow], i * 4);
  geometry.setAttribute("finish", new THREE.BufferAttribute(data, 4));
  return geometry;
}

export function box(
  size: readonly [number, number, number], at: readonly [number, number, number], look: Finish,
): THREE.BufferGeometry {
  return finish(new THREE.BoxGeometry(...size).translate(...at), look);
}

const UP = new THREE.Vector3(0, 1, 0);

/** A round bar between two points. */
export function strut(a: THREE.Vector3, b: THREE.Vector3, radius: number, look: Finish, sides = 5): THREE.BufferGeometry {
  const along = b.clone().sub(a);
  const bar = new THREE.CylinderGeometry(radius, radius, along.length(), sides, 1, true);
  bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, along.clone().normalize()));
  return finish(bar.translate(...a.clone().addScaledVector(along, 0.5).toArray()), look);
}

/** Four-legged lattice tower with cross bracing. */
export function lattice(
  base: number, top: number, height: number, bays: number, radius: number, look: Finish,
): THREE.BufferGeometry[] {
  const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const corner = (level: number, i: number) => {
    const half = THREE.MathUtils.lerp(base, top, level / bays) / 2;
    const [x, z] = CORNERS[i % 4]!;
    return new THREE.Vector3(x * half, (height * level) / bays, z * half);
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push(strut(corner(0, i), corner(bays, i), radius, look));
    for (let bay = 0; bay < bays; bay++) {
      const flip = (bay + i) % 2;
      parts.push(strut(corner(bay, i + flip), corner(bay + 1, i + 1 - flip), radius * 0.55, look, 3));
      parts.push(strut(corner(bay + 1, i), corner(bay + 1, i + 1), radius * 0.55, look, 3));
    }
  }
  return parts;
}

/** Joins parts and frees them. All must be indexed. */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
