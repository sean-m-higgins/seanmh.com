// The gulls hang on the wind, drift a little way and back, and now and then take a few wingbeats.
import type { Act, Picture, Point } from "./picture";

const TAU = Math.PI * 2;

export function gulls({ ctx, data }: Picture): Act {
  return (t) => {
    ctx.lineJoin = ctx.lineCap = "round";
    data.gulls.forEach(({ at: [x, y], wing, lean, ink }, i) => {
      // three slow swings that never come together again; all of them are at nothing in the still
      const swing = (beat: number) => Math.sin((TAU * t) / (beat + i * 3.7) + i * 1.9) - Math.sin(i * 1.9), drift = Math.cos((TAU * t) / (31 + i * 3.7) + i * 1.9);
      const u = x + swing(31) * wing * 4.5, v = y + (swing(23) + 0.5 * swing(13)) * wing * 1.5;
      const every = 11 + i * 2.3, s = (t + i * 4) % every - (every - 2.4), beats = s > 0 ? Math.sin((TAU * s) / 0.6) * Math.sin((Math.PI * s) / 2.4) : 0;
      const a = lean + 0.13 * (drift - Math.cos(i * 1.9)), c = Math.cos(a), n = Math.sin(a);
      // along the wing and up: the further out, the further it moves
      const p = (l: number, h: number): Point => { const q = h - beats * 0.62 * Math.abs(l / 1.5) ** 1.4 + beats * 0.1; return [u + (l * c - q * n) * wing, v + (l * n + q * c) * wing]; };
      const line = (points: Point[]) => { ctx.beginPath(); for (const q of points) ctx.lineTo(...q); };
      line([p(-1.5, -0.35), p(-0.8, -0.75), p(0, -0.18), p(0.8, -0.8), p(1.5, -0.45), p(0.75, -0.45), p(0.12, 0.2), p(-0.12, 0.2), p(-0.75, -0.42)]);
      ctx.closePath(), (ctx.fillStyle = "#fbf7e8"), ctx.fill(), (ctx.lineWidth = 1.2), (ctx.strokeStyle = ink), ctx.stroke();
      line([p(0, -0.3), p(0, 0.42)]), (ctx.lineWidth = wing * 0.24), (ctx.strokeStyle = "#f1ecd3"), ctx.stroke();
    });
  };
}
