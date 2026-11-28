import sharp from "sharp";
import { mkdir, stat } from "node:fs/promises";

// Close-up photographs of seven canvases, in filename order, one per frame.
// Portrait frames keep the whole photograph. Landscape and square frames take
// a crop of it: left/top/width are fractions of the original, and the height
// follows from the frame's aspect ratio. No retouching or recolouring.
// Originals in incoming/ are never modified. Astro makes the responsive output.
const root = new URL("../", import.meta.url);
const destination = new URL("src/assets/images/artwork/", root);
await mkdir(destination, { recursive: true });
const landscape = 1.6;
const square = 1;
const sources = [
  ["paint-1.jpeg", "01.webp"],
  [
    "paint-2.jpeg",
    "02.webp",
    { aspect: landscape, left: 0, top: 0.17, width: 1 },
  ],
  ["paint-3.jpeg", "03.webp"],
  [
    "paint-4.jpeg",
    "04.webp",
    { aspect: square, left: 0, top: 0.125, width: 1 },
  ],
  [
    "paint-5.jpeg",
    "05.webp",
    { aspect: square, left: 0.139, top: 0.458, width: 0.72 },
  ],
  [
    "paint-6.jpeg",
    "06.webp",
    { aspect: landscape, left: 0, top: 0.02, width: 1 },
  ],
  ["paint-7.jpeg", "07.webp", { aspect: landscape, left: 0, top: 0, width: 1 }],
];
const report = [];
for (const [original, asset, crop] of sources) {
  const source = new URL(`incoming/${original}`, root);
  const output = new URL(asset, destination);
  let image = sharp(source.pathname).rotate();
  if (crop) {
    const { width, height } = await sharp(source.pathname).metadata();
    const cropWidth = Math.round(width * crop.width);
    image = image.extract({
      left: Math.round(width * crop.left),
      top: Math.round(height * crop.top),
      width: cropWidth,
      height: Math.round(cropWidth / crop.aspect),
    });
  }
  const info = await image
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 88, effort: 6 })
    .toFile(output.pathname);
  const metadata = await sharp(output.pathname).metadata();
  if (metadata.exif || metadata.xmp || metadata.iptc || metadata.orientation) {
    throw new Error(`Unexpected metadata in ${asset}`);
  }
  report.push({
    asset,
    originalBytes: (await stat(source)).size,
    bytes: info.size,
    width: info.width,
    height: info.height,
  });
}
console.log(JSON.stringify(report, null, 2));
