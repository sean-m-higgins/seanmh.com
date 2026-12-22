// The big screens. Four stand along the hill, left and right in turn, so one is
// nearly always in view, all showing the same broadcast feed: a canvas redrawn only
// when something happens.

import * as THREE from "three/webgpu";
import { attribute, float, fract, positionGeometry, smoothstep, texture, uv, varying, vec2 } from "three/tsl";
import { formatScore } from "../../sim/scoring";
import type { Frame } from "../../sim/frame";
import type { GameEvent } from "../../sim/simulation";
import { describeTrick } from "../../sim/tricks";
import type { PartContext } from "../part";
import { COLORS, FLOOD_SPACING, signFont } from "../shared";
import { box, finish, lattice, merge } from "./venue-build";
import { addPlaced, instancedFrom, placeAttribute, standOnHill, type Spot } from "./venue-hill";

const WIDTH = 7.6;
const HEIGHT = 6.6;
const BOTTOM = 5.2;
const SCREEN_X = 18;
/** Turned in toward the pipe. */
const TOE_IN = 0.55;
/**
 * Tucked just behind a pylon, above the flags, and narrow enough to stand in
 * the gap before the next pylon's sightline: that keeps the picture clear from
 * the play camera from about seventy metres out until it leaves the frame.
 */
const BEHIND_PYLON = 8;
const PYLONS = [1, 3, 6, 8];

const PIXELS_X = 1024;
const PIXELS_Y = Math.round((PIXELS_X * HEIGHT) / WIDTH);
const HOLD_SECONDS = 4.5;
const BRIGHTNESS = 0.85;

export const screenSpots: readonly Spot[] = PYLONS.map((pylon, i) => {
  const side = i % 2 ? 1 : -1;
  return { x: side * SCREEN_X, localZ: pylon * FLOOD_SPACING - BEHIND_PYLON, turn: -side * TOE_IN };
});

const hex = (colour: number) => `#${colour.toString(16).padStart(6, "0")}`;

interface Card {
  title: string;
  /** Small line above the title. */
  kicker: string;
  /** Bottom left and right. */
  value: string;
  badge: string;
  accent: string;
}

const wrap = (words: string[], limit: number): string[] =>
  words.reduce<string[]>((lines, word) => {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= limit) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
    return lines;
  }, []);

/** Breaks a title into the most even lines, so the type can stay big. */
function titleLines(title: string): string[] {
  const most = title.length <= 10 ? 1 : title.length <= 20 ? 2 : 3;
  const words = title.split(" ");
  let limit = Math.max(...words.map((word) => word.length));
  while (wrap(words, limit).length > most) limit++;
  return wrap(words, limit);
}

/** Sets and returns the largest type, up to `size`, at which every line fits. */
function fit(g: CanvasRenderingContext2D, lines: string[], size: number, width: number): number {
  for (; ; size -= 6) {
    g.font = signFont(800, size);
    if (size <= 40 || lines.every((line) => g.measureText(line).width <= width)) return size;
  }
}

/** One layout for every card, so the feed reads as one broadcast. */
function draw(g: CanvasRenderingContext2D, { title, kicker, value, badge, accent }: Card): void {
  const [w, h] = [PIXELS_X, PIXELS_Y];
  const MARGIN = 64;
  const back = g.createLinearGradient(0, 0, w, h);
  back.addColorStop(0, "#0a0c1c");
  back.addColorStop(1, "#1a1c4a");
  g.fillStyle = back;
  g.fillRect(0, 0, w, h);
  g.fillStyle = accent;
  g.fillRect(0, h - 22, w, 22);
  g.fillRect(MARGIN, 66, 16, 50);

  g.textBaseline = "alphabetic";
  g.textAlign = "left";
  g.fillStyle = "#c3caea";
  g.letterSpacing = "5px";
  fit(g, [kicker], 56, w - MARGIN * 2 - 40);
  g.fillText(kicker, MARGIN + 40, 110);

  // The title sits centred between the kicker and the score
  const lines = titleLines(title);
  g.letterSpacing = "-5px";
  g.fillStyle = "#ffffff";
  const size = fit(g, lines, lines.length > 2 ? 164 : 236, w - MARGIN * 2);
  const leading = size * 0.98;
  const first = 386 - ((lines.length - 1) * leading) / 2 + size * 0.36;
  lines.forEach((line, i) => g.fillText(line, MARGIN - 6, first + i * leading));

  g.letterSpacing = "0px";
  g.fillStyle = "#e4e8ff";
  fit(g, [value], 128, w - MARGIN * 2 - (badge ? 300 : 0));
  g.fillText(value, MARGIN, h - 92);
  if (badge) {
    g.textAlign = "right";
    g.fillStyle = accent;
    fit(g, [badge], 168, 290);
    g.fillText(badge, w - MARGIN, h - 92);
  }
}

const IDLE: Card = { title: "seanmh.com", kicker: "HALFPIPE", value: "Night session", badge: "", accent: hex(COLORS.accentLight) };

export interface Screens {
  event(e: GameEvent, f: Readonly<Frame>): void;
  update(dt: number): void;
}

export function createScreens({ scene, u }: PartContext): Screens {
  const canvas = document.createElement("canvas");
  canvas.width = PIXELS_X;
  canvas.height = PIXELS_Y;
  const g = canvas.getContext("2d")!;
  const feed = new THREE.CanvasTexture(canvas);
  feed.colorSpace = THREE.SRGBColorSpace;
  feed.anisotropy = 8;
  const show = (card: Card) => {
    draw(g, card);
    feed.needsUpdate = true;
  };
  show(IDLE);
  /** Seconds until the idle card comes back. */
  let hold = Infinity;

  const STEEL = { color: 0x2c323f } as const;
  const parts = [
    box([WIDTH + 0.5, HEIGHT + 0.5, 0.5], [0, BOTTOM + HEIGHT / 2, -0.28], { color: 0x0c0e15 }),
    box([WIDTH + 0.6, 0.16, 0.7], [0, BOTTOM + HEIGHT + 0.32, -0.28], { color: 0xb9c6dc }),
  ];
  for (const x of [-WIDTH * 0.34, WIDTH * 0.34]) {
    parts.push(...lattice(0.9, 0.9, BOTTOM + HEIGHT, 6, 0.05, STEEL).map((bar) => bar.translate(x, 0, -1.05)));
  }
  // The picture itself is told apart by its glow
  parts.push(finish(new THREE.PlaneGeometry(WIDTH, HEIGHT).translate(0, BOTTOM + HEIGHT / 2, 0), { color: 0xffffff, glow: 1 }));
  const shape = merge(parts);
  const screens = instancedFrom(shape, screenSpots.length);
  screens.setAttribute("place", placeAttribute(screenSpots));

  const material = new THREE.MeshLambertNodeMaterial();
  const look = varying(attribute<"vec4">("finish", "vec4"));
  material.positionNode = standOnHill(u, attribute<"vec4">("place", "vec4"), positionGeometry);
  material.colorNode = look.rgb.mul(look.a.oneMinus());
  // Up close the picture breaks into its diodes
  const cell = fract(uv().mul(vec2(152, 132))).sub(0.5).length();
  const fine = smoothstep(0.5, 0.1, uv().x.mul(152).fwidth());
  const diode = smoothstep(0.62, 0.3, cell).mul(1.5).sub(1).mul(fine).add(1);
  material.emissiveNode = texture(feed, uv()).rgb.mul(diode).mul(look.a).mul(float(BRIGHTNESS));
  addPlaced(scene, screens, material);

  return {
    event(e, f) {
      // Launches and recoveries leave the last result up
      if (e.type === "launch" || e.type === "recover") return;
      hold = HOLD_SECONDS;
      const accent = hex(COLORS.accentLight);
      if (e.type === "drop") show({ title: "Dropping in", kicker: "HALFPIPE", value: "seanmh.com", badge: "", accent });
      else if (e.type === "over") show({ title: formatScore(f.score), kicker: "FINAL SCORE", value: "seanmh.com", badge: "", accent });
      else if (e.type === "land" && e.result.quality === "bail") {
        const { fault } = describeTrick(e.result, e.netRot, e.side, e.grab);
        show({ title: "Bail", kicker: "HALFPIPE", value: fault, badge: "×1", accent: "#f0a35e" });
      } else if (e.type === "land") {
        const { name, fault } = describeTrick(e.result, e.netRot, e.side, e.grab);
        const kicker = fault ? `SKETCHY · ${fault.toUpperCase()}` : "CLEAN";
        show({ title: name, kicker, value: `+${formatScore(e.points)}`, badge: `×${e.chain}`, accent });
      }
    },
    update(dt) {
      hold -= dt;
      if (hold > 0) return;
      hold = Infinity;
      show(IDLE);
    },
  };
}
