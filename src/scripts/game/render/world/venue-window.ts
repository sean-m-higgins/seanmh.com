// Detail where it is looked at. The hill slides, so which instances are close
// changes all the time: this keeps a short list of the ones in the stretch
// near the camera, for a detailed mesh to draw, while a plain mesh draws the rest.

import * as THREE from "three/webgpu";
import { step } from "three/tsl";
import type { Node } from "three/webgpu";
import { Z_NEAR } from "../shared";
import { HILL_SPAN } from "./venue-hill";

export class HillWindow {
  /** The same attributes, holding only what is in the window. */
  readonly attributes: Record<string, THREE.InstancedBufferAttribute> = {};
  count = 0;

  private readonly localZ: Float32Array;
  /** Source indices, in order along the hill. */
  private readonly order: Uint32Array;
  private readonly length: number;
  private total: number;
  private first = -1;

  /** `farZ` is the world z where detail begins. `source.place` holds localZ in its third component. */
  constructor(private readonly source: Record<string, THREE.InstancedBufferAttribute>, private readonly farZ: number) {
    const place = source.place!;
    this.total = place.count;
    this.localZ = Float32Array.from({ length: place.count }, (_, i) => THREE.MathUtils.euclideanModulo(place.getZ(i), HILL_SPAN));
    this.order = Uint32Array.from(this.localZ.keys()).sort((a, b) => this.localZ[a]! - this.localZ[b]!);
    this.length = Z_NEAR - farZ;
    const capacity = this.busiest();
    for (const [name, { itemSize }] of Object.entries(source)) {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * itemSize), itemSize);
      attribute.setUsage(THREE.DynamicDrawUsage);
      this.attributes[name] = attribute;
    }
  }

  /** Use only the first `total` instances of the source. */
  limit(total: number): void {
    this.total = total;
    this.first = -1;
  }

  update(dist: number): void {
    const { order, localZ, source, attributes } = this;
    const start = THREE.MathUtils.euclideanModulo(this.farZ - dist, HILL_SPAN);
    const first = this.indexAt(start);
    if (first === this.first) return;
    this.first = first;
    this.count = 0;
    for (let k = 0; k < order.length; k++) {
      const i = order[(first + k) % order.length]!;
      if (THREE.MathUtils.euclideanModulo(localZ[i]! - start, HILL_SPAN) > this.length) break;
      if (i >= this.total) continue;
      for (const name in attributes) {
        const from = source[name]!;
        const to = attributes[name]!;
        for (let c = 0; c < from.itemSize; c++) to.array[this.count * from.itemSize + c] = from.array[i * from.itemSize + c]!;
      }
      this.count++;
    }
    for (const name in attributes) attributes[name]!.needsUpdate = true;
  }

  /** First position in `order` at or past `z`, wrapping to 0. */
  private indexAt(z: number): number {
    let low = 0;
    let high = this.order.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.localZ[this.order[middle]!]! < z) low = middle + 1;
      else high = middle;
    }
    return low % this.order.length;
  }

  private busiest(): number {
    const sorted = Array.from(this.order, (i) => this.localZ[i]!);
    let most = 0;
    for (let a = 0, b = 0; a < sorted.length; a++) {
      while (b < a + sorted.length && sorted[b % sorted.length]! + (b >= sorted.length ? HILL_SPAN : 0) - sorted[a]! <= this.length) b++;
      most = Math.max(most, b - a);
    }
    return most + 1;
  }
}

/** 1 for instances the detailed mesh should show, 0 for those the plain one should. */
export const inDetail = (z: Node<"float">, farZ: number): Node<"float"> => step(farZ, z);
