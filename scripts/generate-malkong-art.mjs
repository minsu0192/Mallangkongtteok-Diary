import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const sourceRoot = resolve(root, "art");
const runtimeRoot = resolve(root, "src/assets");

const breeds = [
  { id: "maltese", name: "말티즈", group: "dog-floppy", body: "#fff9ee", shade: "#eadfd2", accent: "#efc8bd", outline: "#755b52", feature: "cloud" },
  { id: "toy-poodle", name: "토이푸들", group: "dog-floppy", body: "#c98550", shade: "#a86439", accent: "#f0c49f", outline: "#684331", feature: "curls" },
  { id: "siberian-husky", name: "허스키", group: "dog-upright", body: "#9eafbf", shade: "#66798e", accent: "#fff8ed", outline: "#43515f", feature: "husky" },
  { id: "welsh-corgi", name: "웰시코기", group: "dog-upright", body: "#dc9a52", shade: "#b56b35", accent: "#fff2d7", outline: "#70472e", feature: "corgi" },
  { id: "shiba", name: "시바", group: "dog-upright", body: "#cb8247", shade: "#9d5731", accent: "#fff0d2", outline: "#663f2b", feature: "shiba" },
  { id: "golden-retriever", name: "리트리버", group: "dog-floppy", body: "#efc36f", shade: "#d39a4e", accent: "#fff0c7", outline: "#76512f", feature: "retriever" },
  { id: "cheese-cat", name: "치즈고양이", group: "cat", body: "#f2bd67", shade: "#d9843d", accent: "#fff1d8", outline: "#704936", feature: "cheese" },
  { id: "tuxedo-cat", name: "턱시도고양이", group: "cat", body: "#393740", shade: "#24232a", accent: "#fff8ed", outline: "#201f25", feature: "tuxedo" },
  { id: "russian-blue", name: "러시안블루", group: "cat", body: "#8595a5", shade: "#627282", accent: "#d9e1e7", outline: "#46525e", feature: "blue" },
  { id: "calico-cat", name: "삼색고양이", group: "cat", body: "#fff3df", shade: "#d98050", accent: "#4b4144", outline: "#74564b", feature: "calico" },
  { id: "white-rabbit", name: "흰토끼", group: "rabbit", body: "#fffaf2", shade: "#eadfe1", accent: "#f3b9c9", outline: "#876b73", feature: "rabbit" },
  { id: "snow-penguin", name: "눈펭귄", group: "penguin", body: "#8ea9c3", shade: "#607b98", accent: "#fff9ed", outline: "#465b72", feature: "penguin" }
];

const expressions = ["neutral", "happy", "delighted", "sleepy", "surprised", "expecting", "grumpy", "relaxed", "full", "flustered"];

function ensureDir(path) {
  mkdirSync(path, { recursive: true });
}

function save(path, contents) {
  ensureDir(dirname(path));
  writeFileSync(path, contents.replace(/[ \t]+$/gm, ""));
}

function rasterize(svgPath, pngPath, size = 512) {
  ensureDir(dirname(pngPath));
  execFileSync("magick", ["-background", "none", svgPath, "-resize", `${size}x${size}`, pngPath], { stdio: "inherit" });
}

function earMarkup(breed) {
  const { group, body, shade, accent, outline, feature } = breed;
  if (group === "rabbit") {
    return `<g stroke="${outline}" stroke-width="12" stroke-linejoin="round">
      <path fill="${body}" d="M142 187C107 136 103 48 143 35c42-13 62 73 57 154Z"/>
      <path fill="${body}" d="M312 189c-4-81 18-164 59-153 42 12 34 103-4 157Z"/>
      <path fill="${accent}" stroke="none" d="M145 158c-18-39-21-89-4-98 18-9 35 45 34 104Z"/>
      <path fill="${accent}" stroke="none" d="M338 164c1-58 19-112 36-102 18 10 11 61-10 99Z"/>
    </g>`;
  }
  if (group === "cat" || group === "dog-upright") {
    const wider = group === "dog-upright" ? 12 : 0;
    return `<g stroke="${outline}" stroke-width="12" stroke-linejoin="round">
      <path fill="${body}" d="M${124-wider} 199 120 83Q119 65 136 77l92 99Z"/>
      <path fill="${body}" d="M${388+wider} 199 392 83q1-18-16-6l-92 99Z"/>
      <path fill="${shade}" stroke="none" d="m139 143-7-43 48 55Z"/>
      <path fill="${shade}" stroke="none" d="m373 143 7-43-48 55Z"/>
    </g>`;
  }
  if (group === "dog-floppy") {
    const cloud = feature === "cloud" || feature === "curls";
    return `<g stroke="${outline}" stroke-width="12" stroke-linejoin="round">
      <path fill="${shade}" d="M142 167c-48-36-94-9-95 58-1 58 35 96 80 72 27-15 34-85 15-130Z"/>
      <path fill="${shade}" d="M370 167c48-36 94-9 95 58 1 58-35 96-80 72-27-15-34-85-15-130Z"/>
      ${cloud ? `<circle fill="${body}" cx="91" cy="184" r="29"/><circle fill="${body}" cx="421" cy="184" r="29"/>` : ""}
    </g>`;
  }
  return "";
}

function tailMarkup(breed) {
  const { group, body, shade, outline, feature } = breed;
  if (group === "penguin") return "";
  if (group === "rabbit") return `<circle cx="416" cy="365" r="48" fill="${body}" stroke="${outline}" stroke-width="12"/><circle cx="404" cy="350" r="17" fill="#fff" opacity=".45"/>`;
  if (["shiba", "corgi", "cheese"].includes(feature)) return `<path d="M392 341c78-44 100 29 57 58-28 19-57-4-33-27 12-11 20-2 13 6" fill="none" stroke="${outline}" stroke-width="38" stroke-linecap="round"/><path d="M392 341c72-38 86 23 53 45" fill="none" stroke="${body}" stroke-width="24" stroke-linecap="round"/>`;
  if (group === "cat") return `<path d="M395 344c75 5 76 99 2 91" fill="none" stroke="${outline}" stroke-width="34" stroke-linecap="round"/><path d="M395 344c62 8 62 77 5 77" fill="none" stroke="${body}" stroke-width="22" stroke-linecap="round"/>`;
  return `<path d="M388 342c78-50 106 28 53 69" fill="none" stroke="${outline}" stroke-width="48" stroke-linecap="round"/><path d="M388 342c67-40 85 21 45 58" fill="none" stroke="${shade}" stroke-width="32" stroke-linecap="round"/>`;
}

function patternMarkup(breed) {
  const { feature, shade, accent, outline } = breed;
  const marks = {
    cloud: `<g fill="#fff" opacity=".55"><circle cx="175" cy="169" r="24"/><circle cx="211" cy="150" r="27"/><circle cx="256" cy="145" r="29"/><circle cx="301" cy="150" r="27"/><circle cx="337" cy="169" r="24"/></g>`,
    curls: `<g fill="none" stroke="${shade}" stroke-width="11" stroke-linecap="round" opacity=".75"><path d="M150 176q26-31 51 0t52 0t52 0t53 0"/><path d="M137 331q25-29 49 0t49 0t49 0t49 0t48 0"/></g>`,
    husky: `<path fill="${shade}" d="M122 180q65-56 134 8 69-64 134-8l-34 92-76-35-24 49-24-49-76 35Z"/><path fill="${accent}" d="m166 181 66 34-34 44-55-17Zm180 0-66 34 34 44 55-17Z"/>`,
    corgi: `<path fill="${accent}" d="M217 139h78l-17 82 43 53-65 45-65-45 43-53Z"/><path fill="${accent}" d="M117 281q42 26 88 12l-25 47-60-18Zm278 0q-42 26-88 12l25 47 60-18Z"/>`,
    shiba: `<path fill="${accent}" d="M164 243q92 61 184 0l-19 109q-73 45-146 0Z"/><path d="M145 277q35 32 69 9M367 277q-35 32-69 9" fill="none" stroke="${shade}" stroke-width="14" stroke-linecap="round"/>`,
    retriever: `<path fill="${accent}" opacity=".78" d="M164 283q92 58 184 0l-22 96q-70 42-140 0Z"/>`,
    cheese: `<g fill="${shade}"><path d="m173 143 25 67 22-65Z"/><path d="m240 136 16 73 20-73Z"/><path d="m302 144-12 66 33-60Z"/></g>`,
    tuxedo: `<path fill="${accent}" d="M197 143h118l-19 80 46 83-86 80-86-80 46-83Z"/>`,
    blue: `<path fill="${accent}" opacity=".48" d="M160 278q96 45 192 0l-27 94q-69 34-138 0Z"/>`,
    calico: `<path fill="${shade}" d="M124 187q50-61 112-27l-18 92-91 17Z"/><path fill="${accent}" d="M302 143q75 8 89 80l-54 57-70-51Z"/><circle fill="${outline}" cx="348" cy="334" r="43"/>`,
    rabbit: `<path fill="${accent}" opacity=".32" d="M156 302q100 58 200 0l-23 85q-77 45-154 0Z"/>`,
    penguin: `<path fill="${accent}" d="M166 145q90-63 180 0l45 174q-38 92-135 104-97-12-135-104Z"/><path fill="${shade}" d="M119 233q-68 36-72 126 53-8 100-61Zm274 0q68 36 72 126-53-8-100-61Z"/><path fill="#f0a447" stroke="${outline}" stroke-width="8" d="m232 274 24-18 24 18-24 19Z"/>`
  };
  return marks[feature] ?? "";
}

function whiskerMarkup(group, outline) {
  if (group !== "cat") return "";
  return `<g fill="none" stroke="${outline}" stroke-width="7" stroke-linecap="round" opacity=".8"><path d="M178 279 95 263M177 297 91 305M334 279l83-16M335 297l86 8"/></g>`;
}

function bodySvg(breed) {
  const { body, shade, accent, outline, group, name } = breed;
  const mainBody = group === "penguin"
    ? `<path fill="url(#body)" stroke="${outline}" stroke-width="13" d="M256 102c-103 0-158 88-148 201 9 105 60 157 148 157s139-52 148-157c10-113-45-201-148-201Z"/>`
    : `<path fill="url(#body)" stroke="${outline}" stroke-width="13" d="M256 117c-117 0-174 88-159 203 13 102 70 140 159 140s146-38 159-140c15-115-42-203-159-203Z"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512" role="img" aria-label="${name} 말콩이">
  <defs>
    <linearGradient id="body" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#fff" stop-opacity=".3"/><stop offset=".18" stop-color="${body}"/><stop offset=".78" stop-color="${body}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="9"/></filter>
  </defs>
  ${tailMarkup(breed)}
  ${earMarkup(breed)}
  ${mainBody}
  ${patternMarkup(breed)}
  ${whiskerMarkup(group, outline)}
  <ellipse cx="166" cy="300" rx="30" ry="14" fill="#f3a9b7" opacity=".58"/>
  <ellipse cx="346" cy="300" rx="30" ry="14" fill="#f3a9b7" opacity=".58"/>
  <ellipse cx="207" cy="175" rx="56" ry="28" fill="#fff" opacity=".19" filter="url(#soft)"/>
  <path d="M180 421q76 24 152 0" fill="none" stroke="${outline}" stroke-width="10" stroke-linecap="round" opacity=".24"/>
</svg>`;
}

function faceSvg(expression) {
  const dark = "#3d3030";
  const mouth = "#b96772";
  const dotEyes = `<circle cx="213" cy="255" r="9" fill="${dark}"/><circle cx="299" cy="255" r="9" fill="${dark}"/>`;
  const lineEyes = `<path d="M199 255h28M285 255h28" stroke="${dark}" stroke-width="10" stroke-linecap="round"/>`;
  const eyeMap = {
    neutral: dotEyes,
    happy: lineEyes,
    delighted: dotEyes,
    sleepy: lineEyes,
    surprised: dotEyes,
    expecting: dotEyes,
    grumpy: lineEyes,
    relaxed: lineEyes,
    full: lineEyes,
    flustered: dotEyes
  };
  const mouthMap = {
    neutral: `<path d="M245 294q11 9 22 0" fill="none" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/>`,
    happy: `<path d="M238 291q18 24 36 0" fill="none" stroke="${mouth}" stroke-width="8" stroke-linecap="round"/>`,
    delighted: `<path d="M236 289q20 30 40 0" fill="${mouth}" stroke="${mouth}" stroke-width="6" stroke-linejoin="round"/>`,
    sleepy: `<path d="M247 299h18" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/>`,
    surprised: `<circle cx="256" cy="299" r="9" fill="none" stroke="${mouth}" stroke-width="7"/>`,
    expecting: `<path d="M248 294q8 7 16 0" fill="none" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/><circle cx="320" cy="234" r="5" fill="#f0c95f"/>`,
    grumpy: `<path d="M240 306q16-17 32 0" fill="none" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/>`,
    relaxed: `<path d="M244 294q12 11 24 0" fill="none" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/>`,
    full: `<path d="M239 293q17 18 34 0" fill="none" stroke="${mouth}" stroke-width="8" stroke-linecap="round"/>`,
    flustered: `<path d="M243 300h26" stroke="${mouth}" stroke-width="7" stroke-linecap="round"/><path d="M333 218q16 22 0 34-16-12 0-34Z" fill="#a9d6eb"/>`
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${eyeMap[expression]}${mouthMap[expression]}</svg>`;
}

for (const breed of breeds) {
  const svgPath = resolve(sourceRoot, "malkongs", `${breed.id}.svg`);
  const pngPath = resolve(runtimeRoot, "malkongs", `${breed.id}.png`);
  save(svgPath, bodySvg(breed));
  rasterize(svgPath, pngPath);
}

for (const expression of expressions) {
  const svgPath = resolve(sourceRoot, "faces", `${expression}.svg`);
  const pngPath = resolve(runtimeRoot, "faces", `${expression}.png`);
  save(svgPath, faceSvg(expression));
  rasterize(svgPath, pngPath);
}

const cards = breeds.map((breed, index) => {
  const x = 24 + (index % 4) * 250;
  const y = 70 + Math.floor(index / 4) * 300;
  return `<g transform="translate(${x} ${y})"><rect width="224" height="268" rx="28" fill="#fffaf3" stroke="#ead6c8" stroke-width="3"/><image href="../malkongs/${breed.id}.svg" x="12" y="8" width="200" height="200"/><image href="../faces/neutral.svg" x="12" y="8" width="200" height="200"/><text x="112" y="235" text-anchor="middle" font-family="sans-serif" font-size="19" font-weight="700" fill="#59433c">${breed.name}</text><text x="112" y="256" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#9a7b70">ART REVIEW</text></g>`;
}).join("");
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="1048" height="986" viewBox="0 0 1048 986"><rect width="1048" height="986" fill="#f7ebdf"/><text x="524" y="42" text-anchor="middle" font-family="sans-serif" font-size="28" font-weight="800" fill="#59433c">말콩이 12종 아트 검수 시트</text>${cards}</svg>`;
const sheetPath = resolve(sourceRoot, "review", "malkong-contact-sheet.svg");
save(sheetPath, sheet);
rasterize(sheetPath, resolve(sourceRoot, "review", "malkong-contact-sheet.png"), 1048);

console.log(`Generated ${breeds.length} breeds, ${expressions.length} expressions, and the review sheet.`);
