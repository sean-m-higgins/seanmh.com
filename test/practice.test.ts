import { describe, expect, test } from "vitest";
import type { LandingResult } from "../src/scripts/game/sim/state";
import { practiceFeedback } from "../src/scripts/game/ui/practice";

const landing = (changes: Partial<LandingResult> = {}) =>
  practiceFeedback({
    quality: "clean", rotDeg: 0, airTime: 1.3, grabTime: 0, grabbedAtLanding: false, flatBail: false, ...changes,
  });

describe("practice feedback", () => {
  test("reports short and over relative to the nearest half turn", () => {
    expect(landing({ quality: "sketchy", rotDeg: 490 })).toEqual({
      verdict: "Sketchy", detail: "50° short · No grab", tip: "Hold the spin a little longer.",
    });
    expect(landing({ quality: "bail", rotDeg: 432, grabTime: 0.3 })).toEqual({
      verdict: "Bail", detail: "72° over · Released in time", tip: "Stop spinning a little earlier.",
    });
  });

  test("explains a grab penalty even on a perfectly aligned board", () => {
    expect(landing({ quality: "sketchy", rotDeg: 360, grabTime: 1, grabbedAtLanding: true })).toEqual({
      verdict: "Sketchy", detail: "0° off flat · Grab held too long", tip: "Let go before you touch down.",
    });
  });

  test("prioritizes a flat impact and keeps both landing measurements", () => {
    expect(landing({ quality: "bail", flatBail: true, rotDeg: 174, grabTime: 1, grabbedAtLanding: true })).toEqual({
      verdict: "Bail", detail: "6° short · Grab held too long", tip: "Pump less to land higher on the wall.",
    });
  });

  test("suggests another skill on a square landing", () => {
    expect(landing().tip).toContain("half turn");
    expect(landing({ rotDeg: 180 }).tip).toContain("grab");
    expect(landing({ rotDeg: 180, grabTime: 0.3 }).tip).toContain("another half turn");
  });
});
