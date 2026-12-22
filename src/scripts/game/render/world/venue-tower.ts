// The judges' tower: a warm, lit cabin on scaffolding, and the one homely
// thing on the mountain. It comes up out of the haze once per span.

import type { PartContext } from "../part";
import * as THREE from "three/webgpu";
import { box, finish, lattice, merge, strut } from "./venue-build";
import { addPlaced, instancedFrom, placeAttribute, type Spot } from "./venue-hill";
import { venueMaterial } from "./venue-material";

const WARM = 0xffb469;
const TIMBER = { color: 0x3a2c24 } as const;
const SNOW = { color: 0xb9c6dc } as const;
const STEEL = { color: 0x39404f } as const;
const FLOOR = 3.6;

export const towerSpot: Spot = { x: 18.4, localZ: 60, turn: -1.1 };

/** Its windows face +z. */
function towerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-2.4, 2.4]) parts.push(...lattice(1.5, 1.5, FLOOR, 2, 0.06, STEEL).map((bar) => bar.translate(x, 0, 0)));
  parts.push(box([7.2, 0.25, 4], [0, FLOOR, 0], TIMBER));
  parts.push(box([6.2, 1.05, 2.8], [0, FLOOR + 0.6, -0.3], TIMBER));
  parts.push(box([6.2, 0.5, 2.8], [0, FLOOR + 2.55, -0.3], TIMBER));
  parts.push(box([5.9, 1.3, 2.5], [0, FLOOR + 1.7, -0.32], { color: WARM, glow: 0.75 }));
  for (let x = -3; x <= 3; x += 1) parts.push(box([0.09, 1.3, 0.12], [x, FLOOR + 1.7, 1.05], TIMBER));
  // The judges, against the light
  for (const x of [-1.9, -0.45, 0.6, 2.05]) {
    parts.push(finish(new THREE.SphereGeometry(0.17, 8, 6).translate(x, FLOOR + 1.75, 0.96), { color: 0x0d0b0c }));
    parts.push(finish(new THREE.CapsuleGeometry(0.24, 0.35, 3, 8).scale(1.25, 1, 0.5).translate(x, FLOOR + 1.25, 0.95), { color: 0x0d0b0c }));
  }
  const roof = new THREE.CylinderGeometry(0.02, 2.15, 1, 4, 1).rotateY(Math.PI / 4).scale(2.5, 1, 1.25);
  parts.push(finish(roof.translate(0, FLOOR + 3.3, -0.3), SNOW));
  for (const y of [0.5, 0.95]) parts.push(strut(new THREE.Vector3(-3.55, FLOOR + y, 1.95), new THREE.Vector3(3.55, FLOOR + y, 1.95), 0.035, STEEL));
  for (const x of [-3.55, -1.2, 1.2, 3.55]) parts.push(strut(new THREE.Vector3(x, FLOOR, 1.95), new THREE.Vector3(x, FLOOR + 0.95, 1.95), 0.035, STEEL));
  // Bulbs along the eaves
  for (let x = -3.4; x <= 3.4; x += 0.68) {
    const sag = 0.16 * Math.cos((x / 3.4) * Math.PI * 1.5);
    parts.push(finish(new THREE.SphereGeometry(0.07, 6, 4), { color: WARM, glow: 3 }).translate(x, FLOOR + 2.75 - sag, 1.35));
  }
  return merge(parts);
}

export function createTower({ scene, u }: PartContext): void {
  const shape = towerGeometry();
  const geometry = instancedFrom(shape, 1);
  geometry.setAttribute("place", placeAttribute([towerSpot]));
  const material = venueMaterial(u);
  addPlaced(scene, geometry, material);
}
