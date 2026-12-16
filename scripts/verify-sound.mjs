// Static loudness-budget check for src/soundEngine.ts.
// Run: node scripts/verify-sound.mjs
// Extracts the key gain constants from the source and verifies that no
// single cue peaks above the compressor threshold, so balance cannot
// silently break when someone tweaks a number.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/soundEngine.ts"), "utf8");
const num = (re, label) => {
  const m = src.match(re);
  if (!m) throw new Error(`not found: ${label}`);
  return Number(m[1]);
};
const db = (x) => (20 * Math.log10(x)).toFixed(1);

const master = num(/this\.master\.gain\.value = this\.enabled \? ([\d.]+)/, "master gain");
const musicGain = num(/this\.musicGain\.gain\.value = ([\d.]+)/, "music gain");
const ambienceGain = num(/this\.ambienceGain\.gain\.value = ([\d.]+)/, "ambience gain");
const thresholdDb = num(/compressor\.threshold\.value = (-[\d.]+)/, "compressor threshold");
const threshold = Math.pow(10, thresholdDb / 20);
const melody = num(/musicBoxNote\(midiToFreq\(note\), this\.nextStepTime, ([\d.]+) \* velocity\)/, "BGM melody gain");
const bearGain = num(/chocolateIceCream: \{ pitch: [\d.]+, gain: ([\d.]+)/, "bear gain");
const catGain = num(/donut: \{ pitch: [\d.]+, gain: ([\d.]+)/, "cat gain");

// Worst-case single SFX cue: intensity 1, loudest profile (rocket 1.08),
// cueGain 1, +7% gain jitter, layer sum 1.35 (fundamental+harmonics+
// sparkle, phases rarely align so this is conservative).
const cueVolume = (0.032 + 0.228) * 1.08 * 1.07;
const sfxPeak = cueVolume * 1.35 * master;
// BGM: melody partial sum 1 + 0.28 + 0.10 + 0.05, velocity max 1.14.
const bgmPeak = melody * 1.14 * 1.43 * musicGain;
// Character voices: cat/bear peak layer sums incl. strong boost.
const catPeak = (0.1 + 0.038 + 0.012 + 0.008) * 1.18 * master;
const bearPeak = (0.1 + 0.042 + 0.014 + 0.006) * 1.2 * master;
// Reward arpeggio peak (last note + root + tail overlap, conservative).
const rewardPeak = (0.1 + 0.026 + 0.008 + 0.045) * master;
// Ambience bed RMS: smoothed-noise buffer RMS ~= 0.264 (AR(0.96) of
// uniform +-0.04, x3.2), sea preset is the loudest bed.
const seaLevel = num(/sea: \{[^}]*level: ([\d.]+)/, "sea level");
const ambienceRms = 0.264 * seaLevel * ambienceGain;

const rows = [
  ["SFX cue (worst case)", sfxPeak],
  ["BGM melody note", bgmPeak],
  ["야옹이 voice (strong)", catPeak],
  ["곰돌이 voice (strong)", bearPeak],
  ["Reward arpeggio", rewardPeak],
  ["Ambience bed RMS (sea)", ambienceRms],
];
console.log(`master=${master} musicGain=${musicGain} ambienceGain=${ambienceGain} bearGain=${bearGain} catGain=${catGain}`);
console.log(`compressor threshold ${thresholdDb}dB = ${threshold.toFixed(3)}`);
for (const [label, peak] of rows) {
  console.log(`${label.padEnd(26)} peak ${peak.toFixed(3)}  (${db(peak)} dBFS)`);
}
let failed = false;
for (const [label, peak] of rows) {
  if (peak > threshold) { console.error(`FAIL: ${label} exceeds compressor threshold`); failed = true; }
}
// Balance guards: BGM must stay under a normal touch cue, ambience
// must stay a bed (at least 12dB under BGM peak).
const touchPeak = (0.032 + Math.pow(0.65, 1.45) * 0.228) * 0.5 * master;
console.log(`touch cue (intensity .65)  peak ${touchPeak.toFixed(3)}  (${db(touchPeak)} dBFS)`);
if (bgmPeak > touchPeak * 1.6) { console.error("FAIL: BGM too loud vs touch cue"); failed = true; }
if (ambienceRms > bgmPeak / 4) { console.error("FAIL: ambience bed too loud vs BGM"); failed = true; }
if (failed) process.exit(1);
console.log("OK: all peaks under threshold, balance guards pass");
