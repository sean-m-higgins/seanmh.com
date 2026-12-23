// Single buildings on paper, for checking likeness against reference photographs.
import { Camera, Pen } from "./core.js";
import { drawParts } from "./massing.js";
import * as L from "./landmarks.js";
import { studies as martStudies } from "./mart.js";
import { studies as marinaStudies } from "./marina.js";
import { studies as north } from "./towers-north.js";
import { studies as south } from "./towers-south.js";
import { studies as classics } from "./classics.js";
import { studies as daley } from "./daley.js";
import { studies as ivyS } from "./ivy.js";
import { studies as bandS } from "./band.js";
import { studies as boatsS } from "./boats.js";
import { studies as fountainS } from "./fountain.js";
import { studies as marketS } from "./market.js";
import { studies as wolfPoint } from "./wolf-point.js";
import { studies as lakeStreet } from "./lake-street.js";
import { studies as thompson } from "./thompson.js";

const VIEW = {
  willis: [L.willis, 1150, 527], wrigley: [L.wrigley, 420, 140], hancock: [L.hancock, 1000, 457],
  tribune: [L.tribune, 420, 152], carbide: [L.carbide, 440, 162], aqua: [L.aquaTower, 640, 270], aon: [L.aon, 820, 367],
  wacker333: [(x, z) => L.wacker333(Array.from({ length: 67 }, (_, i) => { const a = 0.15 + (i / 66) * 1.35; return [x + 24 - 70 * Math.cos(a), z + 40 - 70 * Math.sin(a)]; }), [[x + 20, z + 60], [x - 45, z + 60]]), 440, 150], crain: [L.crain, 480, 178], cbot: [L.boardOfTrade, 480, 186],
  ...marinaStudies, ...martStudies, ...north, ...south, ...wolfPoint, ...ivyS, ...bandS, ...boatsS, ...fountainS, ...marketS, ...classics, ...daley, ...lakeStreet, ...thompson,
};
export function study(name, W, H, side = 1) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d"), [make, dist, tall] = VIEW[name];
  ctx.fillStyle = "#bfe4e3";
  ctx.fillRect(0, 0, W, H);
  const f = Math.min((H * 0.86 * dist) / tall, 2600);
  const eye = 80, cam = new Camera({ W, H, x: 0, y: eye, z: 0, f, pcx: W / 2, hy: H * 0.95 - (eye * f) / dist, yaw: -0.13 });
  const b = make(cam.xAt(W / 2 + side * W * 0.05, dist) + side * dist * 0.0, dist);
  const pen = new Pen(ctx, cam, { seed: name, prisms: b.parts, hazeMax: 0.12 });
  drawParts(pen, b.parts);
  return c;
}
