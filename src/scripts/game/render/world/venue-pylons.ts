// Floodlight pylons, where shared.ts says the light comes from, with the soft
// shafts they cut through the cold air.

import * as THREE from "three/webgpu";
import {
  Fn, attribute, cameraProjectionMatrix, cameraViewMatrix, exp, float, mx_noise_float, normalView, positionGeometry,
  positionViewDirection, positionWorld,  smoothstep, uv, varying, vec3, vec4,
} from "three/tsl";
import type { PartContext } from "../part";
import { FLOOD_COLOR, FLOOD_HEIGHT, FLOOD_SPACING, FLOOD_X, floodLevel } from "../shared";
import { box, finish, lattice, merge, strut } from "./venue-build";
import { PYLON_PAIRS, addPlaced, hillZ, instancedFrom, placeAttribute, standOnHill, type Spot } from "./venue-hill";
import { venueMaterial } from "./venue-material";

const STEEL = { color: 0x39404f } as const;
const DARK = { color: 0x14171f } as const;
const LAMP_GLOW = 3.4;
/** The heads look down and across at the far wall. */
const TILT = -0.62;

const SHAFT_LENGTH = 11;
const SHAFT_MOUTH = 0.75;
const SHAFT_SPREAD = 3.4;
const SHAFT_STRENGTH = 0.1;

/** Faces +x, toward the pipe from the left deck. */
function pylonGeometry(): THREE.BufferGeometry {
  const parts = lattice(0.85, 0.42, FLOOD_HEIGHT - 0.5, 7, 0.045, STEEL);
  parts.push(box([1.15, 0.22, 1.15], [0, 0.08, 0], { color: 0xb9c6dc }));
  parts.push(strut(new THREE.Vector3(0, FLOOD_HEIGHT - 0.6, 0), new THREE.Vector3(0, FLOOD_HEIGHT + 0.55, 0), 0.07, STEEL));

  const head: THREE.BufferGeometry[] = [];
  for (const y of [-0.5, 0.05, 0.6]) head.push(box([0.08, 0.07, 3], [-0.16, y, 0], STEEL));
  for (const y of [-0.32, 0.33]) {
    for (const z of [-1.14, -0.38, 0.38, 1.14]) {
      const housing = new THREE.CylinderGeometry(0.29, 0.17, 0.3, 10, 1).rotateZ(-Math.PI / 2).translate(0, y, z);
      head.push(finish(housing, DARK));
      head.push(finish(new THREE.CircleGeometry(0.25, 14).rotateY(Math.PI / 2).translate(0.158, y, z), { color: FLOOD_COLOR, glow: LAMP_GLOW }));
      head.push(box([0.34, 0.03, 0.56], [0.02, y + 0.3, z], { color: 0xc9d4e8 }));
    }
  }
  const lamps = merge(head).rotateZ(TILT).translate(0.12, FLOOD_HEIGHT, 0);
  return merge([...parts, lamps]);
}

export function createPylons({ scene, u }: PartContext): void {
  const spots: Spot[] = [];
  for (let i = 0; i < PYLON_PAIRS; i++) {
    spots.push({ x: -FLOOD_X, localZ: i * FLOOD_SPACING, turn: 0 }, { x: FLOOD_X, localZ: i * FLOOD_SPACING, turn: Math.PI });
  }
  const places = placeAttribute(spots);
  const level = floodLevel(u);

  const pylonShape = pylonGeometry();
  const towers = instancedFrom(pylonShape, spots.length);
  towers.setAttribute("place", places);
  const steel = venueMaterial(u, level);
  addPlaced(scene, towers, steel);

  // A cone of lit haze from each head. Where the eye looks through more of it, it is brighter
  const cone = new THREE.CylinderGeometry(SHAFT_MOUTH, SHAFT_SPREAD, SHAFT_LENGTH, 28, 1, true)
    .translate(0, -SHAFT_LENGTH / 2, 0)
    .scale(0.8, 1, 1.25)
    .rotateZ(Math.PI / 2 + TILT - 0.35)
    .translate(0.2, FLOOD_HEIGHT, 0);
  cone.computeVertexNormals();
  const shaftShape = instancedFrom(cone, spots.length);
  shaftShape.setAttribute("place", places);
  const haze = new THREE.MeshBasicNodeMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.FrontSide,
  });
  const place = attribute<"vec4">("place", "vec4");
  haze.positionNode = standOnHill(u, place, positionGeometry);
  const lamp = new THREE.Color(FLOOD_COLOR);
  haze.colorNode = Fn(() => {
    const facing = normalView.dot(positionViewDirection).abs();
    const along = uv().y; // 1 at the lamp
    const drifting = mx_noise_float(positionWorld.sub(vec3(u.time.mul(0.5), 0, u.dist)).mul(0.45)).mul(0.35).add(0.75);
    const near = smoothstep(1, -12, positionWorld.z); // never a veil over the rider
    const light = smoothstep(0.05, 0.95, facing).pow(1.6).mul(along.pow(1.9)).mul(drifting).mul(near);
    const far = exp(positionWorld.z.div(70)); // or a whole valley of them piles up at the vanishing point
    return vec4(vec3(lamp.r, lamp.g, lamp.b).mul(light).mul(far).mul(level).mul(SHAFT_STRENGTH), 1);
  })();
  const shafts = addPlaced(scene, shaftShape, haze);
  shafts.renderOrder = 2;

  // Glare around each head, for the eye as much as for tiers without bloom
  const flareShape = instancedFrom(new THREE.PlaneGeometry(2, 2), spots.length);
  flareShape.setAttribute("place", places);
  const flare = new THREE.MeshBasicNodeMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  flare.vertexNode = Fn(() => {
    const z = hillZ(u, place.z);
    const centre = cameraViewMatrix.mul(vec4(place.x.sub(place.x.sign().mul(0.45)), place.y.add(FLOOD_HEIGHT), z, 1));
    return cameraProjectionMatrix.mul(centre.add(vec4(positionGeometry.xy.mul(3.4), 0.6, 0)));
  })();
  flare.colorNode = Fn(() => {
    const r = varying(positionGeometry.xy).length();
    const glow = exp(r.mul(-7)).mul(0.34).add(exp(r.mul(-2.6)).mul(0.05)).mul(smoothstep(1, 0.4, r));
    const far = varying(hillZ(u, place.z));
    const seen = smoothstep(-260, -60, far).mul(smoothstep(1, -10, far)).mul(0.9).add(0.02);
    return vec4(vec3(lamp.r, lamp.g, lamp.b).mul(glow).mul(level).mul(seen), float(1));
  })();
  const flares = addPlaced(scene, flareShape, flare);
  flares.renderOrder = 3;
}
