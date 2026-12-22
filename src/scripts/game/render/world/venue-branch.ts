// A spruce branch, drawn once: twigs of needles under lumps of snow. The near
// trees wear it on every bough, which is where their ragged edges come from.

import * as THREE from "three/webgpu";

const WIDTH = 256;
const HEIGHT = 512;

/** Alpha is the outline; green is how much of it is snow. The stem runs up the middle from v = 0. */
export function branchTexture(rand: () => number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const g = canvas.getContext("2d")!;
  g.lineCap = "round";
  const jitter = (amount: number) => (rand() - 0.5) * amount;

  interface Twig { x: number; y: number; angle: number; length: number }
  const twigs: Twig[] = [{ x: WIDTH / 2, y: HEIGHT, angle: -Math.PI / 2, length: HEIGHT * 0.95 }];
  const PAIRS = 17;
  for (let i = 0; i < PAIRS; i++) {
    const t = (i + 0.4) / PAIRS;
    const spread = WIDTH * 0.62 * Math.sin(Math.PI * (0.16 + t * 0.8)) ** 0.8;
    for (const side of [-1, 1]) {
      twigs.push({
        x: WIDTH / 2, y: HEIGHT * (1 - t * 0.94) + jitter(12),
        angle: -Math.PI / 2 + side * (0.92 - t * 0.35 + jitter(0.22)), length: spread * (0.68 + rand() * 0.42),
      });
    }
  }
  const along = ({ x, y, angle, length }: Twig, t: number) =>
    [x + Math.cos(angle) * length * t, y + Math.sin(angle) * length * t + length * 0.1 * t * t] as const;

  // Needles, sweeping forward off every twig
  for (const twig of twigs) {
    const count = Math.round(twig.length / 2.6);
    for (let i = 0; i <= count; i++) {
      const [x, y] = along(twig, i / count);
      for (const side of [-1, 1]) {
        const angle = twig.angle + side * (0.6 + jitter(0.5));
        const reach = (13 + rand() * 11) * (1.1 - (i / count) * 0.45);
        g.strokeStyle = `rgb(${20 + rand() * 60}, 0, 0)`;
        g.lineWidth = 2.6;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
        g.stroke();
      }
    }
  }
  // Snow settles in soft lumps along the twigs, heaviest near the stem
  for (const twig of twigs) {
    const lumps = Math.round(twig.length / 8);
    for (let i = 0; i <= lumps; i++) {
      const t = i / lumps;
      if (rand() < 0.03 + t * 0.16) continue;
      const [x, y] = along(twig, t);
      const radius = (10 + rand() * 11) * (1.2 - t * 0.55);
      const [px, py] = [x + jitter(6), y + jitter(6)];
      const lump = g.createRadialGradient(px, py, radius * 0.45, px, py, radius);
      lump.addColorStop(0, "rgba(40, 255, 0, 1)");
      lump.addColorStop(1, "rgba(40, 255, 0, 0)");
      g.fillStyle = lump;
      g.beginPath();
      g.ellipse(px, py, radius, radius, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 4;
  return texture;
}
