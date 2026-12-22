import * as fc from "fast-check";
import { expect, test } from "vitest";
import "./runs";
import {
  LIP_X, LIP_Y, S_FLAT, S_LIP, S_TRANS, landingS, normalAt, surfaceAt, surfaceYAtX, tangentAt,
} from "../src/scripts/game/sim/pipe";

const onSurface = fc.double({ min: -S_LIP, max: S_LIP, noNaN: true });

test("arc length survives the trip to a position and back", () => {
  fc.assert(
    fc.property(onSurface, (s) => {
      const { x, y } = surfaceAt(s);
      // Just under vertical, x carries almost no information about s: allow what float x can resolve
      expect(landingS(x, y)).toBeCloseTo(s, 1);
      if (Math.abs(s) < S_TRANS - 0.1) expect(landingS(x, y)).toBeCloseTo(s, 9);
    })
  );
});

test("surface height agrees with the parametrization below the vert", () => {
  fc.assert(
    fc.property(fc.double({ min: -S_TRANS, max: S_TRANS, noNaN: true }), (s) => {
      const { x, y } = surfaceAt(s);
      expect(surfaceYAtX(x)).toBeCloseTo(y, 6);
    })
  );
});

test("the profile is parametrized by true arc length", () => {
  const ds = 1e-5;
  fc.assert(
    fc.property(fc.double({ min: -S_LIP, max: S_LIP - ds, noNaN: true }), (s) => {
      const a = surfaceAt(s);
      const b = surfaceAt(s + ds);
      expect(Math.hypot(b.x - a.x, b.y - a.y) / ds).toBeCloseTo(1, 4);
    })
  );
});

test("normals and tangents are unit, perpendicular, and point into the pipe", () => {
  fc.assert(
    fc.property(onSurface, (s) => {
      const { nx, ny } = normalAt(s);
      const { tx, ty } = tangentAt(s);
      expect(Math.hypot(nx, ny)).toBeCloseTo(1, 12);
      expect(Math.hypot(tx, ty)).toBeCloseTo(1, 12);
      expect(nx * tx + ny * ty).toBeCloseTo(0, 12);
      expect(ny).toBeGreaterThanOrEqual(0);
      expect(nx * s).toBeLessThanOrEqual(0);
    })
  );
});

test.each([S_FLAT, S_TRANS, -S_FLAT, -S_TRANS, 0])("no kink at s = %f", (s) => {
  const eps = 1e-9;
  const [a, b] = [surfaceAt(s - eps), surfaceAt(s + eps)];
  const [na, nb] = [normalAt(s - eps), normalAt(s + eps)];
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(1e-8);
  expect(Math.hypot(nb.nx - na.nx, nb.ny - na.ny)).toBeLessThan(1e-8);
});

test("both lips are where the renderer builds them", () => {
  expect(surfaceAt(S_LIP)).toMatchObject({ x: LIP_X, y: LIP_Y });
  expect(surfaceAt(-S_LIP)).toMatchObject({ x: -LIP_X, y: LIP_Y });
});
