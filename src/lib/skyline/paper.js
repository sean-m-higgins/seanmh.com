// Paper grain as a seamless grey tile (mid-grey = no change under "overlay").
import { rng } from "./core.js";

export function paper(size) {
  const c = document.createElement("canvas"), R = rng("paper");
  c.width = c.height = size;
  const ctx = c.getContext("2d"), img = ctx.createImageData(size, size), a = Float32Array.from({ length: size * size }, () => R() - 0.5);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const at = (i, j) => a[((y + j + size) % size) * size + ((x + i + size) % size)];
      const v = 128 + at(0, 0) * 46 + (at(1, 0) + at(0, 1) + at(1, 1) + at(2, 1) + at(-1, 1)) * 17;
      img.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  ctx.putImageData(img, 0, 0);
  // stray fibres
  for (let i = 0; i < 26; i++) {
    const x = 12 + R() * (size - 24), y = 12 + R() * (size - 24);
    ctx.strokeStyle = R() < 0.5 ? "rgba(90,90,90,.35)" : "rgba(190,190,190,.4)";
    ctx.lineWidth = 0.7;
    ctx.beginPath(), ctx.moveTo(x, y), ctx.quadraticCurveTo(x + R() * 8 - 4, y + R() * 8 - 4, x + R() * 16 - 8, y + R() * 16 - 8), ctx.stroke();
  }
  return c;
}
