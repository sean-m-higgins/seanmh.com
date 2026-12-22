// Sculpting with distance fields. Clothes and gear are written as smooth
// blends of rounded volumes, then skinned with a mesh by surface nets. Runs
// once at boot; only the blocks the surface passes through are evaluated.

/** Signed distance to a surface: negative inside. */
export type Field = (x: number, y: number, z: number) => number;

export interface Box {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

export interface Sculpture {
  position: number[];
  normal: number[];
  index: number[];
}

const BLOCK = 6;
/** Squashed volumes report distances a little wrong; widen the search to match. */
const SLACK = 1.7;
const GRADIENT_STEP = 0.002;

// Math.hypot guards against overflow at ten times the cost, and this is the hot path
export const hyp2 = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const hyp3 = (x: number, y: number, z: number): number => Math.sqrt(x * x + y * y + z * z);

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Smooth intersection. */
export const smax = (a: number, b: number, k: number): number => -smin(-a, -b, k);

export function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number): number {
  const k0 = hyp3(x / rx, y / ry, z / rz);
  const k1 = hyp3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

export function roundBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, r: number): number {
  const qx = Math.abs(x) - hx + r;
  const qy = Math.abs(y) - hy + r;
  const qz = Math.abs(z) - hz + r;
  return hyp3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

/** Capsule along Y from y0 to y1 whose radius runs from r0 to r1. */
export function taper(x: number, y: number, z: number, y0: number, y1: number, r0: number, r1: number): number {
  const t = Math.min(Math.max((y - y0) / (y1 - y0), 0), 1);
  return hyp3(x, y - (y0 + (y1 - y0) * t), z) - (r0 + (r1 - r0) * t);
}

/** Ring in the XZ plane. */
export function ring(x: number, y: number, z: number, major: number, minor: number): number {
  return hyp2(hyp2(x, z) - major, y) - minor;
}

const grad = { x: 0, y: 0, z: 0 };
/** Leaves the slope in `grad` and returns the value. */
function gradient(f: Field, x: number, y: number, z: number): number {
  const here = f(x, y, z);
  grad.x = (f(x + GRADIENT_STEP, y, z) - here) / GRADIENT_STEP;
  grad.y = (f(x, y + GRADIENT_STEP, z) - here) / GRADIENT_STEP;
  grad.z = (f(x, y, z + GRADIENT_STEP) - here) / GRADIENT_STEP;
  return here;
}

export function sculpt(f: Field, box: Box, cell: number): Sculpture {
  const [ox, oy, oz] = box.min;
  const blocks = box.max.map((hi, i) => Math.ceil((hi - box.min[i]!) / cell / BLOCK));
  const [nx, ny, nz] = blocks.map((b) => b * BLOCK + 1) as [number, number, number];
  const values = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  // Coarse pass: whole blocks that are clearly inside or outside get one sample
  const half = (BLOCK * cell) / 2;
  const near = half * Math.sqrt(3) * SLACK;
  values.fill(1);
  const busy: [number, number, number][] = [];
  for (let k = 0; k < blocks[2]!; k++)
    for (let j = 0; j < blocks[1]!; j++)
      for (let i = 0; i < blocks[0]!; i++) {
        const [x, y, z] = [ox + (2 * i + 1) * half, oy + (2 * j + 1) * half, oz + (2 * k + 1) * half];
        if (Math.abs(f(x, y, z)) < near) busy.push([i * BLOCK, j * BLOCK, k * BLOCK]);
      }
  const sampled = new Uint8Array(values.length);
  for (const [bi, bj, bk] of busy)
    for (let k = bk; k <= bk + BLOCK; k++)
      for (let j = bj; j <= bj + BLOCK; j++)
        for (let i = bi; i <= bi + BLOCK; i++) {
          const n = at(i, j, k);
          if (sampled[n]) continue;
          sampled[n] = 1;
          values[n] = f(ox + i * cell, oy + j * cell, oz + k * cell);
        }

  const out: Sculpture = { position: [], normal: [], index: [] };
  const vertexOf = new Int32Array(values.length).fill(-1);

  /** One vertex per cell the surface crosses, pulled onto the surface itself. */
  const place = (i: number, j: number, k: number): void => {
    let n = 0;
    let [sx, sy, sz] = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++)
      for (let u = 0; u < 2; u++)
        for (let v = 0; v < 2; v++) {
          const a = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
          const b = [a[0]!, a[1]!, a[2]!];
          b[axis] = 1;
          const da = values[at(i + a[0]!, j + a[1]!, k + a[2]!)]!;
          const db = values[at(i + b[0]!, j + b[1]!, k + b[2]!)]!;
          if (da < 0 === db < 0) continue;
          const t = da / (da - db);
          sx += a[0]! + (b[0]! - a[0]!) * t;
          sy += a[1]! + (b[1]! - a[1]!) * t;
          sz += a[2]! + (b[2]! - a[2]!) * t;
          n++;
        }
    if (n === 0) return;
    let [x, y, z] = [ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell];
    const off = gradient(f, x, y, z) / Math.max(grad.x ** 2 + grad.y ** 2 + grad.z ** 2, 0.1);
    const step = Math.min(Math.max(off, -cell / 2), cell / 2);
    x -= grad.x * step;
    y -= grad.y * step;
    z -= grad.z * step;
    gradient(f, x, y, z);
    const len = hyp3(grad.x, grad.y, grad.z) || 1;
    vertexOf[at(i, j, k)] = out.position.length / 3;
    out.position.push(x, y, z);
    out.normal.push(grad.x / len, grad.y / len, grad.z / len);
  };
  for (const [bi, bj, bk] of busy)
    for (let k = bk; k < bk + BLOCK; k++)
      for (let j = bj; j < bj + BLOCK; j++)
        for (let i = bi; i < bi + BLOCK; i++) place(i, j, k);

  /** Every grid edge the surface crosses becomes a quad between its four cells. */
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    const v = [vertexOf[a]!, vertexOf[b]!, vertexOf[c]!, vertexOf[d]!] as const;
    if (Math.min(...v) < 0) return;
    if (flip) out.index.push(v[0], v[2], v[1], v[0], v[3], v[2]);
    else out.index.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  };
  for (const [bi, bj, bk] of busy)
    for (let k = Math.max(bk, 1); k < bk + BLOCK; k++)
      for (let j = Math.max(bj, 1); j < bj + BLOCK; j++)
        for (let i = Math.max(bi, 1); i < bi + BLOCK; i++) {
          const n = at(i, j, k);
          const inside = values[n]! < 0;
          const [dx, dy, dz] = [1, nx, nx * ny];
          if (inside !== values[n + dx]! < 0) quad(n - dy - dz, n - dz, n, n - dy, !inside);
          if (inside !== values[n + dy]! < 0) quad(n - dx - dz, n - dx, n, n - dz, !inside);
          if (inside !== values[n + dz]! < 0) quad(n - dx - dy, n - dy, n, n - dx, !inside);
        }
  return out;
}
