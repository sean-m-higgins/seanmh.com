// Scene 3 · balcony — midday. The Russian blue sits among potted herbs on a
// small balcony and follows a white butterfly with its whole head; the tail
// tip curls. The city and a high summer sky beyond. Bars 9–12.

import {
  SIZE, WIDTH, LEFT, RIGHT, TAU, hex, css, mix, P, poly, rect, rrect, ellipse, blob, cel, ink, glow, vgrad, lgrad,
  pot, held, soft, grade, setLight, bush, vine, lavender, leaf, drift, gesture, smooth, span, clamp,
  shadeOf, lightOf, INK, rd, mul32,
} from './kit.js';
import { COATS, sit } from './cats.js';

const NOON = { x: 0.35, y: -0.94, warm: [255, 244, 214], cool: [80, 84, 130], k: 1 };
const RAIL_Y = 520, FLOOR_Y = 600;

function city(g, R) {
  g.fillStyle = vgrad(g, 0, FLOOR_Y, [[0, hex('#6fa6d6')], [0.6, hex('#a9cde6')], [1, hex('#e5eef0')]]);
  g.fillRect(LEFT, 0, WIDTH, FLOOR_Y + 40);
  // big summer clouds
  const cloud = (cx, cy, w) => {
    for (let k = 0; k < 9; k++) {
      const x = cx + rd(R, -w, w), y = cy + rd(R, -w * 0.25, w * 0.15), r = rd(R, w * 0.25, w * 0.45);
      g.fillStyle = css([250, 250, 252]); g.fill(ellipse(x, y, r, r * 0.8));
      g.fillStyle = css([206, 214, 232], 0.8); g.fill(ellipse(x + r * 0.15, y + r * 0.35, r * 0.85, r * 0.4));
    }
  };
  cloud(260, 170, 170); cloud(820, 120, 140); cloud(620, 300, 90);
  // the far city: pale towers
  let x = LEFT - 20;
  while (x < RIGHT) {
    const w = rd(R, 50, 110), h = rd(R, 90, 260);
    g.fillStyle = css(mix(hex('#b8c6d6'), hex('#dfe6ea'), R() * 0.5));
    g.fillRect(x, 560 - h, w, h + 60);
    g.fillStyle = css(hex('#e9eef2'), 0.8); g.fillRect(x, 560 - h, w * 0.3, h + 60);
    x += w + rd(R, -10, 4);
  }
  // nearer roofs and trees, warmer
  x = LEFT - 40;
  while (x < RIGHT) {
    const w = rd(R, 110, 200), h = rd(R, 50, 110);
    g.fillStyle = css(hex('#c98a6a'));
    g.fill(poly([[x, 620], [x, 590 - h], [x + w / 2, 560 - h], [x + w, 590 - h], [x + w, 620]]));
    g.fillStyle = css(hex('#e6d6c0')); g.fillRect(x + 8, 600 - h, w - 16, h + 20);
    x += w + rd(R, 20, 50);
  }
  for (let i = 0; i < 18; i++) {
    const tx = rd(R, LEFT, RIGHT), ty = rd(R, 520, 590);
    g.fillStyle = css(mix(hex('#6f9a4c'), hex('#a9c46a'), R())); g.fill(ellipse(tx, ty, rd(R, 30, 60), rd(R, 22, 40)));
  }
}

function balconyLayer(g, R) {
  setLight(NOON);
  g.drawImage(soft('balcony:city', 4, city), LEFT, 0);
  // the floor: warm terracotta tiles in perspective
  const fl = poly([[LEFT, FLOOR_Y], [RIGHT, FLOOR_Y], [RIGHT, SIZE], [LEFT, SIZE]]);
  g.fillStyle = vgrad(g, FLOOR_Y, SIZE, [[0, hex('#c97c55')], [1, hex('#b2643f')]]);
  g.fill(fl);
  g.save(); g.clip(fl);
  g.strokeStyle = css(hex('#e9c9a6'), 0.8); g.lineWidth = 3;
  let y = FLOOR_Y, step = 40;
  while (y < SIZE) { g.beginPath(); g.moveTo(LEFT, y); g.lineTo(RIGHT, y); g.stroke(); y += step; step *= 1.22; }
  for (let i = -12; i <= 12; i++) {
    g.beginPath(); g.moveTo(540 + i * 70, FLOOR_Y); g.lineTo(540 + i * 70 * 3.2, SIZE); g.stroke();
  }
  // a few tiles a shade different
  for (let k = 0; k < 14; k++) {
    g.fillStyle = css(R() < 0.5 ? hex('#d98a60') : hex('#a85a38'), 0.35);
    g.fill(ellipse(rd(R, LEFT, RIGHT), rd(R, FLOOR_Y + 40, SIZE), rd(R, 30, 60), rd(R, 10, 25)));
  }
  g.restore();
  // the wall the balcony hangs from, behind on the left edge? No: the railing.
  // a low wall below the railing, then iron railing on top
  const wall = rect(LEFT, RAIL_Y + 20, WIDTH, FLOOR_Y - RAIL_Y - 20);
  cel(g, wall, hex('#efe4d2'), { sd: 0, hd: 0 });
  g.fillStyle = vgrad(g, RAIL_Y + 20, FLOOR_Y, [[0, [255, 255, 255], 0], [1, [120, 90, 100], 0.25]]);
  g.fill(wall);
  ink(g, wall, 2.4);
  const iron = hex('#3e4a4a');
  g.lineCap = 'round';
  const top = rect(LEFT, 248, WIDTH, 14);
  cel(g, top, iron, { sd: 4, hd: 4, hi: hex('#7a8a86') }); ink(g, top, 2);
  for (let x = LEFT + 20; x < RIGHT; x += 54) {
    const bar = rect(x, 262, 9, RAIL_Y + 20 - 262);
    g.fillStyle = css(iron); g.fill(bar);
    g.fillStyle = css(hex('#7a8a86')); g.fillRect(x + 6, 262, 2, RAIL_Y + 20 - 262);
  }
  // a second rail, and a ring between the rails in every gap
  const low = rect(LEFT, 304, WIDTH, 8);
  cel(g, low, iron, { sd: 3, hd: 3, hi: hex('#7a8a86') }); ink(g, low, 1.6);
  for (let x = LEFT + 20; x < RIGHT; x += 54) ink(g, ellipse(x + 31.5, 283, 13, 13), 4.5, iron);
  // window boxes hung on the rail: herbs spilling over
  for (const [bx, w] of [[30, 300], [720, 330]]) {
    bush(g, mul32(bx), bx + w / 2, 196, w * 0.55, 80, { n: 70, L: 34, W: 13, lit: 0.6 });
    const box = rrect(bx, 230, w, 58, 6);
    cel(g, box, hex('#5d7f6a'), { sd: 10, hd: 6 }); ink(g, box, 2.4);
    vine(g, mul32(bx + 1), [[bx + 30, 270], [bx + 40, 330], [bx + 30, 400], [bx + 44, 470]], { every: 24, L: 28, W: 12 });
  }
  // pots on the floor: lavender left, a basil bush, a big leafy plant right
  const pot = (x, y, w, h, c) => {
    g.fillStyle = css([90, 40, 30], 0.35); g.fill(ellipse(x + 20, y + 4, w * 0.7, 14));
    const p = P(`M${x - w / 2} ${y - h} L${x + w / 2} ${y - h} L${x + w * 0.38} ${y} L${x - w * 0.38} ${y} Z`);
    cel(g, p, c, { sd: 18, hd: 10 }); ink(g, p, 2.4);
    const r = rrect(x - w / 2 - 8, y - h - 20, w + 16, 24, 5);
    cel(g, r, lightOf(c, 0.2), { sd: 6, hd: 5 }); ink(g, r, 2.4);
  };
  for (let i = 0; i < 14; i++) lavender(g, R, 140 + rd(R, -40, 40), 780, rd(R, 180, 270), rd(R, -0.4, 0.4));
  pot(140, 880, 170, 110, hex('#c56e3e'));
  bush(g, mul32(31), 360, 720, 120, 90, { n: 70, L: 40, W: 18, lit: 0.6, cols: [hex('#4f8a3a'), hex('#6fa648'), hex('#3f7a34'), hex('#8cc05a')] });
  pot(360, 830, 150, 100, hex('#d7895a'));
  // the big leafy plant at the far right, partly out of frame
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + rd(R, -1.3, 0.9);
    const L = rd(R, 160, 300);
    const sx = 1000, sy = 760;
    const ex = sx + Math.cos(a) * L, ey = sy + Math.sin(a) * L;
    const stem = new Path2D(); stem.moveTo(sx, sy); stem.quadraticCurveTo(sx + Math.cos(a) * L * 0.3, sy + Math.sin(a) * L * 0.8, ex, ey);
    ink(g, stem, 4, INK, 0.8); ink(g, stem, 2.2, hex('#5f8a3a'));
    leaf(g, ex, ey, a + rd(R, -0.5, 0.5), rd(R, 110, 160), rd(R, 42, 58), mix(hex('#3f7a3a'), hex('#7fae4a'), R()), { lit: R() < 0.5 ? 0.8 : 0, lw: 2.2 });
  }
  pot(1000, 900, 200, 140, hex('#b9653a'));
  // a watering can on the tiles at the front, its spout toward the lavender
  g.fillStyle = css([90, 40, 30], 0.35); g.fill(ellipse(545, 1010, 130, 18));
  const tin = hex('#e6c35a');
  const spout = new Path2D(); spout.moveTo(470, 980); spout.lineTo(372, 880);
  ink(g, spout, 22, INK); ink(g, spout, 17, tin); ink(g, P('M368 876 L376 884'), 44, INK); ink(g, P('M369 877 L375 883'), 39, lightOf(tin, 0.4));
  const handle = new Path2D(); handle.moveTo(612, 890); handle.bezierCurveTo(690, 880, 700, 980, 622, 990);
  ink(g, handle, 17, INK); ink(g, handle, 12, tin);
  const can = P('M462 1008 L472 868 L618 868 L628 1008 Z');
  cel(g, can, tin, { sd: 22, hd: 12 }); ink(g, can, 2.6);
  const band = rect(466, 930, 158, 12);
  g.save(); g.clip(can); g.fillStyle = css(shadeOf(tin, 1.2), 0.7); g.fill(band); g.restore();
  const lid = ellipse(545, 868, 73, 12);
  cel(g, lid, lightOf(tin, 0.3), { sd: 4, hd: 0 }); ink(g, lid, 2.4);
  const arch = new Path2D(); arch.moveTo(486, 866); arch.bezierCurveTo(500, 800, 590, 800, 604, 866);
  ink(g, arch, 15, INK); ink(g, arch, 10, tin);
}

/** The butterfly's flight: a slow figure-of-eight over the plants, continuous in s. */
function flight(s) {
  const u = TAU * s / 15;
  return [520 + 630 * Math.sin(u) + 40 * Math.sin(3.1 * u), 300 + 110 * Math.sin(2 * u + 0.6) + 18 * Math.sin(7 * u)];
}

function butterfly(ctx, x, y, s) {
  const flap = Math.abs(Math.sin(s * 14));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.2 * Math.sin(s * 3));
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side * (0.25 + 0.75 * flap), 1);
    const up = blob([[0, -2], [14, -22], [30, -18], [26, -2]]);
    const lo = blob([[0, 2], [20, 6], [18, 20], [6, 16]]);
    for (const w of [up, lo]) { ctx.fillStyle = css([252, 250, 236]); ctx.fill(w); ink(ctx, w, 1.4); }
    ctx.fillStyle = css([240, 200, 90], 0.9); ctx.fill(ellipse(22, -14, 4, 3));
    ctx.restore();
  }
  ink(ctx, P('M0 -10 L0 12'), 3);
  ink(ctx, P('M0 -10 Q-4 -20 -8 -24 M0 -10 Q4 -20 8 -24'), 1);
  ctx.restore();
}

export const balcony = {
  id: 'balcony',
  draw(ctx, s) {
    setLight(NOON);
    ctx.drawImage(held('balcony:layer', balconyLayer), LEFT, 0);
    ctx.drawImage(held('balcony:herbs', (g, R) => {
      for (const [x, y, k] of [[-270, 803, .9], [1320, 890, 1.15]]) {
        bush(g, R, x, y - 126 * k, 87 * k, 82 * k, { n: 68, L: 36, W: 11 });
        pot(g, x, y, 135 * k, 100 * k);
      }
    }), LEFT, 0);
    const [bx, by] = flight(s);
    // the cat sits at the right of centre, facing left (flipped), head up
    const cx = 760, cy = 900, k = 0.72;
    const hx = cx - 4 * k, hy = cy - 330 * k;
    const dx = bx - hx, dy = by - hy;
    const yaw = clamp(dx / 520, -0.55, 0.55);       // screen right = positive
    const tilt = clamp(dy / 1400, -0.25, 0.1);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = css([170, 110, 110], 0.5);
    ctx.fill(ellipse(cx - 10, cy + 6, 160, 24));
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    sit(ctx, COATS.blue, {
      flip: true, breath: 0.5 + 0.5 * Math.sin(TAU * s / 3.75),
      yaw: -yaw, tilt: tilt + 0.04 * drift(s, 6), look: [clamp(-dx / 60, -7, 7), clamp(dy / 80, -8, 4)], pupil: 0.3,
      tail: 0.6 * Math.sin(TAU * s / 5) + 0.4 * drift(s, 7.5), blink: gesture(s, 11.4, 11.8, 0.18),
      earL: 0.15 * gesture(s, 4, 4.6, 0.15), earR: 0.2 * gesture(s, 8.5, 9.1, 0.15),
    });
    ctx.restore();
    // the near basil, and the butterfly above it all
    butterfly(ctx, bx, by, s);
    grade(ctx, 'balcony', { x: 900, y: 0, r: 1100, warm: [255, 240, 200], wa: 0.35, cool: [110, 110, 160], ca: 0.2 });
  },
};
