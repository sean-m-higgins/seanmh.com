/** Shapes a stencil cutter could manage in one go. Fill colour is the caller's. */

/** On screen or off, the drawing calls are the same. */
export type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export function polygon(context: Pen, points: readonly number[]): void {
  context.beginPath();
  context.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) context.lineTo(points[i], points[i + 1]);
  context.closePath();
  context.fill();
}

export function oval(context: Pen, x: number, y: number, rx: number, ry: number, turn = 0): void {
  context.beginPath();
  context.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  context.fill();
}

/** A star cut with scissors: `inner` close to 0 gives needles, close to `outer` a cog. */
export function star(
  context: Pen, x: number, y: number, outer: number, inner: number, points: number, turn: number, style: string,
): void {
  context.fillStyle = style;
  context.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 ? inner : outer;
    const angle = turn + (i * Math.PI) / points;
    context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  context.fill();
}
