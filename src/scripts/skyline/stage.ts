// The skyline on one canvas: the layers back to front, each drawn at rest unless something in it moves.
import { band } from "./band";
import { boats } from "./boats";
import { drawbridge } from "./bridge";
import { dusk, NIGHTFALL } from "./dusk";
import { gulls } from "./gulls";
import { load, type Act, type Layer, type Picture, type View } from "./picture";
import { firstTrain, secondTrain } from "./trains";
import { traffic } from "./traffic";
import { river, spray } from "./water";

export async function open(view: View, size: number, signal: AbortSignal) {
  const { data, images } = await load(view, size, signal);
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { alpha: false })!;
  const [W, H] = data.size, k = size / W, layers: Record<string, Layer> = Object.fromEntries(data.layers.map((l) => [l.name, l]));
  canvas.width = size, canvas.height = Math.round(H * k);
  const draw = (name: string) => { const { x, y, w, h } = layers[name]; ctx.drawImage(images[name], x, y, w, h); };
  const picture: Picture = { view, data, ctx, k, images, scale: data.track.carPx / 134.4, draw };
  const paint = (acts: Record<string, Act>, t: number) => {
    ctx.setTransform(k, 0, 0, k, 0, 0);
    for (const { name } of data.layers) if (acts[name]) acts[name](t); else draw(name);
  };

  // Nothing moves above the fountain. That part is painted once and kept whole for the dusk; what the layers hold there is let go.
  const top = Math.floor((layers["fountain-arc"].y - 4) * k), second = secondTrain(picture);
  ctx.save(), ctx.rect(0, 0, size, top), ctx.clip(), paint({}, 0), ctx.restore();
  const day = await createImageBitmap(canvas, 0, 0, size, top);
  const plate = await (async () => {
    const c = new OffscreenCanvas(size, canvas.height - top), { x, y, w, h } = layers.back;
    c.getContext("2d")!.drawImage(images.back, x * k, y * k - top, w * k, h * k);
    return createImageBitmap(c);
  })();
  for (const l of data.layers) {
    const image = images[l.name], row = Math.floor(((top / k - l.y) / l.h) * image.height);
    if (row <= 0) continue;
    if (l.name !== "back") {
      images[l.name] = await createImageBitmap(image, 0, row, image.width, image.height - row);
      const cut = (row / image.height) * l.h;
      l.y += cut, l.h -= cut;
    }
    image.close();
  }

  // each heavy step in a frame of its own: the page is being scrolled while this happens
  const breathe = () => new Promise((r) => setTimeout(r, 32));
  await breathe();
  const evening = dusk(picture, day, top);
  await breathe();
  const water = river(picture, plate, top), cars = traffic(picture), birds = gulls(picture), fleet = boats(picture), train = firstTrain(picture), bridge = drawbridge(picture, train.free), { arc, scale } = data.fountain;
  const acts: Record<string, Act> = {
    back(t) { water(t), cars.road(t); },
    "fountain-arc"(t) { draw("fountain-arc"), spray(ctx, arc, 0.5 * scale, t); },
    "lake-street-front"(t) { second(t), draw("lake-street-front"); },
    island: band(picture),
    "bridge-back"(t) { draw("bridge-back"), bridge.behind(t); },
    train: train.act,
    "bridge-front"(t) { bridge.front(t), draw("bridge-front"); },
    ...fleet.acts,
    foreground(t) { draw("foreground"), cars.passing(t), birds(t); },
  };
  // Once in the dark, before anybody sees it: the first time costs a third of a second. The first frame paints over it.
  await breathe();
  evening.over(NIGHTFALL, 0, canvas.height);
  return {
    canvas,
    unseen(t: number) { fleet.unseen(t), evening.unseen(t); },
    /** Paint the moment t, but only the rows from a to b (0 to 1 of the height) that can be seen. */
    frame(t: number, a: number, b: number) {
      const first = Math.floor(a * canvas.height), from = Math.max(top, first), to = Math.min(canvas.height, Math.ceil(b * canvas.height));
      if (to > from) {
        ctx.save(), ctx.beginPath(), ctx.rect(0, from, size, to - from), ctx.clip();
        paint(acts, t);
        ctx.restore();
      }
      evening.over(t, Math.max(0, first), to);
    },
    close() {
      evening.close();
      for (const i of [plate, ...Object.values(images)]) i.close();
      canvas.width = canvas.height = 0; // iPhones keep the memory otherwise
    },
  };
}
