// Everything about the rider's shape that both riders share.

import * as THREE from "three/webgpu";
import type { QualityTier } from "../part";
import { createBoardGeometry } from "./board";
import type { TailoredBody } from "./tailor";
import { LENS, lensHeight, lensNotch } from "./wardrobe";

const RETRY_MS = 2000;

export interface RiderShape {
  body: THREE.BufferGeometry;
  lens: THREE.BufferGeometry;
  board: THREE.BufferGeometry;
}

/** Sculpts the clothed body off the main thread. One shape serves the rider and the ghost. */
export async function sculptRider(quality: QualityTier): Promise<RiderShape> {
  const coarse = quality === "low";
  // The world loads behind the title, so a dropped connection there gets a second chance
  const tailored = await tailorInWorker(coarse).catch(async () => {
    await new Promise((r) => setTimeout(r, RETRY_MS));
    return tailorInWorker(coarse);
  });
  const body = new THREE.BufferGeometry();
  for (const [name, { array, size }] of Object.entries(tailored.attributes))
    body.setAttribute(name, new THREE.BufferAttribute(array, size));
  body.setIndex(new THREE.BufferAttribute(tailored.index, 1));
  return { body, lens: createLensGeometry(), board: createBoardGeometry() };
}

function tailorInWorker(coarse: boolean): Promise<TailoredBody> {
  return new Promise<TailoredBody>((resolve, reject) => {
    const worker = new Worker(new URL("./tailor.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<TailoredBody>) => {
      worker.terminate();
      resolve(data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(`The rider could not be sculpted: ${e.message ?? "its worker did not load"}`));
    };
    worker.postMessage(coarse);
  });
}

/** The goggle lens, in head space: a smooth patch, since it is the one thing here that mirrors. */
function createLensGeometry(): THREE.BufferGeometry {
  const at = new THREE.Vector3();
  const COLS = 28;
  const ROWS = 10;
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  for (let r = 0; r <= ROWS; r++)
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * 2 - 1;
      const t = r / ROWS;
      const high = lensHeight(u * 0.985);
      const y = -high + lensNotch(u) + t * (2 * high - lensNotch(u));
      const yaw = u * LENS.halfYaw;
      // Proud of the frame in the middle, tucked under it at the rim
      const bulge = 1.045 + 0.035 * (1 - u ** 4) * (1 - (2 * t - 1) ** 4);
      const flat = Math.sqrt(Math.max(1 - (y / LENS.ry) ** 2, 0));
      at.set(Math.sin(yaw) * LENS.rx * flat * bulge, y + LENS.y, Math.cos(yaw) * LENS.rz * flat * bulge + LENS.z);
      position.push(at.x, at.y, at.z);
      at.set(Math.sin(yaw) / LENS.rx, y / LENS.ry ** 2, Math.cos(yaw) / LENS.rz).normalize();
      normal.push(at.x, at.y, at.z);
      if (r && c) {
        const i = r * (COLS + 1) + c;
        index.push(i, i - 1, i - COLS - 2, i, i - COLS - 2, i - COLS - 1);
      }
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  geo.setIndex(index);
  return geo;
}
