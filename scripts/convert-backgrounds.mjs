// Convert background PNG masters to WebP at build time.
// Full size (1080px, q80) for the scene. Settings previews use the small
// data-URI thumbnails in src/backgroundThumbnailImages.ts instead, so this
// script no longer generates CSS thumbnails that could drift from the
// actual displayed (v2) backgrounds. Outputs are gitignored.
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const assetsDir = path.resolve("src/assets");

const files = (await readdir(assetsDir)).filter((f) => f.endsWith(".png"));
let converted = 0;
for (const file of files) {
  const name = file.replace(/\.png$/, "");
  const src = path.join(assetsDir, file);
  const full = path.join(assetsDir, `${name}.webp`);
  const srcStat = await stat(src);
  const fresh = async (out) => {
    try { return (await stat(out)).mtimeMs >= srcStat.mtimeMs; } catch { return false; }
  };
  if (!(await fresh(full))) {
    await sharp(src).resize({ width: 1080, height: 1080, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 }).toFile(full);
    converted += 1;
  }
}
console.log(`backgrounds: ${files.length} masters, ${converted} converted to WebP`);
