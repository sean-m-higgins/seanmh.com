#!/usr/bin/env node
// Brings an original into the site: 3840 wide at most, no metadata, grain kept.
//   node scripts/add-art.mjs incoming/original-ai-art/drift_ink_flow.jpg ink-flow
import sharp from "sharp";

const [from, slug] = process.argv.slice(2);
if (!from || !slug) throw new Error("usage: add-art.mjs <original> <slug>");
const out = `src/assets/art/${slug}.avif`;
const { width, height, size } = await sharp(from).resize({ width: 3840, withoutEnlargement: true }).avif({ quality: 82, effort: 6, chromaSubsampling: "4:4:4" }).toFile(out);
console.log(out, width, height, `${Math.round(size / 1000)} KB`);
