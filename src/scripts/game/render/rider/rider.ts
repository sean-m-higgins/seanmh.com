// The rider: skinned body, board, goggles, and scarf, driven by the
// animator. The ghost is the same rider in light instead of cloth.

import * as THREE from "three/webgpu";
import { smoothstep } from "../../math";
import { downhillSpeed } from "../../sim/simulation";
import type { PartContext, WorldPart } from "../part";
import { Animator } from "./animator";
import type { RiderShape } from "./body";
import {
  createBoardMaterial, createClothMaterial, createGhostMaterial, createLensMaterial, createScarfMaterial,
  type Lap,
} from "./materials";
import { BIND, BONES, type BoneName, type Joint } from "./rig";
import { Scarf, type Obstacle, type Wind } from "./scarf";

export interface RiderPart extends WorldPart {
  resetPose(): void;
  setVisible(on: boolean): void;
  /** Shift along the hill: how far this rider is behind the player (+z), metres. */
  setOffset(z: number): void;
}

/** The ghost dissolves when it is this close to the player, or about to pass the camera. */
const TOO_CLOSE = 1.5;
const CLEAR = 3.5;
const NEAR_CAMERA = 7;

/** Share of the down-pipe wind the scarf feels: all of it would plaster the tails over a rider facing uphill. */
const HEADWIND = 0.4;
/** A steady push away from the face, m/s, for the same reason. */
const TAILWARD = 3;

/** Where the scarf is tied, in chest space. */
const KNOT = new THREE.Vector3(-0.04, 0.262, -0.078);
const BODY_SHAPES: readonly (readonly [BoneName, number, number, number, number])[] = [
  ["chest", 0, 0.12, 0, 0.17], ["spine", 0, 0, 0, 0.17], ["pelvis", 0, -0.02, 0, 0.19], ["chest", 0, 0.225, -0.1, 0.08],
  ["head", 0, 0.14, 0, 0.145], ["shoulderL", 0, 0, 0, 0.085], ["shoulderR", 0, 0, 0, 0.085],
  ["elbowL", 0, 0, 0, 0.075], ["elbowR", 0, 0, 0, 0.075], ["thighL", 0, -0.2, 0, 0.12], ["thighR", 0, -0.2, 0, 0.12],
];

const follow = (node: THREE.Object3D, { pos, quat }: Joint): void => {
  node.position.copy(pos);
  node.quaternion.copy(quat);
};

const lay = (lap: Lap, { pos, quat }: Joint): void => {
  lap.hip.value.copy(pos);
  lap.down.value.set(0, -1, 0).applyQuaternion(quat);
  lap.top.value.set(0, 0, 1).applyQuaternion(quat);
};

export function createRider({ scene, u, quality, reducedMotion }: PartContext, opts: { shape: RiderShape; ghost: boolean }): RiderPart {
  const root = new THREE.Group();
  const animator = new Animator(!reducedMotion);
  const geometry = opts.shape;

  // The rig hands every bone a rig-space transform, so the bones need no hierarchy
  const bones = BONES.map((name) => {
    const bone = new THREE.Bone();
    follow(bone, BIND[name]);
    return bone;
  });
  root.add(...bones);
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);

  const obstacles: Obstacle[] = BODY_SHAPES.map(([, , , , radius]) => ({ center: new THREE.Vector3(), radius }));
  const scarf = new Scarf(obstacles);
  const ghost = opts.ghost ? createGhostMaterial(u) : null;
  const solid = ghost ? null : {
    cloth: createClothMaterial(u, quality !== "low"),
    lens: createLensMaterial(u),
    board: createBoardMaterial(),
    scarf: createScarfMaterial(),
  };

  const body = new THREE.SkinnedMesh(geometry.body, solid?.cloth.material ?? ghost!.glow);
  body.bind(skeleton, new THREE.Matrix4());
  const lens = new THREE.Mesh(geometry.lens, solid?.lens ?? ghost!.glow);
  const deck = new THREE.Mesh(geometry.board, solid?.board.material ?? ghost!.glow);
  const ribbon = new THREE.Mesh(scarf.geometry, solid?.scarf ?? ghost!.glow);
  const head = bones[BONES.indexOf("head")]!;
  head.add(lens);
  root.add(body, deck);
  scene.add(root, ribbon);
  for (const mesh of [body, lens, deck, ribbon]) {
    mesh.frustumCulled = false;
    mesh.castShadow = !ghost && mesh !== lens;
    mesh.receiveShadow = !ghost;
    if (ghost) mesh.renderOrder = 3;
  }
  if (ghost) {
    const mask = new THREE.SkinnedMesh(geometry.body, ghost.depth);
    mask.bind(skeleton, new THREE.Matrix4());
    mask.frustumCulled = false;
    mask.renderOrder = 2;
    root.add(mask);
  }

  const air = new THREE.Vector3();
  const wind: Wind = { flow: new THREE.Vector3(), gusts: reducedMotion ? 0 : 1 };
  const knot = new THREE.Vector3();
  const across = new THREE.Vector3();
  const last = new THREE.Vector3();
  let offset = 0;
  let visible = true;

  /** Air flows past the rider opposite to how they move. */
  function feelWind(f: Parameters<WorldPart["update"]>[0], dt: number): void {
    if (animator.cut || dt <= 0) air.set(0, 0, HEADWIND * downhillSpeed(f.speed));
    else {
      const k = 1 - Math.exp(-18 * dt);
      air.x += ((last.x - f.x) / dt - air.x) * k;
      air.y += ((last.y - f.y) / dt - air.y) * k;
      air.z = HEADWIND * downhillSpeed(f.speed);
    }
    last.set(f.x, f.y, 0);
  }

  return {
    resetPose() {
      animator.resetPose();
    },
    update(f, dt) {
      animator.update(f, dt);
      const { rig } = animator;
      for (let i = 0; i < BONES.length; i++) follow(bones[i]!, rig[BONES[i]!]);
      follow(deck, rig.board);
      root.position.copy(animator.position);
      root.position.z += offset;
      root.quaternion.copy(animator.orientation);
      root.updateMatrixWorld(true);
      // three refreshes skeletons once per animation frame; the lab draws many in one
      skeleton.update();
      if (solid) {
        solid.board.bend.value = animator.bend.x;
        lay(solid.cloth.laps.L, rig.thighL);
        lay(solid.cloth.laps.R, rig.thighR);
      }

      for (let i = 0; i < obstacles.length; i++) {
        const [bone, x, y, z] = BODY_SHAPES[i]!;
        obstacles[i]!.center.set(x, y, z).applyMatrix4(bones[BONES.indexOf(bone)]!.matrixWorld);
      }
      const chest = bones[BONES.indexOf("chest")]!.matrixWorld;
      across.set(1, 0, 0).transformDirection(chest);
      if (dt > 0 || animator.cut) feelWind(f, dt);
      wind.flow.set(0, 0, -1).transformDirection(chest).multiplyScalar(TAILWARD).add(air);
      scarf.update(knot.copy(KNOT).applyMatrix4(chest), across, wind, dt, animator.cut);

      if (ghost) {
        const apart = root.position.distanceTo(u.rider.value);
        ghost.fade.value = smoothstep(TOO_CLOSE, CLEAR, apart) * (1 - smoothstep(NEAR_CAMERA - 4, NEAR_CAMERA, root.position.z));
        root.visible = ribbon.visible = visible && ghost.fade.value > 0;
      }
    },
    setVisible(on) {
      visible = on;
      root.visible = ribbon.visible = on;
    },
    setOffset(z) {
      offset = z;
    },
  };
}
