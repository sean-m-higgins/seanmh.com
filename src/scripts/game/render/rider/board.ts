// The snowboard: a true twin with sidecut, upturned tips, sidewalls, and a
// steel edge. Length along X, base on y = 0.

import * as THREE from "three/webgpu";
import { BODY } from "./rig";

export const BOARD_HALF_LENGTH = 0.77;
/** Where the running length ends and the tips begin to rise. */
const CONTACT = 0.55;
const TIP_RISE = 0.085;
const SIDECUT = 0.02;
const COLS = 72;
const ROWS = 8;

const tipT = (x: number) => Math.max(Math.abs(x) - CONTACT, 0) / (BOARD_HALF_LENGTH - CONTACT);

export function boardHalfWidth(x: number): number {
  const widest = BODY.boardHalfWidth + SIDECUT * Math.min(Math.abs(x) / CONTACT, 1) ** 2;
  return widest * Math.sqrt(Math.max(1 - tipT(x) ** 2.5, 0));
}

const rise = (x: number) => TIP_RISE * tipT(x) ** 1.8;
const thickness = (x: number) => BODY.deck * (1 - 0.45 * Math.min(Math.abs(x) / BOARD_HALF_LENGTH, 1) ** 2);

/** `face`: 0 topsheet, 1 sidewall, 2 steel edge, 3 base. */
export function createBoardGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const face: number[] = [];
  const index: number[] = [];

  /** A strip of quads along the board; `at` maps (x, 0..1 across) to height and width. */
  const strip = (id: number, rows: number, at: (x: number, t: number) => [y: number, z: number]): void => {
    const base = position.length / 3;
    for (let c = 0; c <= COLS; c++) {
      // Crowd the stations toward the tips, where the outline turns fastest
      const x = Math.sin((c / COLS - 0.5) * Math.PI) * BOARD_HALF_LENGTH;
      for (let r = 0; r <= rows; r++) {
        const [y, z] = at(x, r / rows);
        position.push(x, rise(x) + y, z);
        face.push(id);
        if (c && r) {
          const i = base + c * (rows + 1) + r;
          index.push(i, i - rows - 1, i - rows - 2, i, i - rows - 2, i - 1);
        }
      }
    }
  };
  const inset = 0.004;
  strip(0, ROWS, (x, t) => [thickness(x), (1 - 2 * t) * Math.max(boardHalfWidth(x) - inset, 0)]);
  for (const side of [1, -1]) {
    const across = (t: number) => (side > 0 ? t : 1 - t);
    strip(1, 1, (x, t) => {
      const u = across(t);
      return [thickness(x) * (0.32 + 0.68 * (1 - u)), side * Math.max(boardHalfWidth(x) - inset * (1 - u), 0)];
    });
    strip(2, 1, (x, t) => [thickness(x) * 0.32 * (1 - across(t)), side * boardHalfWidth(x)]);
  }
  strip(3, ROWS, (x, t) => [0, (2 * t - 1) * boardHalfWidth(x)]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("face", new THREE.Float32BufferAttribute(face, 1));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
