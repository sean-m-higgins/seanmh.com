// The landing has already been judged by the simulation. Explain that verdict
// using the same half-turn reference as the landing dial.
import type { LandingResult } from "../sim/state";
import { landingError } from "../sim/tricks";

export function practiceFeedback(result: LandingResult) {
  const error = landingError(result.rotDeg);
  const degrees = Math.round(Math.abs(error));
  const angle = degrees === 0 ? "0° off flat" : `${degrees}° ${error < 0 ? "short" : "over"}`;
  const grab = result.grabbedAtLanding ? "Grab held too long" : result.grabTime > 0 ? "Released in time" : "No grab";
  const verdict = { clean: "Clean", sketchy: "Sketchy", bail: "Bail" }[result.quality];

  // Give one correction, even if multiple problems contributed to a fall.
  let tip: string;
  if (result.flatBail) tip = "Pump less to land higher on the wall.";
  else if (result.grabbedAtLanding) tip = "Let go before you touch down.";
  else if (degrees > 0) tip = error < 0 ? "Hold the spin a little longer." : "Stop spinning a little earlier.";
  else if (result.rotDeg < 180) tip = "Try a half turn on the next wall.";
  else if (!result.grabTime) tip = "Add a short grab at the peak.";
  else tip = "Try another half turn.";

  return { verdict, detail: `${angle} · ${grab}`, tip };
}
