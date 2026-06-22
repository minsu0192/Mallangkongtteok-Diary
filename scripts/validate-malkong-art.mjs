import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const release = process.argv.includes("--release");
const breeds = [
  "maltese", "toy-poodle", "siberian-husky", "welsh-corgi", "shiba", "golden-retriever",
  "cheese-cat", "tuxedo-cat", "russian-blue", "calico-cat", "white-rabbit", "snow-penguin"
];
const expressions = [
  "neutral", "happy", "delighted", "sleepy", "surprised",
  "expecting", "grumpy", "relaxed", "full", "flustered"
];

const failures = [];
let totalBytes = 0;

function check(condition, message) {
  if (!condition) failures.push(message);
}

function validateSvg(path) {
  try {
    const svg = readFileSync(path, "utf8");
    check(svg.includes('viewBox="0 0 512 512"'), `${path}: expected 512x512 viewBox`);
    check(!/<script\b/i.test(svg), `${path}: scripts are not allowed`);
  } catch {
    failures.push(`${path}: missing SVG source`);
  }
}

function validatePng(path, maxBytes) {
  try {
    const png = readFileSync(path);
    const size = statSync(path).size;
    totalBytes += size;
    check(png.subarray(1, 4).toString("ascii") === "PNG", `${path}: invalid PNG signature`);
    check(png.readUInt32BE(16) === 512 && png.readUInt32BE(20) === 512, `${path}: expected 512x512 PNG`);
    check([4, 6].includes(png[25]), `${path}: PNG must include an alpha channel`);
    check(size <= maxBytes, `${path}: ${size} bytes exceeds ${maxBytes} byte budget`);
  } catch {
    failures.push(`${path}: missing runtime PNG`);
  }
}

for (const id of breeds) {
  validateSvg(resolve(root, "art/malkongs", `${id}.svg`));
  validatePng(resolve(root, "src/assets/malkongs", `${id}.png`), 100_000);
}
for (const expression of expressions) {
  validateSvg(resolve(root, "art/faces", `${expression}.svg`));
  validatePng(resolve(root, "src/assets/faces", `${expression}.png`), 20_000);
}

check(totalBytes <= 1_000_000, `runtime art total ${totalBytes} bytes exceeds 1 MB budget`);

const manifest = readFileSync(resolve(root, "src/malkongArt.ts"), "utf8");
for (const id of breeds) {
  check(manifest.includes(`${JSON.stringify(id)}:`) || manifest.includes(`  ${id}:`), `manifest missing ${id}`);
}
for (const expression of expressions) {
  check(new RegExp(`\\n\\s*${expression}\\s*[\,\\n]`).test(manifest), `face manifest missing ${expression}`);
}

if (release) {
  check(!manifest.includes('artStatus: "review"'), "release blocked: artStatus is still review");
  check(manifest.includes('artStatus: "approved"'), "release blocked: no approved art status found");
}

if (failures.length > 0) {
  console.error("Malkong art validation failed:\n- " + failures.join("\n- "));
  process.exit(1);
}

console.log(`Malkong art valid: ${breeds.length} breeds, ${expressions.length} expressions, ${totalBytes} bytes${release ? ", release approved" : ""}.`);
