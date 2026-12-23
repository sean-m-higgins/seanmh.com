// Two compositions of the same city: a wide one and a tall one.
import { Camera, Pen, T, WATER, clamp, lerp, prism, rng } from "./core.js";
import { building } from "./city.js";
import { FRONTS } from "./fronts.js";
import * as L from "./landmarks.js";
import { mart } from "./mart.js";
import * as N from "./towers-north.js";
import * as S from "./towers-south.js";
import { box, drawParts, part } from "./massing.js";
import { sortBuildings } from "./order.js";
import { bed, furniture, quay, stall } from "./quay.js";
import * as V from "./river.js";
import * as K from "./lake-street.js";
import * as P from "./wolf-point.js";
import * as C from "./thompson.js";
import * as F from "./classics.js";
import * as D from "./daley.js";
import { STORIES, nearRoofs } from "./roofs.js";
import { crown, person, tree } from "./street.js";
import { sunny } from "./sunny.js";
import { band } from "./band.js";
import { fireBoat, fireJets, jetPaths, sailboat } from "./boats.js";
import * as U from "./fountain.js";
import { ivyWall } from "./ivy.js";
import { market } from "./market.js";

/** The named tower, or a plain block of the right size until it is drawn. */
const tower = (make, name, h, w, d, mat = "glass") => (x, z) => make?.(x, z) ?? {
  name, stub: true, box: [x - w / 2, x + w / 2, z - d / 2, z + d / 2],
  parts: [part(box(x - w / 2, x + w / 2, z - d / 2, z + d / 2), 0, h * 0.8, mat, { type: "piers", bay: 6 }), part(box(x - w * 0.32, x + w * 0.32, z - d * 0.32, z + d * 0.32), h * 0.8, h, mat, { type: "none" })],
};
const trump = tower(N.trump, "trump", 390, 46, 34), oneChicago = tower(N.oneChicago, "oneChicago", 296, 60, 34, "steel"), oneBennett = tower(N.oneBennett, "oneBennett", 255, 32, 30, "lime");
const lakeShore400 = tower(N.lakeShore400, "lakeShore400", 261, 40, 34), lakePoint = tower(N.lakePoint, "lakePoint", 197, 56, 50, "steel"), palmolive = tower(N.palmolive, "palmolive", 172, 50, 40, "lime");
const vista = tower(S.vista, "vista", 365, 66, 30, "aqua"), wacker77 = tower(S.wacker77, "wacker77", 204, 44, 44, "white"), wacker311 = tower(S.wacker311, "wacker311", 293, 44, 44, "tan");
const prudential = tower(S.twoPrudential, "prudential", 303, 40, 40, "stone"), jewelers = tower(S.jewelers, "jewelers", 159, 46, 46, "terra"), wacker110 = tower(S.wacker110, "wacker110", 249, 52, 40);
// the round corner looks at us
const thompson = tower(C.thompson && ((x, z) => C.thompson(x, z, Math.atan2(x - 60, z + 200))), "thompson", 94, 76, 76, "aqua");
// Famous buildings on the two banks: a plain block of the size of the plot until each is drawn (see docs/skyline-v4.md)
const plot = (make, name, w, d, h, mat, spec) => (x, z, o = {}) => make?.(x, z, o) ?? (([a, b]) => ({
  name, stub: true, box: [x - a / 2, x + a / 2, z - b / 2, z + b / 2], parts: [part(box(x - a / 2, x + a / 2, z - b / 2, z + b / 2), 0, o.h ?? h, mat, spec)],
}))(o.end ? [d, w] : [w, d]);
// they stand at an angle, so trees keep clear of their own outline, not of the box around it
const classic = (make, turn, o) => (x, z) => { const b = make(x, z, (turn * Math.PI) / 180, o); return { ...b, foot: b.parts[0].poly }; };
const daleyCenter = plot(D.daleyCenter, "daleyCenter", 40, 20, 38, "terra", { type: "ribbon", fh: 5.5 }), picasso = plot(D.picasso, "picasso", 12.8, 8.3, 12.5, "terra", { type: "none" });
// Wolf Point, each tower turned to our eye by its own angle
const turned = (make, more) => (x, z) => make(x, z, -(more + Math.atan2(60 - x, z + 200)));
const salesforce = turned(P.salesforce, 0.5), wolfEast = turned(P.wolfPointEast, 0.64), wolfWest = turned(P.wolfPointWest, 0.55);

// Landmarks are placed by screen column (sx) and depth (z). keep = lowest screen
// row nearer buildings may rise to in front of it. Rows count from the top of the
// second version of the picture; `top` is the extra sky above that.
// near: how the ground falls away below the bridge, and the last reach of the river.
export const VIEWS = {
  desktop: {
    W: 2880, H: 3400, top: 180,
    cam: { x: 55, y: 92, z: -200, f: 3200, pcx: 1440, hy: 930, yaw: -0.0996, line: 134, leaves: 60, train2: 44, west: -150, near: {
      from: 312, to: 150, drop: 70,
      left: [[-46, 312], [-42, 290], [-36, 262], [-34, 232], [-36, 200], [-41, 165], [-52, 128], [-75, 92], [-107, 71], [-148, 64], [-190, 68], [-240, 80], [-330, 98]],
      right: [[46, 312], [42, 285], [38, 255], [37, 225], [40, 195], [47, 164], [61, 135], [84, 113], [112, 102], [140, 98], [180, 99], [240, 109], [330, 126]],
    } },
    mart: [[-80, 270], [-60, 444]], taxis: [[13, 67, 1], [12, 160, -1]], boat: [-2, 192], kayak: [14, 440], eight: [74, 57, -1], canoe: [-32, 27, 1], barge: [26, 46],
    fire: [15, 105, 1], sails: [[-41, 88, 1], [55, 76, -1]], island: [-66.5, 46, { size: 3.85 }],
    // how far each boat may go along its lane, x in metres, for its middle (see docs/skyline-v4.md)
    ways: { "taxi-2": [-25, 30], "fire-boat": [-25, 42], "sail-1": [-68, 118], "sail-2": [-40, 115], "taxi-1": [-37, 112], eight: [-37, 87], barge: [-9, 83], canoe: [-43, 93] }, fountain: 1430,
    // open paving that the farmers market may fill: x0, x1, z0, z1
    market: [[-93, -81, 151, 169], [-88, -67, 128, 147], [-62, -56, 162, 178]], gulls: [[-14, 20, 112, 0.2], [-4, 24, 104, -0.3], [60, 13, 62, 0.1], [70, 14, 54, -0.2], [-38, 14, 40, 0.35], [94, 14, 40, -0.1]],
    quays: {
      left: { lawns: [[6, 20, 5.2, 9.4, -3.6], [24, 38, 5, 9.6, -3.6], [106, 124, 5, 9.6, -3.6], [172, 188, 5, 9.6, -3.6], [196, 212, 5, 9.6, -3.6], [270, 292, 5, 9.6, -3.6], [320, 345, 5, 9.6, -3.6]], steps: [[78, 100], [138, 166], [230, 262]], tables: [[103, 8.4], [104, 5.8], [127, 8], [131, 6], [190, 6], [193, 8.4], [215, 6], [219, 8.4], [223, 6], [296, 7], [301, 5.6], [306, 8]], docks: [[178, 45], [272, 36]] },
      right: { drive: true, crossings: [38, 88, 176, 236, 330], lawns: [[6, 20, 5, 9.4, -3.6], [22, 36, 5, 9.6, -3.6], [90, 108, 5, 9.6, -3.6], [186, 204, 5, 9.6, -3.6], [270, 296, 5, 9.6, -3.6]], steps: [[134, 166]], tables: [[77, 6], [80, 8.4], [84, 6], [87, 8.4], [112, 5.8], [116, 8], [122, 6], [170, 7], [174, 5.4], [178, 8.2]], docks: [[98, 27], [170, 36], [280, 27]] },
      greens: [[-69, 283, 5.5, 9], [-66, 312, 4, 10], [-112, 254, 7, 5], [-83, 222, 7, 9], [-62, 218, 5, 8], [-164, 196, 8, 11]],
      square: [-112.2, -66, 136, 176], // between the library, Salesforce and the Mies pair
      plaza: { x0: 145, x1: 211, z0: 168, z1: 234, pool: [152.5, 198, 3.6] },
    },
    markets: [],
    // carriageways beside the points: x0, x1, z0, z1
    paths: [[-300, -49, 248.6, 251.4], [-62, -59.5, 266, 352], [-70, -59.5, 352, 360], [-73.5, -70.5, 206, 249], [-300, -50, 203.5, 206.5]],
    roads: [],
    // the green tower: where its front starts along the drive, metres from the bridge, and the x at which it ends; then its back corners
    front: [100, 125.5], back: [[125.5, 236], [76, 236]],
    // low roofs we look down on: a neighbourhood of brick on the left, quieter ones on the right
    lots: [
      [147.5, 169.5, 147, 166, 9, "brick", "loft", "#4d99a0", STORIES.court],
      [147.5, 164, 128, 143, 8, "tan", "chicago", "#c9dccf", STORIES.laundry],
      [78, 118, 288, 317, 22, "lime", "chicago", "#8fb3ae", STORIES.quiet],
      [80, 118, 268, 285, 34, "stone", "chicago", "#7fa9aa", STORIES.quiet],
      // seen in the gap between the green tower and the Thompson Center
      [146, 172, 288, 312, 13, "brick", "loft", "#c9dccf", STORIES.garden],
    ],
    // trees: x0, x1, z0, z1, how many
    crowds: [[-106, -54, 246, 266, 34], [146, 188, 169, 230, 70], [-100, -56, 118, 206, 40], [-140, -84, 92, 160, 26], [144, 172, 124, 167, 12]],
    beds: [[-100, 245.5, 9, 2, 0, 0], [-84, 245.5, 9, 2, 0, 0], [-68, 245.5, 9, 2, 0, 0], [155, 272, 8, 2, 0, 3], [-66, 236, 7, 1.8, 0, 2], [-82, 236, 7, 1.8, 0, 2], [154, 211.5, 11, 1.8], [168, 211.5, 11, 1.8]],
    stalls: [[-102, -62, 257, 7]],
    groves: [[-75, -63, 272, 330, 16], [146, 158, 262, 281, 18], [-174, -152, 182, 210, 16], [-60, -50, 188, 286, 12], [-158, -140, 150, 215, 12], [-94, -76, 208, 240, 13], [-69, -53, 209, 240, 12], [-140, -78, 78, 100, 14], [143, 232, 320, 350, 26], [80, 104, 400, 640, 22], [146, 149, 170, 192, 5], [170, 178, 201, 206, 5], [143.5, 146, 126, 166, 5]],
    glow: 1690, sunny: { x: 2470, y: 3285, k: 1 },
    // the roofline: nothing ordinary rises above this
    line: [[0, 809], [600, 853], [1200, 809], [1500, 853], [1690, 1084], [1840, 1172], [2270, 1172], [2300, 765], [2880, 743]],
    marks: [
      { make: salesforce, sx: 345, z: 196, keep: 3700 },
      { make: wolfEast, sx: 128, z: 285, keep: 3700 },
      { make: wolfWest, sx: 20, z: 226, keep: 3700 },
      { make: L.marina, sx: 1190, z: 470, keep: 1359 },
      { make: (x, z) => L.marina(x, z, 1), sx: 1030, z: 545, keep: 1282 },
      { make: L.wrigley, sx: 1350, z: 640, keep: 1194 },
      { make: L.blackSlab, sx: 1272, z: 790, keep: 1073 },
      { make: trump, sx: 1362, z: 1040, keep: 875 },
      { make: oneBennett, sx: 1448, z: 1330, keep: 842 },
      { make: L.tribune, sx: 1494, z: 880, keep: 1040 },
      { make: lakePoint, sx: 1506, z: 1260, keep: 919 },
      { make: lakeShore400, sx: 1566, z: 1420, keep: 842 },
      { make: L.hancock, sx: 694, z: 1500, keep: 809 },
      { make: oneChicago, sx: 902, z: 1160, keep: 831 },
      { make: palmolive, sx: 930, z: 940, keep: 963 },
      { make: L.boardOfTrade, sx: 800, z: 1000, keep: 963 },
      { make: L.carbide, x: 97, z: 700, keep: 1447 },
      { make: vista, sx: 1922, z: 1240, keep: 765 },
      { make: L.aquaTower, sx: 2222, z: 1080, keep: 765 },
      { make: prudential, sx: 2338, z: 1200, keep: 765 },
      { make: L.aon, sx: 2428, z: 1500, keep: 765 },
      { make: L.willis, sx: 2536, z: 1400, keep: 677 },
      { make: wacker311, sx: 2660, z: 1130, keep: 677 },
      { make: wacker110, sx: 2768, z: 960, keep: 699 },
      { make: L.crain, sx: 2418, z: 640, keep: 1238 },
      { make: jewelers, sx: 2632, z: 720, keep: 1172 },
      { make: wacker77, sx: 2086, z: 600, keep: 1300 },
      { make: thompson, x: 185, z: 253, keep: 3700 },
      { make: classic(F.miesSlab, 0, { k: 0.74, floors: 26, along: 1, name: "mies860" }), x: -71.8, z: 161.5, keep: 3700 },
      { make: classic(F.miesSlab, 0, { k: 0.74, floors: 26, name: "mies880" }), x: -65.5, z: 187.8, keep: 3700 },
      { make: classic(F.library, -31, { k: 0.52, floors: 8, bays: [3, 2], crests: 0.42 }), x: -95.5, z: 118.5, keep: 3700 },
      { make: classic(F.monadnock, -10, { k: 0.7, floors: 20, length: 42 }), x: -130, z: 123, keep: 3700 },
      { make: daleyCenter, x: 196, z: 181, keep: 3700 },
      { make: picasso, x: 162, z: 188, keep: 3700 },
    ],
  },
  phone: {
    W: 1170, H: 3100, top: 0,
    cam: { x: 62, y: 92, z: -200, f: 1750, pcx: 585, hy: 1290, yaw: -0.094, line: 118, leaves: 80, train2: 44, west: -105, near: {
      from: 312, to: 150, drop: 105,
      left: [[-46, 312], [-40, 290], [-31, 262], [-26, 232], [-26, 200], [-30, 165], [-41, 128], [-61, 93], [-90, 74], [-126, 68], [-180, 75], [-260, 93]],
      right: [[46, 312], [40, 285], [33, 255], [30, 225], [32, 195], [38, 164], [51, 135], [72, 113], [98, 102], [124, 98], [165, 100], [230, 111], [310, 126]],
    } },
    mart: [[-64, 270], [-60, 444]], taxis: [[4, 67, 1], [8, 158, -1]], boat: [6, 192], kayak: [12, 440], eight: [70, 56, -1], canoe: [24, 9, 1], barge: [42, 41],
    fire: [23, 101, 1], sails: [[-38, 88, 1], [66, 78, -1]], island: [-14, 18, { size: 4.1 }],
    ways: { "taxi-2": [-14, 22], "fire-boat": [-16, 37], "sail-1": [-53, 102], "sail-2": [-90, 99], "taxi-1": [-90, 96], eight: [-90, 71], barge: [42, 89], canoe: [9, 70] }, fountain: 1430,
    market: [[-64, -52, 139, 163]], gulls: [[-6, 24, 112, 0.2], [6, 28, 100, -0.3], [-20, 14, 60, 0.1], [-12, 16, 54, -0.2]],
    quays: {
      left: { lawns: [[6, 20, 5.2, 9.4, -3.6], [24, 38, 5, 9.6, -3.6], [106, 124, 5, 9.6, -3.6], [172, 188, 5, 9.6, -3.6], [196, 212, 5, 9.6, -3.6]], steps: [[78, 100], [138, 166], [228, 256]], tables: [[103, 8.4], [127, 8], [131, 6], [190, 6], [193, 8.4], [215, 6]], docks: [[178, 45]] },
      right: { drive: true, crossings: [38, 88, 176, 232], lawns: [[6, 20, 5, 9.4, -3.6], [22, 36, 5, 9.6, -3.6], [90, 108, 5, 9.6, -3.6], [178, 196, 5, 9.6, -3.6]], steps: [[130, 158]], tables: [[77, 6], [80, 8.4], [84, 6], [87, 8.4], [112, 5.8], [166, 6], [170, 8]], docks: [[98, 27], [150, 27]] },
      greens: [[-56, 283, 4, 9], [-55, 312, 3, 10], [-55, 200, 4.5, 8]],
      square: [-93.4, -54, 144, 168],
      plaza: { x0: 126, x1: 192, z0: 178.5, z1: 264.3, pool: [134, 228, 3.4] },
    },
    markets: [],
    paths: [[-300, -46, 248.6, 251.4], [-61, -59.5, 330, 352], [-300, -40, 206, 209]],
    roads: [],
    lots: [
      [129.5, 145, 160, 176, 9, "brick", "loft", "#4d99a0", STORIES.court],
      [129.5, 146, 129, 146, 8, "tan", "chicago", "#c9dccf", STORIES.laundry],
      [76, 101, 288, 317, 20, "lime", "chicago", "#8fb3ae", STORIES.quiet],
      [74, 101, 268, 285, 30, "stone", "chicago", "#7fa9aa", STORIES.quiet],
      [122, 146, 304, 322, 11, "brick", "loft", "#c9dccf", STORIES.garden],
    ],
    crowds: [[-62, -42, 246, 266, 16], [126, 156, 180, 262, 58], [-90, -44, 140, 208, 18], [126, 144, 124, 178, 10]],
    beds: [[-60, 245.5, 9, 2, 0, 0], [-47, 245.5, 7, 2, 0, 0], [128, 270, 8, 2, 0, 3], [129, 288, 8, 2, 0, 3], [133, 243, 9, 1.8], [145, 243, 9, 1.8]],
    stalls: [[-58, -44, 257, 3], [-62, -46, 180, 3]],
    groves: [[-60, -51, 272, 325, 12], [121, 133, 262, 298, 20], [-60, -47, 188, 205, 8], [-52, -42, 188, 286, 10], [-62, -48, 169, 190, 9], [-140, -54, 80, 118, 24], [130, 190, 320, 352, 30], [80, 104, 400, 640, 18], [126, 129, 184, 236, 6], [146, 156, 234, 239, 4]],
    front: [100, 111], back: [[111, 236], [70, 236]],
    glow: 726, sunny: { x: 960, y: 2990, k: 1.05 },
    line: [[0, 1156], [400, 1156], [600, 1218], [640, 1548], [900, 1620], [930, 1146], [1170, 1125]],
    marks: [
      { make: salesforce, sx: 128, z: 196, keep: 3700 },
      { make: wolfEast, sx: 30, z: 270, keep: 3700 },
      { make: L.marina, sx: 406, z: 470, keep: 1609 },
      { make: (x, z) => L.marina(x, z, 1), sx: 300, z: 530, keep: 1578 },
      { make: L.wrigley, sx: 514, z: 640, keep: 1517 },
      { make: L.blackSlab, sx: 462, z: 790, keep: 1424 },
      { make: trump, sx: 528, z: 940, keep: 1280 },
      { make: oneBennett, sx: 588, z: 1150, keep: 1249 },
      { make: L.tribune, sx: 616, z: 860, keep: 1383 },
      { make: lakeShore400, sx: 630, z: 1300, keep: 1249 },
      { make: oneChicago, sx: 346, z: 860, keep: 1197 },
      { make: L.hancock, sx: 266, z: 1500, keep: 1197 },
      { make: vista, sx: 836, z: 1100, keep: 1197 },
      { make: L.carbide, x: 97, z: 700, keep: 1520 },
      { make: L.aquaTower, sx: 972, z: 980, keep: 1197 },
      { make: L.willis, sx: 1075, z: 1250, keep: 1136 },
      { make: wacker77, sx: 902, z: 600, keep: 1599 },
      { make: thompson, x: 170.5, z: 285.5, keep: 3700 },
      { make: classic(F.miesSlab, 0, { k: 0.66, along: 1, name: "mies860" }), x: -47.5, z: 201, keep: 3700 },
      { make: classic(F.library, -38, { k: 0.42, floors: 8, bays: [3, 2], crests: 0.4 }), x: -71, z: 129, keep: 3700 },
      { make: daleyCenter, x: 175, z: 216, keep: 3700 },
      { make: picasso, x: 142, z: 211, keep: 3700 },
      { make: L.crain, sx: 1050, z: 640, keep: 1548 },
    ],
  },
};

const PLAYERS = [...["drummer", "kicker", "windmill", "jumper", "singer"].map((n) => `shadow-${n}`), "drummer", "kit", "kicker", "windmill", "jumper", "singer"].map((n) => `band-${n}`); // back to front
const BOATS = { boat: V.boat, "taxi-2": V.taxi, "fire-boat": (pen, x, z, way) => fireBoat(pen, x, z, way, { jets: false }), "sail-1": (pen, x, z, way) => sailboat(pen, x, z, way, { rig: "dinghy" }), "sail-2": sailboat, "taxi-1": V.taxi, eight: V.eight, canoe: V.canoe, barge: V.barge };
const berth = (v, n) => ({ "taxi-1": v.taxis[0], "taxi-2": v.taxis[1], "fire-boat": v.fire, "sail-1": v.sails[0], "sail-2": v.sails[1] })[n] ?? v[n];

export const LAYERS = ["sky", "lake", "river", "far", "fountain-arc", "fountain-splash", "middle", "loop", "right-bank", "lake-street", "train-2", "lake-street-front", "kayak", "riverfront", ...Object.keys(BOATS), "fire-boat-jets", "island", ...PLAYERS, ...Object.keys(V.PIECES), "foreground"];
// layers that move: they are cut out with their own position
export const MOVERS = ["fountain-arc", "fountain-splash", "kayak", ...Object.keys(BOATS), "fire-boat-jets", ...PLAYERS, "leaf-left-back", "leaf-right-back", "train", "leaf-left", "leaf-right", "train-2"];
// the boats whose reflection is drawn with the river; the others bring their own
export const MIRRORED = ["kayak", ...Object.keys(BOATS)].filter((n) => !/^(fire|sail)/.test(n));
export const MARGIN = 800; // movers are drawn this far past both picture edges
// which depth band a building belongs to
const BANDS = [["foreground", -999, 247], ["riverfront", 247, 560], ["loop", 560, 900], ["middle", 900, 1330], ["far", 1330, 9999]];

// it ends where the green tower has hidden it: from this side it never comes back into view
const line2 = (cam) => ({ x: cam.line, z1: V.bankAt(cam, cam.line), zEnd: 250, leaves: cam.leaves });
const PIECES = {
  ...V.PIECES,
  "lake-street": (pen) => K.lakeStreet(pen, line2(pen.cam)),
  "train-2": (pen) => K.secondTrain(pen, pen.cam.train2, pen.cam.line),
  "lake-street-front": (pen) => K.lakeStreetFront(pen, line2(pen.cam)),
};

function curve(pts, x) {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], clamp((x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])));
  return pts.at(-1)[1];
}

const cache = {};
export function scene(name) {
  if (cache[name]) return cache[name];
  const v = VIEWS[name], cam = new Camera({ ...v.cam, W: v.W, H: v.H, top: v.top, glow: v.glow, join: v.cam.line - 8 }), R = rng(name + "city");
  const bank = quay(cam, 1), at = (u) => bank.at(u, V.DRIVE[1] + 6.5), f0 = v.front[0];
  let f1 = f0;
  while (at(f1)[0] < v.front[1]) f1 += 0.5;
  const green = Array.from({ length: 67 }, (_, i) => at(lerp(f0, f1, i / 66)));
  const marks = [...v.marks, { make: () => L.wacker333(green, v.back), x: 1, z: green.at(-1)[1], keep: v.H }, { make: () => mart(...v.mart), x: 1, z: 270, keep: v.H }].map((m) => {
    const b = m.make(m.x ?? cam.xAt(m.sx, m.z), m.z), s = [[0, 2], [1, 2], [0, 3], [1, 3]].map(([i, j]) => cam.p(b.box[i], 0, b.box[j])[0]);
    return { ...b, mark: true, keep: m.keep, s0: Math.min(...s) - 6, s1: Math.max(...s) + 6 };
  });
  const lots = nearRoofs(v.lots), rows = [], list = [...marks];
  for (let z = 356; z < 2050; ) {
    const near = z < 300, d = near ? 34 : 44 + R() * 26 + z * 0.012;
    rows.push([z, z + d]);
    z += d + (z < 300 ? (rows.length % 2 ? 2 : 11) : 15 + R() * 5);
    if (z > 288 && z < 360) z = 356; // the L runs along this street
  }
  let id = 0;
  for (const [a, b] of rows)
    for (const side of [-1, 1]) {
      const edge = side < 0 ? cam.xAt(-120, b) : cam.xAt(v.W + 120, b), bank = side < 0 ? V.edgeAt(-1, a) + RW : V.edgeAt(1, b) - RW;
      let x = (side < 0 ? -62 : 77) + bank;
      while (side < 0 ? x > edge : x < edge) {
        const w = (a < 300 ? 13 : 17) + R() * (a < 300 ? 15 : 25) + a * 0.008, x0 = side < 0 ? x - w : x, x1 = x0 + w;
        x += side * (w + (R() < 0.75 ? 0.6 : 5 + R() * 8));
        if (R() < 0.03) continue; // an empty lot
        const split = b - a > 52 && R() < 0.5 && a > 300, cuts = split ? [[a, (a + b) / 2 - 0.5], [(a + b) / 2 + 0.5, b]] : [[a, b]];
        for (const [z0, z1] of cuts) {
          const key = `${name}-${id++}`, Q = rng(key + "h");
          if (a < 300) continue; // the near roofs are drawn by hand
          if (marks.some((m) => x0 < m.box[1] + 3 && x1 > m.box[0] - 3 && z0 < m.box[3] + 3 && z1 > m.box[2] - 3)) continue;
          const sx = [cam.p(x0, 0, z0)[0], cam.p(x1, 0, z0)[0], cam.p(x0, 0, z1)[0], cam.p(x1, 0, z1)[0]], s0 = Math.min(...sx), s1 = Math.max(...sx);
          if (s1 < -40 || s0 > v.W + 40) continue;
          const mid = clamp((s0 + s1) / 2, 0, v.W), limit = curve(v.line, mid);
          let zone = "tower", y;
          if (a < 300) (zone = "loft"), (y = null);
          else if (side < 0 && a < 640) (zone = Q() < 0.8 ? "loft" : "loop"), (y = lerp(limit + 150, cam.hy + 400, 0.12 + Q() * 0.7));
          else {
            zone = a < 900 && Q() < 0.7 ? "loop" : "tower";
            y = lerp(limit, cam.hy + 40, Q() ** (a > 900 ? 1.15 : 1.5) * 0.95);
          }
          let h = y === null ? (side < 0 ? 20 + Q() * 22 : 13 + Q() * 14) : cam.yAt(y, z0);
          if (zone === "loft" && y !== null) h = clamp(h, 14, 52);
          for (const m of marks) if (m.box[2] >= z0 && s1 > m.s0 && s0 < m.s1) h = Math.min(h, cam.yAt(m.keep, z0));
          h = Math.max(h, a > 1300 ? 26 : 9 + Q() * 9);
          // roofs we can look down on have somebody up there: nearly all on the left, some on the right
          const fun = Object.values(STORIES), look = h < cam.y - 28 && a < 900 && w < 34 && Q() < (side < 0 ? 0.9 : 0.08) ? { roof: fun[id % fun.length] } : {};
          list.push({ ...building(key, x0, x1, z0, z1, h, zone, cam.y, look), h, key });
        }
      }
    }
  // low quayside blocks at the foot of the Vista towers, which have no base of their own
  const [x0, x1, front] = marks.find((m) => m.name === "vista").box;
  [[-3, 27, 26, "white"], [28, 62, 44, "aqua"], [63, x1 - x0 + 4, 33, "stone"]].forEach(([a, b, h, mat], i) => {
    list.push({ ...building(`foot-${i}`, x0 + a, x0 + b, front - 26, front - 3, h, "loop", cam.y, { type: ["ribbon", "piers", "punched"][i], mat }), h, key: `foot-${i}` });
  });
  list.push(...lots);
  // Wolf Point keeps its shadow to itself: it would put out the Mart and the glow on the green tower
  const prisms = list.filter((b) => !/^(salesforce|wolf)/.test(b.name)).flatMap((b) => b.parts);
  list.push(...props(cam, v, [...marks, ...lots]));
  const sorted = sortBuildings(list, cam);
  // whatever stands on the pavement inside the curve of the green tower is nearer than its glass
  const g = sorted.findIndex((b) => b.plan), T3 = sorted[g].box, kerb = sorted.slice(0, g).filter(({ name, box: b }) => name === "prop" && b[0] > T3[0] - 14 && b[0] < T3[1] && b[2] < T3[3] && b[2] > T3[2] - 30);
  sorted.splice(g + 1, 0, ...kerb), kerb.forEach((b) => sorted.splice(sorted.indexOf(b), 1));
  const band = (b) => {
    const n = BANDS.find(([, a, c]) => b.box[2] >= a && b.box[2] < c)[0];
    return b.box[0] > cam.line && (n === "foreground" || n === "riverfront") ? "right-bank" : n; // beyond the second line, so behind it
  };
  return (cache[name] = { v, cam, list: sorted, prisms, rows, band });
}

export function count(name) {
  return scene(name).list.filter((b) => b.name !== "prop").length;
}

// on these the edge of a neighbour's shadow reads as a hole or a wedge cut out of the glass, or turns rust to teal
const CLEAR = new Set(["vista", "crain", "carbide", "daleyCenter", "library", "monadnock"]);
// the library's long front would only catch the sun edge-on; it gets a light of its own
const SUNS = { library: [-0.2, -1] };
/** Each building brings its own dice, so changing one never changes the next. */
function own(pen, b) {
  pen.R = rng(`${b.key ?? b.name}${b.box.map((n) => n.toFixed(1))}`);
  pen.cam.sink = b.level ? 0 : pen.cam.fall(b.box[2]);
  const all = pen.prisms;
  if (CLEAR.has(b.name)) pen.prisms = [];
  pen.sun = SUNS[b.name];
  drawParts(pen, b.parts);
  pen.cam.sink = null, pen.sun = undefined, pen.prisms = all;
}

/** Draw one layer on a transparent canvas, k device pixels to the unit. "reflections:canoe" is the river with that boat mirrored in it. */
export function layer(name, which, k = 1) {
  const S = scene(name), { v, cam } = S, mover = MOVERS.includes(which), pad = mover ? MARGIN : 0;
  const sheet = () => {
    const c = document.createElement("canvas");
    c.width = Math.round((v.W + pad * 2) * k), c.height = Math.round((v.H + v.top) * k);
    const x = c.getContext("2d", { willReadFrequently: true });
    x.scale(k, k), x.translate(pad, v.top);
    return x;
  };
  const ctx = sheet(), c = ctx.canvas, pen = new Pen(ctx, cam, { seed: name + which, prisms: S.prisms });
  const near = S.list.filter((b) => S.band(b) === which && !b.boat);
  if (which === "sky") V.sky(ctx, cam, v);
  else if (which === "lake") V.lake(pen);
  else if (which === "river" || which.startsWith("reflections:")) {
    pen.R = rng(name + "river");
    V.ground(pen, S.rows);
    const m = sheet();
    cam.mirror = true;
    const mp = new Pen(m, cam, { seed: "mirror", simple: true });
    for (const b of S.list) if (b.box[2] < 1500 && Math.abs((b.box[0] + b.box[1]) / 2) < (b.mark ? 400 : 190) && !b.dry && (!b.boat || b.fixed || which === `reflections:${b.boat}`)) {
      // the Mart stands back from the water; its picture is moved to the edge, or the bank would hide nearly all of it
      const step = b.name === "mart" ? 13 : 0;
      (cam.x -= step), own(mp, b), (cam.x += step);
    }
    mp.R = rng("lake street"); // the same dice in both passes
    K.lakeStreet(mp, line2(cam)), K.lakeStreetFront(mp, line2(cam));
    cam.mirror = false;
    V.water(pen, m.canvas);
    V.banks(pen, { ...v.quays, roads: v.roads, paths: v.paths });
  } else if (PIECES[which]) PIECES[which](pen);
  // a window counts only if nothing drawn later changes it: each remembers its pixel and its house
  const lights = [], pixel = ({ q }) => [...ctx.getImageData(Math.round(((q[0][0] + q[2][0]) / 2 + pad) * k), Math.round(((q[0][1] + q[2][1]) / 2 + v.top) * k), 1, 1).data];
  const keep = (b) => { for (const l of pen.lights.splice(0)) lights.push({ ...l, of: b.key ?? b.name, was: pixel(l) }); };
  keep({ name: which });
  for (const b of S.list) if (b.boat === which) own(pen, b), keep(b);
  for (const b of near) own(pen, b), keep(b);
  if (which === "foreground") {
    V.gulls(pen, v.gulls);
    sunny(ctx, v.sunny, v.W, v.H), ivyWall(ctx, v.sunny, v.W, v.H);
  }
  // from the train bridge to the lake, spaced evenly; the last one is where Lake Shore Drive crosses
  if (which === "loop") V.farBridge(pen, 830), V.farBridge(pen, 560);
  if (which === "middle") V.farBridge(pen, 1230);
  if (which === "far") V.farBridge(pen, 2040, true);
  keep({ name: which });
  return { canvas: c, lights: lights.filter((l) => pixel(l).every((n, i) => Math.abs(n - l.was[i]) < 4)).map(({ was, ...l }) => l) };
}

const inside = (poly, x, z) => poly.reduce((c, a, i) => { const b = poly.at(i - 1); return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c; }, false);

/** Trees and boats join the buildings so that walls can hide them. */
function props(cam, v, solid) {
  // every group rolls its own dice, so a change in one place moves nothing in another
  const out = [], dice = (key) => (R = rng("props " + key));
  let R;
  const stalls = (x, z, m) => v.market.some(([x0, x1, z0, z1]) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m);
  const outside = (x, z, m) => !stalls(x, z, m / 2) && (z > 260 || Math.abs(x - cam.line) > 15 + m) && !solid.some(({ box: b, name, plan, foot = plan }) => {
    if (foot) return inside(foot, x, z) || foot.some(([a, c]) => Math.hypot(a - x, c - z) < m + 1);
    const k = m + (name === "salesforce" ? 4 : name === "daleyCenter" ? 7 : 0); return x > b[0] - k && x < b[1] + k && z > b[2] - k && z < b[3] + k; });
  // the upper quay begins behind the riverwalk: nothing at street level may stand nearer the water
  const banksUp = [-1, 1].map((side) => [side, V.shore(cam, side, 14.5)]);
  const dry = (x, z) => z > 306 || banksUp.every(([side, l]) => {
    const c = l.reduce((m, p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); return d < m[0] ? [d, i] : m; }, [1e9, 0])[1], a = l[Math.max(0, c - 1)], b = l[Math.min(l.length - 1, c + 1)];
    return side * ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) > 0 || side * (x - a[0]) < -60;
  });
  // no tree (0.5) and no boat may stand in the way of the first line, nor anybody inside its bridge houses
  const B = V.bridge(cam), clearOfLine = (x, z, r) => !((r === 0.5 || r > 2) && z > B.z0 - 4 && z < B.z1 + 4 && x > cam.west && x < cam.join) && !(Math.abs(Math.abs(x - B.x) - B.trunnion - 4.5) < 6.5 && z > B.z0 - 11.5 && z < B.z1 + 10.5);
  // and no tree between us and the Mart's door
  const [m0, m1] = v.mart, door = cam.p((m0[0] + m1[0]) / 2, 0, (m0[1] + m1[1]) / 2), gap = (34 * cam.f) / door[2] / 2.6;
  const hidesDoor = (x, z, r) => { if (r !== 0.5 || x > 0 || z < 262 || z > door[2] + cam.z) return false; const p = cam.p(x, 0, z); return Math.abs(p[0] - door[0]) < gap + (3.4 * cam.f) / p[2] && p[1] - (9 * cam.f) / p[2] < door[1] + 8; };
  // nor anything that overlaps the Picasso in the picture, before it or behind
  const art = solid.find((b) => b.name === "picasso").box, spots = [0, 1].flatMap((i) => [2, 3].map((j) => cam.p(art[i], 0, art[j]))), ax = spots.map((p) => p[0]), ay = spots.map((p) => p[1]);
  const onArt = (x, z, r) => { const p = cam.p(x, 0, z), k = cam.f / p[2], w = (r === 0.5 ? 4 : 1.6) * k; return z < 300 && p[0] > Math.min(...ax) - w && p[0] < Math.max(...ax) + w && p[1] > Math.min(...ay) - 11 * k && p[1] - (r === 0.5 ? 9 : 2) * k < Math.max(...ay); };
  // nor a tree before the library's doors
  const [la, lb] = solid.find((b) => b.name === "library").foot.map((p) => cam.p(p[0], 0, p[1]));
  const hidesLibrary = (x, z, r) => { if (r !== 0.5 || z > 130) return false; const p = cam.p(x, 0, z), k = cam.f / p[2], t = (p[0] - la[0]) / (lb[0] - la[0]); return t > -0.05 && t < 1.05 && p[1] - 5 * k < lerp(la[1], lb[1], t); };
  // nor a tree before the stalls, the cart, the truck or the light posts of the market
  const fair = market(v.market), goods = fair.flatMap(({ box: [x0, x1, z0, z1] }) => (x1 - x0 > 1 ? [[x0, x1, z0, 3]] : []));
  for (const [x0, x1, z0, z1] of v.market.slice(v.market.length > 1 ? 1 : 0, 2)) goods.push([x0 - 0.2, x0 + 0.2, z1 - 0.2, 4.4], [x1 - 0.2, x1 + 0.2, z1 - 0.2, 4.4], [(x0 + x1) / 2 - 0.2, (x0 + x1) / 2 + 0.2, z0 + 4.1, 4.4]);
  const seen = goods.map(([x0, x1, z, h]) => { const a = cam.p(x0, 0, z), b = cam.p(x1, h, z); return [a[0], b[0], b[1], a[1], z]; });
  const hidesMarket = (x, z, y, r) => { const [l, m, t, b] = crown(cam, x, z, y, r); return seen.some(([x0, x1, y0, y1, w]) => z < w && m > x0 && l < x1 && t < y1 && b > y0); };
  const add = (x, z, r, draw) => clearOfLine(x, z, r) && !hidesDoor(x, z, r) && !onArt(x, z, r) && !hidesLibrary(x, z, r) && out.push({ name: "prop", box: [x - r, x + r, z - r, z + r], parts: [{ ...prism([[x, z], [x + 1, z], [x, z + 1]], 0, 1), draw }] });
  const row = (side, z) => {
    const x = V.edgeAt(side, z) + side * (7 + R() * 3), r = 2.5 + R() * 1.4;
    if (R() < 0.78) add(x, z, 0.5, (pen) => tree(pen, x, z, -3.6, r));
  };
  for (const side of [-1, 1]) { dice("row" + side); for (let z = side < 0 ? 352 : 355; z < 900; z += 8 + R() * 7) row(side, z); }
  const G = rng("behind the bridge");
  for (let z = 272; z < 352; z += 8 + G() * 5) for (const side of [-1, 1]) {
    if (z < 314) continue;
    const x = V.edgeAt(side, z) + side * (7 + G() * 3), r = 2.4 + G() * 1.2;
    add(x, z, 0.5, (pen) => tree(pen, x, z, -3.6, r));
  }
  for (let z = 318; z < 350; z += 10 + G() * 9) { const x = V.edgeAt(1, z) + V.DRIVE[1] - 1.4; add(x, z, 2, (pen) => V.car(pen, x, z, 0, rng("e" + z), false)); }
  dice("strollers");
  for (let i = 0; i < 170; i++) {
    const z = V.NEARZ + 450 * R() ** 1.4, side = R() < 0.5 ? -1 : 1, x = V.edgeAt(side, z) + side * (1.5 + R() * 9);
    add(x, z, 0.3, (pen) => person(pen, x, z, -3.6));
  }
  dice("umbrellas");
  for (let z = 372; z < 520; z += 7 + R() * 3) {
    const x = V.edgeAt(-1, z) - 4 - R() * 2;
    if (R() < 0.6) add(x, z, 1, (pen) => V.umbrella(pen, x, z, -3.6));
  }
  // the drive along the right bank, and the cross street under the tracks
  dice("far cars");
  for (let z = 206; z < 900; z += 9 + R() * 16) {
    const x = V.edgeAt(1, z) + V.DRIVE[1] - 2.4;
    if (z < 350) continue; // the crossing
    add(x + 1, z + 2, 2, (pen) => V.car(pen, x, z, 0, rng("c" + z), false));
  }
  dice("far trees");
  for (let z = V.NEARZ; z < 1500; z += z < 800 ? 13 : 22) {
    const x = V.edgeAt(1, z) + 27, r = 2.2 + R() * 1.1;
    if (R() < 0.8) add(x, z, 0.5, (pen) => tree(pen, x, z, 0, r));
  }
  dice("cross street");
  for (let x = 84; x < 260; x += 7 + R() * 9) {
    const z = 343 + (R() < 0.5 ? 0 : 5);
    add(x, z, 2, (pen) => V.car(pen, x, z, 0, rng("d" + x), true));
  }
  for (let x = cam.west + 40; x < B.x - B.trunnion - 14; x += 6 + G() * 5) for (const z of [243.5, 262]) {
    const px = x + G() * 4, pr = 1.5 + G() * 0.5;
    if (G() < 0.62) add(px, z, 1, (pen) => tree(pen, px, z, 0, pr));
  }
  for (const [x0, x1, z0, z1, n] of v.groves) for (let i = 0; i < n; i++) {
    dice(`grove ${x0} ${z0} ${i}`);
    const x = lerp(x0, x1, R()), z = lerp(z0, z1, R()), r = 2.2 + R() * 1.6, px = x + 4 * (R() - 0.5), pz = z - 3;
    if (outside(x, z, 3) && dry(x, z) && !hidesMarket(x, z, 0, r)) add(x, z, 0.5, (pen) => tree(pen, x, z, 0, r));
    if (outside(px, pz, 1.5) && dry(px, pz)) add(px, pz, 0.3, (pen) => person(pen, px, pz, 0));
  }
  // the near reach: planting and people follow the curve of the quays
  for (const side of [-1, 1]) {
    const q = quay(cam, side);
    const along = (o, step, chance, fn) => {
      const l = V.shore(cam, side, o);
      dice(`along ${side} ${o}`);
      let need = 0;
      for (let i = 1; i < l.length; i++) {
        const [a, b] = [l[i - 1], l[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (; need < d; need += step * (0.75 + R() * 0.5)) if (R() < chance) fn(lerp(a[0], b[0], need / d), lerp(a[1], b[1], need / d));
        need -= d;
      }
    };
    const plan = v.quays[side < 0 ? "left" : "right"], steps = plan.steps.map(([a, b]) => [q.at(a, 10), q.at(b, 10)]);
    const clear = (x, z) => outside(x, z, 3) && steps.every(([a, b]) => Math.hypot(x - (a[0] + b[0]) / 2, z - (a[1] + b[1]) / 2) > Math.hypot(a[0] - b[0], a[1] - b[1]) / 2 + 1);
    along(7.2, 8, 0.72, (x, z) => { const r = 2 + R() * 1.1; if (clear(x, z) && !hidesMarket(x, z, -3.6, r)) add(x, z, 0.5, (pen) => tree(pen, x, z, -3.6, r)); });
    along(3.4, 2.4, 0.62, (x, z) => { const a = x + (R() - 0.5) * 2, w = z + (R() - 0.5) * 2; add(a, w, 0.3, (pen) => person(pen, a, w, -3.6)); });
    along(14.4, plan.drive ? 15 : 6.4, 0.8, (x, z) => { const r = 2.1 + R() * 1; if (clear(x, z) && !hidesMarket(x, z, 0, r)) add(x, z, 0.5, (pen) => tree(pen, x, z, 0, r)); });
    along(plan.drive ? 26.6 : 18, 3.4, 0.5, (x, z) => outside(x, z, 3) && add(x, z, 0.3, (pen) => person(pen, x, z, 0)));
    for (const [x, z, r, draw] of furniture(cam, side, plan)) if (outside(x, z, 0.5)) add(x, z, r, draw);
    if (plan.drive) along(28.8, 13, 0.8, (x, z) => { const r = 2.1 + R() * 1.1; if (Math.abs(x - cam.line) > 17) add(x, z, 0.5, (pen) => tree(pen, x, z, 0, r)); });
// a few parked at the kerb; the running lanes stay empty for the ones that move
    dice("kerb");
    if (plan.drive) for (let u = 14; u < q.length - 8; u += 7 + R() * 16) {
      const [a, b] = [q.at(u, V.DRIVE[1] - 1.3), q.at(u + 1, V.DRIVE[1] - 1.3)], dir = Math.atan2(b[1] - a[1], b[0] - a[0]), paint = Math.floor(R() * 6);
      if (Math.abs(a[0] - cam.line) > 13 && !plan.crossings.some((c) => Math.abs(u - c - 2) < 6)) add(a[0], a[1], 1, (pen) => V.carAt(pen, a[0], a[1], dir, paint));
    }
  }
  for (const [x0, x1, z0, z1, n] of v.markets) for (let i = 0; i < n; i++) {
    dice(`market ${x0} ${z0} ${i}`);
    const x = lerp(x0, x1, (i + 0.5) / n) + R(), z = lerp(z0, z1, R());
    if (outside(x, z, 1.6) && dry(x, z)) add(x, z, 1, (pen) => V.umbrella(pen, x, z, 0)), add(x + 1.6, z - 1, 0.3, (pen) => person(pen, x + 1.6, z - 1, 0));
  }
  for (const [x0, x1, z0, z1, n] of v.crowds) for (let i = 0; i < n; i++) {
    dice(`crowd ${x0} ${z0} ${i}`);
    const x = lerp(x0, x1, R()), z = lerp(z0, z1, R());
    const [px, pz, pr] = v.quays.plaza.pool;
    if (Math.max(Math.abs(x - px), Math.abs(z - pz)) < pr + 1.4) continue; // nobody in the pool
    if (outside(x, z, 1) && dry(x, z)) add(x, z, 0.3, (pen) => person(pen, x, z, 0));
  }
  for (const [x, z, w, d, y = 0, trees = 0] of v.beds) if (outside(x, z, 0.5) && dry(x, z)) {
    add(x, z, 1, (pen) => bed(pen, x, z, w, d, y, trees)); // y: beside the blocks, whose feet go down with the slope
    if (y) add(x + w * 0.5 + 2, z - 1, 0.3, (pen) => person(pen, x + w * 0.5 + 2, z - 1, y));
  }
  for (const [x0, x1, z, n] of v.stalls) for (let i = 0; i < n; i++) {
    dice(`stall ${x0} ${z} ${i}`);
    const x = lerp(x0, x1, (i + 0.5) / n), w = z + (R() - 0.5) * 0.8;
    if (!outside(x, w, 1.5) || !dry(x, w)) continue;
    add(x, w, 1, (pen) => stall(pen, x, w));
    for (let k = 0; k < 2; k++) { const px = x - 1.4 + R() * 3, pz = w - 2.2 - R() * 1.6; add(px, pz, 0.3, (pen) => person(pen, px, pz, 0)); }
  }
  for (const [x0, x1, z0, z1] of v.roads) for (let x = (dice(`road ${x0} ${z0}`), x0 + 4); x < x1 - 6; x += 7 + R() * 11) {
    const z = R() < 0.5 ? z0 + 1.2 : z1 - 3.2, seed = "r" + x;
    add(x + 2, z + 1, 2, (pen) => V.car(pen, x, z, 0, rng(seed), true));
  }
  const float = (name, draw, [x, z, way]) => (add(x, z, 4, (pen) => draw(pen, x, z, way)), Object.assign(out.at(-1), { boat: name, dry: /^(fire|sail)/.test(name) }));
  float("kayak", V.kayak, v.kayak);
  for (const [n, draw] of Object.entries(BOATS)) float(n, draw, berth(v, n));
  // not boats, but on layers of their own as well. fixed: its reflection stays in the river; dry: it has none, or draws its own
  const part = (name, draw, x, z, flag) => (add(x, z, 4, draw), Object.assign(out.at(-1), { boat: name, [flag]: true }));
  const [ix, iz, io] = v.island, [fx, fz, way] = v.fire, fall = v.fountain, stage = band(ix, iz, io);
  part("fire-boat-jets", (pen) => fireJets(pen, fx, fz, way), fx, fz, "dry");
  for (const l of stage.layers) part(l.name === "stage" ? "island" : `band-${l.name}`, l.draw, ix, iz, "fixed");
  const bank = V.edgeAt(-1, fall) - 5;
  part("fountain-arc", (pen) => U.fountainArc(pen, fall), bank, fall, "dry"), part("fountain-splash", (pen) => U.fountainSplash(pen, fall), bank, fall, "dry");
  add(bank, fall, 9, (pen) => U.fountainBase(pen, fall));
  // a small grove on the quay leaves the fountain its own clearing
  for (const d of [-106, 34, 52, 70, 88]) { const z = fall + d, x = V.edgeAt(-1, z) - 8; add(x, z, 0.5, (pen) => tree(pen, x, z, 0, 3.6)); }
  out.push(...fair);
  return out;
}
const RW = V.RIVER;

/** Numbers later animation needs, in picture pixels. */
export function data(name) {
  const { v, cam } = scene(name), P = (x, y, z) => cam.p(x, y, z).slice(0, 2).map((n, i) => +(n + (i ? v.top : 0)).toFixed(1)), t = V.TRAIN, B = V.bridge(cam), on = (x, y, z) => V.onBridge(cam, () => P(x, y, z));
  // each lane of Wacker Drive from far upriver round the corner: x, y in the picture, units per metre there, heading on screen in degrees
  const lane = (o) => {
    const far = Array.from({ length: 24 }, (_, i) => 900 - i * 25).filter((z) => z > V.NEARZ).map((z) => [V.edgeAt(1, z) + o, z]), l = [...far, ...V.shore(cam, 1, o)];
    return l.map(([x, z], i) => {
      const a = P(x, 0, z), b = l[i + 1] ? P(l[i + 1][0], 0, l[i + 1][1]) : a, c = l[i + 1] ? a : P(l[i - 1][0], 0, l[i - 1][1]);
      return [...a, +(cam.f / cam.p(x, 0, z)[2]).toFixed(2), +((Math.atan2(b[1] - c[1], b[0] - c[0]) * 180) / Math.PI).toFixed(1)];
    });
  };
  const edge = (side) => [...V.shore(cam, side).filter((_, i) => i % 6 === 0).reverse().map(([x, z]) => P(x, WATER, z)), ...[330, 430, 600, 850, 1200, 1700].map((z) => P(V.edgeAt(side, z), WATER, z))];
  return {
    size: [v.W, v.H + v.top], top: v.top, horizon: cam.hy + v.top, vanish: P(0, cam.y, 1e6),
    drive: { towards: lane(V.LANES.up), away: lane(V.LANES.down).reverse().map(([x, y, k, a]) => [x, y, k, +(a > 0 ? a - 180 : a + 180).toFixed(1)]) },
    river: [...edge(-1), ...edge(1).reverse()],
    // both ends are out of sight: behind Salesforce Tower and behind the green tower
    track: { from: on(cam.west - B.x, B.trainY, t.z0), to: on(cam.join - B.x, B.trainY, t.z0), carPx: +(on(t.length, B.trainY, t.z0)[0] - on(0, B.trainY, t.z0)[0]).toFixed(1) },
    // hinge of each leaf; the back truss turns about its own, a little further away
    bridge: {
      "leaf-left": on(-B.trunnion, 0, B.z0), "leaf-right": on(B.trunnion, 0, B.z0),
      "leaf-left-back": on(-B.trunnion, 0, B.z1), "leaf-right-back": on(B.trunnion, 0, B.z1), mid: on(0, B.track, B.z0),
    },
    island: P(v.island[0], WATER, v.island[1]),
    // the deck [middle x, y, half width, half height]; per player the point between the feet and the joints of the limbs
    band: stageData(v, cam),
    // per boat: how far its layer may shift along x from where it lies, [left, right]; its y stays the same
    ways: Object.fromEntries(Object.entries(v.ways).map(([n, l]) => { const [x, z] = berth(v, n), at = P(x, WATER, z)[0]; return [n, l.map((a) => +(P(a, WATER, z)[0] - at).toFixed(0))]; })),
    fountain: { arc: U.fountainPath(v.fountain).arc.map((p) => P(...p)), scale: +(cam.f / cam.p(0, 0, v.fountain)[2]).toFixed(3) }, // from the nozzle to the water
    jets: jetPaths(...v.fire).map((l) => l.filter((_, i) => i % 4 === 0).map((p) => P(...p))),
    ...Object.fromEntries(["kayak", ...Object.keys(BOATS)].map((n) => [n, P(berth(v, n)[0], WATER, berth(v, n)[1])])),
  };
}

function stageData(v, cam) {
  const pen = new Pen(null, cam, { seed: "pivots" }), b = band(v.island[0], v.island[1], v.island[2]), up = ([a, c]) => [+a.toFixed(1), +(c + v.top).toFixed(1)], rim = b.rim(pen).map(up);
  const deck = [0, 1].map((i) => [Math.min(...rim.map((p) => p[i])), Math.max(...rim.map((p) => p[i]))]);
  const players = Object.fromEntries(b.layers.filter((p) => p.pivots).map((p) => [p.name, { foot: up(p.foot(pen)), joints: Object.fromEntries(Object.entries(p.pivots(pen)).map(([k, q]) => [k, up(q)])) }]));
  return { deck: [...deck.map(([a, c]) => (a + c) / 2), ...deck.map(([a, c]) => (c - a) / 2)].map((n) => +n.toFixed(1)), players };
}

/** One car on Wacker Drive, u metres from the bridge along the near reach. lane: "up" comes towards us, "down" goes away. */
export function driveCar(pen, lane, u, paint = 0) {
  const q = quay(pen.cam, 1), o = V.LANES[lane], a = q.at(u, o), b = q.at(u + 1, o);
  V.carAt(pen, a[0], a[1], Math.atan2(b[1] - a[1], b[0] - a[0]) + (lane === "down" ? Math.PI : 0), paint);
}
