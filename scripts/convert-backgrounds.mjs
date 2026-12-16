// Convert background PNG masters to WebP at build time.
// Full size (1080px, q80) for the scene, 320px thumbnails for settings
// previews. Outputs are gitignored; PNGs stay as source masters in the repo
// but are no longer referenced, so they don't enter the bundle.
import { readdir, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const assetsDir = path.resolve("src/assets");
const thumbsDir = path.join(assetsDir, "thumbs");
await mkdir(thumbsDir, { recursive: true });

const files = (await readdir(assetsDir)).filter((f) => f.endsWith(".png"));
let converted = 0;
for (const file of files) {
  const name = file.replace(/\.png$/, "");
  const src = path.join(assetsDir, file);
  const full = path.join(assetsDir, `${name}.webp`);
  const thumb = path.join(thumbsDir, `${name}.webp`);
  const srcStat = await stat(src);
  const fresh = async (out) => {
    try { return (await stat(out)).mtimeMs >= srcStat.mtimeMs; } catch { return false; }
  };
  if (!(await fresh(full))) {
    await sharp(src).resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 }).toFile(full);
    converted += 1;
  }
  if (!(await fresh(thumb))) {
    await sharp(src).resize({ width: 320, height: 320, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 }).toFile(thumb);
  }
}
console.log(`backgrounds: ${files.length} masters, ${converted} converted to WebP`);
