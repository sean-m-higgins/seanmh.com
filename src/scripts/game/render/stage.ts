// Owns the renderer, the canvas size, and the order things happen in a frame.
// Light is in lighting.ts, the lens in post.ts, the operator in camera.ts, and
// how much of it all this machine can afford in quality.ts.

import * as THREE from "three/webgpu";
import type { Frame } from "../sim/frame";
import type { GameEvent } from "../sim/simulation";
import { createCameraRig, type Shot } from "./camera";
import type { ReplayShot } from "./framing";
import { createLighting } from "./lighting";
import type { PartContext, QualityTier, WorldPart } from "./part";
import { createPost, type Post } from "./post";
import { Governor, LEVELS, initialTier, pixelRatioFor, topLevelOf } from "./quality";
import { sculptRider } from "./rider/body";
import { createRider } from "./rider/rider";
import { createSharedUniforms, signFont, writeSharedUniforms } from "./shared";
import { createFx } from "./world/fx";
import { createSky } from "./world/sky";
import { createSnow } from "./world/snow";
import { createVenue } from "./world/venue";

const EXPOSURE = 0.72;

export interface StageOptions {
  rand: () => number;
  reducedMotion: boolean;
  /** Skip WebGPU even when available (tests, `#lab&webgl`). */
  forceWebGL?: boolean;
  /** Pin a tier and turn the adaptive governor off (tests, screenshots). */
  quality?: QualityTier;
}

export interface Stage {
  readonly backend: "webgpu" | "webgl2";
  readonly quality: QualityTier;
  setShot(shot: Shot): void;
  setCinema(angle: ReplayShot, seek?: boolean): void;
  event(e: GameEvent, frame: Readonly<Frame>): void;
  /** `dt` is world time (slowed in replays, 0 when frozen); `realDt` is wall time. */
  render(frame: Readonly<Frame>, ghost: Readonly<Frame> | null, dt: number, realDt: number): void;
  /** Change tier now, the way the governor would. */
  setQuality(tier: QualityTier): Promise<void>;
  /** Live GPU resource counts, for the soak test. */
  readonly memory: Readonly<{ geometries: number; textures: number }>;
  onLost(cb: () => void): void;
}

/** Resolves once every pipeline is compiled, so the first frame never hitches. Rejects without a GPU. */
export async function createStage(canvas: HTMLCanvasElement, opts: StageOptions): Promise<Stage> {
  const { reducedMotion } = opts;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: opts.forceWebGL ?? false });
  await renderer.init();
  renderer.shadowMap.enabled = true;
  const backend = "isWebGPUBackend" in renderer.backend ? "webgpu" : "webgl2";
  const machine = { backend, touch: matchMedia("(pointer: coarse)").matches, cores: navigator.hardwareConcurrency } as const;
  let quality = opts.quality ?? initialTier(machine);
  const governor = new Governor(topLevelOf(quality));
  const sculpting = sculptRider(quality);
  // Signs are drawn once, so the type has to be here first. Without it they fall back like the page does
  await document.fonts.load(signFont(800, 100)).catch(() => {});

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
  const u = createSharedUniforms();
  const ctx: PartContext = { scene, camera, renderer, rand: opts.rand, reducedMotion, quality, u };
  const lighting = createLighting(scene, u);
  const parts: WorldPart[] = [createSky(ctx), createSnow(ctx), createVenue(ctx), createFx(ctx)];
  const shape = await sculpting;
  const rider = createRider(ctx, { shape, ghost: false });
  const ghostRider = createRider(ctx, { shape, ghost: true });
  parts.push(rider);
  const rig = createCameraRig(camera, reducedMotion);
  let shot: Shot = "title";

  // --- Canvas size: CSS decides the box, quality decides how many pixels fill it ---
  let resized = true;
  let deviceRatio = 0;
  const observer = new ResizeObserver(() => (resized = true));
  observer.observe(canvas);

  function fitCanvas(): void {
    // Resizing clears the canvas, so it waits for a frame that will redraw it
    if (!resized && devicePixelRatio === deviceRatio) return;
    resized = false;
    deviceRatio = devicePixelRatio;
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setPixelRatio(pixelRatioFor(LEVELS[governor.index]!, width, height, deviceRatio));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  // --- Post chain, swapped whole when the tier changes ---
  let post = createPost(renderer, scene, camera, u, quality, reducedMotion);
  let swapping = false;

  async function changeTier(tier: QualityTier): Promise<void> {
    swapping = true;
    quality = tier;
    for (const p of [...parts, ghostRider]) p.setQuality?.(tier);
    let unused = createPost(renderer, scene, camera, u, tier, reducedMotion);
    try {
      await compileEverything(unused);
      [post, unused] = [unused, post];
    } catch (error) {
      console.error("Kept the previous post chain:", error);
    }
    unused.dispose();
    swapping = false;
  }

  /** Includes what starts hidden, or a ghost's first appearance would stall a frame. */
  function compileEverything(chain: Post): Promise<void> {
    const hidden: THREE.Object3D[] = [];
    const culled: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (!o.visible) hidden.push(o);
      if (o.frustumCulled) culled.push(o);
    });
    for (const o of hidden) o.visible = true;
    for (const o of culled) o.frustumCulled = false;
    // The draw list is gathered before the first await, so the scene can be put back straight away
    const compiled = chain.compile();
    for (const o of hidden) o.visible = false;
    for (const o of culled) o.frustumCulled = true;
    return compiled;
  }

  function adapt(f: Readonly<Frame>, realDt: number): void {
    if (opts.quality || swapping) return;
    const idle = shot !== "play";
    if (!governor.observe(realDt * 1000, idle || f.phase !== "air", idle)) return;
    resized = true;
    const { tier } = LEVELS[governor.index]!;
    if (tier !== quality) void changeTier(tier);
  }

  function setQuality(tier: QualityTier): Promise<void> {
    governor.index = topLevelOf(tier);
    resized = true;
    return changeTier(tier);
  }

  let lost = false;
  let reportLoss = () => {};
  const logLoss = renderer.onDeviceLost;
  renderer.onDeviceLost = (info) => {
    logLoss.call(renderer, info);
    lost = true;
    reportLoss();
  };

  fitCanvas();
  await compileEverything(post);

  return {
    backend,
    get quality() { return quality; },
    setShot(next) {
      shot = next;
      rig.setShot(next);
    },
    setCinema(angle, seek = true) {
      shot = "cinema";
      rig.setCinema(angle);
      if (seek) rider.resetPose();
    },
    event(e, f) {
      if (e.type === "land" && e.result.quality === "clean" && !reducedMotion) u.flash.value = 1;
      for (const p of parts) p.event?.(e, f);
      rig.event(e, f);
    },
    render(f, ghost, dt, realDt) {
      if (lost) return;
      adapt(f, realDt);
      fitCanvas();
      writeSharedUniforms(u, f, dt, reducedMotion);
      rig.update(f, realDt);
      lighting.update(f);
      for (const p of parts) p.update(f, dt);
      ghostRider.setVisible(ghost !== null);
      if (ghost) {
        ghostRider.setOffset(f.dist - ghost.dist);
        ghostRider.update(ghost, dt);
      }
      renderer.toneMappingExposure = EXPOSURE * rig.light;
      post.render(shot === "replay" || shot === "clip" || shot === "cinema", camera.position.distanceTo(u.rider.value));
    },
    setQuality,
    memory: renderer.info.memory,
    onLost(cb) {
      reportLoss = cb;
      if (lost) cb();
    },
  };
}
