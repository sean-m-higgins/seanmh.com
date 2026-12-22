// What marks the course: padded boards between the crowd and the drop, and
// tall flags that show the wind.

import * as THREE from "three/webgpu";
import { Fn, attribute, cos, mix, normalLocal, positionGeometry, sin, smoothstep, step, texture, uv, vec2, vec3 } from "three/tsl";
import type { PartContext } from "../part";
import { COLORS, signFont } from "../shared";
import { HILL_SPAN, addPlaced, instancedFrom, placeAttribute, standOnHill, type Spot } from "./venue-hill";

/** The fence stands between the pylons and the crowd. */
export const FENCE_X = 11.8;
const BOARD_LENGTH = 5;
const BOARD_HEIGHT = 0.92;

const FLAG_X = 12.25;
const FLAG_SPACING = 20;
const FLAG_HEIGHT = 4.1;
const FLAG_WIDTH = 0.85;

/** Four boards on one sheet, one row each: the course, the site, and two quiet ones. */
function boardArt(): THREE.CanvasTexture {
  const [WIDTH, HEIGHT, ROWS] = [1024, 768, 4];
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext("2d")!;
  const row = HEIGHT / ROWS;
  const accent = `#${COLORS.accent.toString(16)}`;
  g.textAlign = "center";
  g.textBaseline = "middle";

  const panel = (i: number, back: string, front = "", text = "", font = "", spacing = "0px") => {
    g.fillStyle = back;
    g.fillRect(0, i * row, WIDTH, row);
    if (!text) return;
    g.fillStyle = front;
    g.font = font;
    g.letterSpacing = spacing;
    g.fillText(text, WIDTH / 2, (i + 0.54) * row);
  };
  panel(0, "#1b2350", "#eef2ff", "HALFPIPE", signFont(800, 124), "22px");
  panel(1, accent, "#ffffff", "seanmh.com", signFont(700, 112), "0px");
  panel(2, "#1b2350");
  panel(3, "#cfd8ea");
  // Chevrons point down the hill
  g.lineWidth = 26;
  for (const [i, colour] of [[2, accent], [3, "#1b2140"]] as const) {
    g.strokeStyle = colour;
    for (let x = 80; x < WIDTH; x += 144) {
      g.beginPath();
      g.moveTo(x - 32, i * row + 44);
      g.lineTo(x + 32, (i + 0.5) * row);
      g.lineTo(x - 32, (i + 1) * row - 44);
      g.stroke();
    }
  }
  const art = new THREE.CanvasTexture(canvas);
  art.colorSpace = THREE.SRGBColorSpace;
  art.anisotropy = 8;
  return art;
}

export function createCourse({ scene, rand, u }: PartContext): void {
  const place = attribute<"vec4">("place", "vec4");

  // --- Boards ---
  const boardSpots: Spot[] = [];
  const art: number[] = [];
  const ORDER = [0, 2, 1, 3];
  for (let i = 0; i < HILL_SPAN / BOARD_LENGTH; i++) {
    for (const side of [-1, 1] as const) {
      boardSpots.push({ x: side * FENCE_X, localZ: i * BOARD_LENGTH, turn: (-side * Math.PI) / 2 + (rand() - 0.5) * 0.05 });
      art.push(ORDER[(i + (side > 0 ? 2 : 0)) % ORDER.length]!);
    }
  }
  const board = new THREE.BoxGeometry(BOARD_LENGTH - 0.08, BOARD_HEIGHT, 0.14).translate(0, BOARD_HEIGHT / 2 - 0.04, 0);
  const boards = instancedFrom(board, boardSpots.length);
  boards.setAttribute("place", placeAttribute(boardSpots));
  boards.setAttribute("art", new THREE.InstancedBufferAttribute(new Float32Array(art), 1));
  const sheet = boardArt();
  const boardMaterial = new THREE.MeshLambertNodeMaterial();
  boardMaterial.positionNode = standOnHill(u, place, positionGeometry);
  boardMaterial.colorNode = Fn(() => {
    const row = attribute<"float">("art", "float");
    const print = texture(sheet, vec2(uv().x, uv().y.add(3).sub(row).div(4))).rgb.mul(0.85);
    // Wind-packed snow along the foot and the top edge
    const y = uv().y;
    const wander = sin(positionGeometry.x.mul(3.1).add(row.mul(5))).mul(0.03).add(sin(positionGeometry.x.mul(7.7)).mul(0.015));
    const drifted = smoothstep(0.13, 0.08, y.add(wander)).add(smoothstep(0.95, 0.965, y.add(wander)));
    const top = step(BOARD_HEIGHT - 0.05, positionGeometry.y);
    return mix(print, vec3(0.66, 0.74, 0.88), drifted.max(top).min(1));
  })();

  // --- Flags: cloth hangs from the pole along x and streams with the wind ---
  const flagSpots: Spot[] = [];
  for (let i = 0; i < HILL_SPAN / FLAG_SPACING; i++) {
    for (const side of [-1, 1]) flagSpots.push({ x: side * FLAG_X, localZ: (i + 0.5) * FLAG_SPACING, turn: side > 0 ? 0 : Math.PI });
  }
  const cloth = new THREE.PlaneGeometry(1, 1, 7, 14).translate(0.5, 0.5, 0);
  const flags = instancedFrom(cloth, flagSpots.length);
  flags.setAttribute("place", placeAttribute(flagSpots));
  const flagMaterial = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide });
  const out = positionGeometry.x;
  const up = positionGeometry.y;
  flagMaterial.positionNode = Fn(() => {
    // A feather flag: square foot, curved shoulder
    const width = smoothstep(1.04, 0.72, up).mul(0.86).add(0.14).mul(FLAG_WIDTH);
    const wind = u.time.mul(3.6).add(place.z.mul(1.7)).add(place.x);
    const ripple = out.mul(5.2).sub(wind).add(up.mul(2.4));
    const billow = sin(ripple).mul(0.13).add(sin(ripple.mul(2.1).add(1.3)).mul(0.04)).mul(out).toVar();
    normalLocal.assign(vec3(cos(ripple).mul(-0.62).mul(out), 0, 1).normalize());
    const lean = up.mul(up).mul(0.22);
    return standOnHill(u, place, vec3(out.mul(width).add(lean), up.mul(FLAG_HEIGHT - 0.35).add(0.45), billow));
  })();
  flagMaterial.colorNode = Fn(() => {
    const fold = up.add(out.mul(0.22));
    const indigo = vec3(0.1, 0.11, 0.75);
    const white = vec3(0.75, 0.8, 0.92);
    const night = vec3(0.012, 0.016, 0.05);
    const pole = smoothstep(0.07, 0.05, out);
    const body = mix(indigo, white, smoothstep(0.62, 0.625, fold).mul(smoothstep(0.7, 0.695, fold)));
    return mix(mix(body, night, smoothstep(0.86, 0.865, fold)), vec3(0.03), pole);
  })();
  // Thin cloth lets the floodlight behind it through
  flagMaterial.emissiveNode = vec3(0.012, 0.012, 0.07);

  addPlaced(scene, boards, boardMaterial);
  addPlaced(scene, flags, flagMaterial);
}
