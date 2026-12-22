// Ice crystals catching the light. Each cell of a grid on the snow holds one
// crystal facing its own way; it lights up while the view direction passes
// through its mirror angle, so sparkle comes from the viewer moving, never
// from the clock. Where the snow as a whole mirrors a lamp, far more crystals
// happen to be at the right angle, so that is where they gather.
//
// The grid coarsens in octaves so a cell always covers a few pixels, and each
// crystal is drawn as a round dot measured in pixels. That is what stops the
// field turning to noise with distance.

import {
  Fn, abs, dFdx, dFdy, dot, exp, exp2, float, floor, fract, hash, log2, max, mix, normalize, positionWorld,
  cameraPosition, smoothstep, uint, vec2, vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import { PERIOD } from "./snow-profile";

type F = Node<"float">;
type V2 = Node<"vec2">;

const FINEST_CELL = 0.0234375; // metres; 3/128, so every octave below 6 m divides PERIOD
const PIXELS_PER_CELL = 5;
const DOT_PIXELS = 0.42;
/** Share of crystals lit at any one moment in the full reflection of a lamp. */
const LIT = 0.1;
/** How often each one flashes as the view turns. */
const TWINKLE = 14;

const layer = (p: V2, dx: V2, dy: V2, det: F, octave: F, view: Node<"vec3">, gathered: F): F => {
  const size = exp2(octave).mul(FINEST_CELL);
  const cells = float(PERIOD).div(size);
  const at = p.div(size);
  const cell = floor(at);
  // One lap of the hill is a whole number of cells, so crystals survive the seam
  const row = uint(cell.y.add(cells.mul(8)).mod(cells));
  const column = uint(cell.x.add(32768));
  const id = column.mul(8191).add(row).mul(31).add(uint(octave)).toVar();
  const random = (salt: number): F => hash(id.mul(8).add(uint(salt)));
  const jitter = vec2(random(0), random(1)).mul(0.7).add(0.15);
  const off = jitter.sub(fract(at)).mul(size);
  // Offset to the crystal in screen pixels: the inverse of the surface's pixel Jacobian
  const px = vec2(off.x.mul(dy.y).sub(off.y.mul(dy.x)), off.y.mul(dx.x).sub(off.x.mul(dx.y))).div(det);
  const spot = exp(dot(px, px).div(-2 * DOT_PIXELS * DOT_PIXELS));
  const facet = normalize(vec3(random(2), random(3), random(4)).sub(0.5));
  const phase = fract(dot(view, facet).mul(TWINKLE).add(random(5)));
  const lit = smoothstep(0, 1, abs(phase.sub(0.5)).div(gathered.mul(LIT))).oneMinus();
  return spot.mul(lit).mul(random(6).pow(5).mul(4).add(0.15));
};

/** Sparkle at a point on the snow, 0 almost everywhere. `p` is (s, localZ) in metres; `gathered` is 0..1 lamp reflection. */
export const glints = Fn(([p, gathered]: [V2, F]) => {
  const dx = dFdx(p).toVar();
  const dy = dFdy(p).toVar();
  const area = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)).toVar();
  const det = area.sign().mul(max(abs(area), 1e-9));
  const footprint = max(dx.length(), dy.length());
  const octave = max(log2(footprint.mul(PIXELS_PER_CELL).div(FINEST_CELL)), 0).toVar();
  const lower = floor(octave);
  const view = normalize(positionWorld.sub(cameraPosition));
  const fine = layer(p, dx, dy, det, lower, view, gathered);
  const coarse = layer(p, dx, dy, det, lower.add(1), view, gathered);
  return mix(fine, coarse, fract(octave)).mul(smoothstep(15, 70, positionWorld.distance(cameraPosition)).oneMinus());
});
