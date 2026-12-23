// The close-ups in the side sashes of a Chicago window, cut at build time from
// the one picture of the piece, so that they are sharp without loading it whole.
import type { APIRoute } from "astro";
import sharp from "sharp";
import { plan } from "../../lib/floors/facade.mjs";
import { PIECES } from "../../lib/floors/pieces.mjs";

const DENSITY = { desk: 2, tab: 2, phone: 3 };

export const getStaticPaths = () =>
  PIECES.flatMap(({ slug, details = [] }) =>
    details.flatMap((detail, i) => (["desk", "tab", "phone"] as const).map((kind) => ({ params: { file: `${slug}-${kind}-${i}` }, props: { slug, detail, i, kind } }))),
  );

export const GET: APIRoute = async ({ props }) => {
  const { slug, detail, i, kind } = props as { slug: string; detail: { x: number; y: number; zoom: number }; i: number; kind: keyof typeof DENSITY };
  const picture = sharp(`src/assets/art/${slug}.avif`), { width: W, height: H } = await picture.metadata();
  const l = plan(kind, W / H, 1), [, , aw] = l.art, [, , sw, sh] = l.sashes[i];
  // pixels of the picture for one unit of the window
  const k = W / (aw * detail.zoom), w = Math.min(W, sw * k), h = Math.min(H, sh * k);
  const within = (v: number, max: number) => Math.round(Math.max(0, Math.min(max, v)));
  const box = { left: within(detail.x * W - w / 2, W - w), top: within(detail.y * H - h / 2, H - h), width: Math.floor(w), height: Math.floor(h) };
  const body = await picture.extract(box).resize(Math.round(sw * DENSITY[kind]), Math.round(sh * DENSITY[kind])).avif({ quality: 62 }).toBuffer();
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "image/avif" } });
};
