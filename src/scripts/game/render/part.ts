// The contract every piece of the world implements. The stage owns the
// renderer, camera, and frame order; a part owns its own meshes and materials
// and reacts to the same read-only Frame and event stream as everything else.

import type * as THREE from "three/webgpu";
import type { Frame } from "../sim/frame";
import type { GameEvent } from "../sim/simulation";
import type { SharedUniforms } from "./shared";

export type QualityTier = "low" | "medium" | "high";

export interface PartContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGPURenderer;
  /** Seeded by the date: scenery shifts a little each day. */
  rand: () => number;
  reducedMotion: boolean;
  quality: QualityTier;
  u: SharedUniforms;
}

export interface WorldPart {
  update(frame: Readonly<Frame>, dt: number): void;
  event?(e: GameEvent, frame: Readonly<Frame>): void;
  setQuality?(tier: QualityTier): void;
}

export type PartFactory = (ctx: PartContext) => WorldPart;
