import { mulberry32 } from "../rng.ts";
import type { Inks } from "./inks.ts";
import { oval, polygon, type Pen } from "./shapes.ts";

/**
 * The house, cut from black paper. Each row of the crowd is drawn once into a
 * strip that repeats sideways, so a few hundred people cost a handful of image
 * draws per frame whatever the width of the screen.
 */

/** How wide a strip is before it repeats, in world units. */
export const STRIP_W = 1100;
/** Height of a strip above and below its baseline, for a person of size 1. */
export const STRIP_TOP = 140;
export const STRIP_BOTTOM = 60;

export interface StripStyle {
  seed: number;
  /** 1 is a person about 70 units across the shoulders. */
  size: number;
  /** Density of the smoke at chest height. Hats stay dark, so each row shows against the one behind. */
  smoke: number;
  /** Fraction of people on their feet with their arms up. */
  cheering: number;
  /** Which of two interleaved halves of the row this strip holds. */
  half: 0 | 1;
}


const HATS: readonly ((context: Pen) => void)[] = [
  // Fedora.
  (context) => {
    context.beginPath();
    context.moveTo(-17, -55);
    context.bezierCurveTo(-17, -74, -14, -84, -6, -83);
    context.quadraticCurveTo(1, -76, 7, -83);
    context.bezierCurveTo(14, -84, 17, -72, 18, -55);
    context.fill();
    oval(context, 0, -55, 32, 7.5, -0.1);
  },
  // Bare head, hair parted.
  (context) => polygon(context, [-15, -50, -16, -62, -6, -68, 8, -67, 15, -60, 14, -48]),
  // Flat cap, peak to one side.
  (context) => polygon(context, [-20, -52, -18, -67, 2, -72, 17, -65, 33, -53, 14, -50]),
  // Trilby pushed back.
  (context) => {
    context.beginPath();
    context.moveTo(-13, -56);
    context.bezierCurveTo(-14, -74, -6, -80, 3, -77);
    context.quadraticCurveTo(14, -75, 14, -56);
    context.fill();
    oval(context, 1, -57, 27, 7, 0.16);
  },
  // Pinned-up hair and a small hat.
  (context) => {
    oval(context, -2, -52, 17, 16);
    polygon(context, [-12, -64, 13, -70, 16, -64, -10, -58]);
  },
  // Bowler.
  (context) => {
    oval(context, 0, -60, 15, 13);
    oval(context, 0, -57, 27, 6);
  },
];

/** One spectator from the chest up, chin near y = -30. */
function person(context: Pen, random: () => number, cheering: boolean): void {
  const hat = HATS[Math.floor(random() * HATS.length)];
  const broad = 30 + random() * 8;
  context.beginPath();
  context.moveTo(-broad - 3, 62);
  context.quadraticCurveTo(-broad - 4, -10, -broad * 0.62, -17);
  context.lineTo(-9, -25);
  context.lineTo(9, -25);
  context.lineTo(broad * 0.62, -17);
  context.quadraticCurveTo(broad + 4, -10, broad + 3, 62);
  context.fill();
  context.fillRect(-7, -36, 14, 16);
  oval(context, 0, -44, 12.5, 16);
  hat(context);
  if (!cheering) return;
  // One arm or two, a fist or an open hand, never quite straight.
  for (const side of random() < 0.6 ? [-1, 1] : [random() < 0.5 ? -1 : 1]) {
    const reach = 74 + random() * 26;
    const spread = 6 + random() * 20;
    const elbowX = side * (broad + 6);
    const handX = side * (broad + spread - 8);
    polygon(context, [
      side * (broad - 14), -14, side * (broad + 2), 2, elbowX + side * 7, -42,
      handX + side * 6, -reach, handX - side * 6, -reach, elbowX - side * 7, -46,
    ]);
    if (random() < 0.5) oval(context, handX, -reach - 5, 9, 10);
    else polygon(context, [
      handX - 7, -reach + 4, handX - 11, -reach - 15, handX - 6, -reach - 16, handX - 3, -reach - 6,
      handX - 2, -reach - 22, handX + 3, -reach - 22, handX + 4, -reach - 6, handX + 9, -reach - 17,
      handX + 13, -reach - 14, handX + 7, -reach + 4,
    ]);
  }
}

export function cutStrip(style: StripStyle, inks: Inks, smokeInk: (density: number) => string, pixelScale: number): ImageBitmap {
  const { size } = style;
  const strip = new OffscreenCanvas(
    Math.round(STRIP_W * pixelScale), Math.ceil((STRIP_TOP + STRIP_BOTTOM) * size * pixelScale),
  );
  const context = strip.getContext("2d")!;
  context.fillStyle = inks("key");

  const seats = Math.round(STRIP_W / (58 * size) / 2) * 2;
  const pitch = STRIP_W / seats;
  const random = mulberry32(style.seed);
  for (let seat = style.half; seat < seats; seat += 2) {
    const x = (seat + 0.5 + (random() - 0.5) * 0.5) * pitch;
    const y = STRIP_TOP * size + (random() - 0.5) * 16 * size;
    const lean = (random() - 0.5) * 0.16;
    const scale = size * (0.92 + random() * 0.18);
    const flip = random() < 0.5 ? -1 : 1;
    const cheering = random() < style.cheering;
    const look = Math.floor(random() * 1e9);
    // People on the seam are drawn at both ends so the strip repeats cleanly.
    for (const wrap of [-STRIP_W, 0, STRIP_W]) {
      if (x + wrap < -90 * size || x + wrap > STRIP_W + 90 * size) continue;
      context.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
      context.translate(x + wrap, y);
      context.rotate(lean);
      context.scale(scale * flip, scale);
      person(context, mulberry32(look), cheering);
    }
  }
  const smoke = context.createLinearGradient(0, (STRIP_TOP - 34) * size, 0, (STRIP_TOP + 26) * size);
  smoke.addColorStop(0, smokeInk(0));
  smoke.addColorStop(1, smokeInk(style.smoke));
  context.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
  context.globalCompositeOperation = "source-atop";
  context.fillStyle = smoke;
  context.fillRect(0, 0, STRIP_W, (STRIP_TOP + STRIP_BOTTOM) * size);
  // A bitmap never changes, so the browser can leave it on the GPU.
  return strip.transferToImageBitmap();
}

/** Where the bulb sits on the photographer below. */
export const FLASHGUN = { x: 74, y: -72 };

/** A photographer at the apron behind a press camera, seen from behind, turned to the right. */
export function photographer(context: Pen): void {
  // Coat, collar up, elbows out to steady the camera.
  context.beginPath();
  context.moveTo(-78, 200);
  context.bezierCurveTo(-80, 90, -70, 36, -32, 24);
  context.lineTo(-24, 6);
  context.lineTo(18, 8);
  context.lineTo(30, 26);
  context.lineTo(56, 40);
  context.lineTo(60, 2);
  context.lineTo(80, 2);
  context.lineTo(86, 64);
  context.lineTo(64, 92);
  context.lineTo(66, 200);
  context.fill();
  // Head, then the fedora: pinched crown, brim snapped down in front.
  oval(context, -3, -14, 20, 25, 0.12);
  polygon(context, [12, -24, 24, -12, 16, 4, 4, 10]);
  context.beginPath();
  context.moveTo(-26, -30);
  context.bezierCurveTo(-26, -56, -20, -66, -8, -63);
  context.quadraticCurveTo(2, -55, 8, -64);
  context.bezierCurveTo(20, -64, 22, -46, 23, -33);
  context.fill();
  context.beginPath();
  context.moveTo(-46, -28);
  context.bezierCurveTo(-20, -40, 14, -42, 42, -27);
  context.bezierCurveTo(20, -24, -16, -20, -46, -28);
  context.fill();
  // Camera body, lens board, and the flashgun clamped to its side.
  polygon(context, [28, -34, 82, -38, 86, 8, 32, 11]);
  polygon(context, [84, -26, 104, -32, 106, 2, 86, -3]);
  context.fillRect(69, -66, 9, 70);
  oval(context, FLASHGUN.x, FLASHGUN.y, 24, 24);
}
