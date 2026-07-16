import type { MalangSpeciesId } from "./malangSpecies";

export type SoundCue =
  | "touch"
  | "press"
  | "pull"
  | "release"
  | "spin"
  | "wall"
  | "floor"
  | "compressed"
  | "soapBubble"
  | "custardSqueeze"
  | "custardRetract"
  | "tongue"
  | "waxStrain"
  | "waxCrack"
  | "waxBreak"
  | "stickyStretch"
  | "rocketLaunch";

export type SoundOptions = {
  intensity?: number;
  pitch?: number;
  speciesId?: MalangSpeciesId;
};

const SOUND_ENABLED_KEY = "mallangkong:sound-enabled";
const MAX_VOICES = 8;

const CUE_COOLDOWNS: Record<SoundCue, number> = {
  touch: 55,
  press: 110,
  pull: 90,
  release: 90,
  spin: 150,
  wall: 100,
  floor: 120,
  compressed: 120,
  soapBubble: 80,
  custardSqueeze: 180,
  custardRetract: 180,
  tongue: 260,
  waxStrain: 120,
  waxCrack: 105,
  waxBreak: 700,
  stickyStretch: 85,
  rocketLaunch: 800
};

type SpeciesSoundProfile = {
  pitch: number;
  gain: number;
  sustain: number;
  sparkle: number;
  crunch?: "airy" | "crisp" | "dense" | "icing";
  material?: "elasticBall";
};

const DEFAULT_SOUND_PROFILE: SpeciesSoundProfile = { pitch: 1, gain: 1, sustain: 1, sparkle: 0.45 };
const SPECIES_SOUND: Record<MalangSpeciesId, SpeciesSoundProfile> = {
  potato: { pitch: 0.9, gain: 0.94, sustain: 1.08, sparkle: 0.22 },
  saltBread: { pitch: 1.08, gain: 0.9, sustain: 0.96, sparkle: 0.38 },
  beachBall: { pitch: 1, gain: 1, sustain: 0.72, sparkle: 0.24, material: "elasticBall" },
  peach: { pitch: 1.14, gain: 0.8, sustain: 1.02, sparkle: 0.62 },
  custard: { pitch: 0.86, gain: 0.98, sustain: 1.2, sparkle: 0.16 },
  soap: { pitch: 1.34, gain: 0.68, sustain: 0.76, sparkle: 0.86 },
  waterMochi: { pitch: 1.2, gain: 0.76, sustain: 0.94, sparkle: 0.92 },
  cloud: { pitch: 0.82, gain: 0.72, sustain: 1.34, sparkle: 0.12 },
  cottonCandy: { pitch: 1.28, gain: 0.9, sustain: 0.9, sparkle: 0.78, crunch: "airy" },
  greenApple: { pitch: 1.12, gain: 1.02, sustain: 0.82, sparkle: 0.58, crunch: "crisp" },
  chocolateIceCream: { pitch: 0.78, gain: 1.08, sustain: 1.15, sparkle: 0.2, crunch: "dense" },
  donut: { pitch: 0.94, gain: 0.98, sustain: 1.04, sparkle: 0.42, crunch: "icing" },

  crystalBall: { pitch: 1.32, gain: 0.74, sustain: 1.3, sparkle: 1 },
  rocket: { pitch: 0.72, gain: 1.08, sustain: 0.82, sparkle: 0.3 },
  fullMoon: { pitch: 1.18, gain: 0.72, sustain: 1.18, sparkle: 0.88 },
  clock: { pitch: 1.42, gain: 0.82, sustain: 0.68, sparkle: 0.64 },
  poop: { pitch: 0.82, gain: 1, sustain: 1.1, sparkle: 0.2 }
};
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getSoundEnabled() {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(SOUND_ENABLED_KEY) !== "false";
}

export function setSoundEnabled(enabled: boolean) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SOUND_ENABLED_KEY, enabled ? "true" : "false");
  soundEngine.setEnabled(enabled);
}

class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private enabled = getSoundEnabled();
  private voiceCount = 0;
  private readonly lastPlayed = new Map<SoundCue, number>();

  async unlock() {
    if (!this.enabled || typeof window === "undefined") return;
    const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!this.context) {
      this.context = new AudioContextClass();
      this.compressor = this.context.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 24;
      this.compressor.ratio.value = 3;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.24;
      this.master = this.context.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.compressor);
      this.compressor.connect(this.context.destination);
    }
    const resumePromise = this.context.state !== "running"
      ? this.context.resume().catch(() => undefined)
      : Promise.resolve();
    // A one-frame silent source is required to unlock Web Audio in several iOS/webview builds.
    const unlockSource = this.context.createBufferSource();
    const unlockGain = this.context.createGain();
    unlockSource.buffer = this.context.createBuffer(1, 1, this.context.sampleRate);
    unlockGain.gain.value = 0.0001;
    unlockSource.connect(unlockGain);
    unlockGain.connect(this.master!);
    unlockSource.start();
    await resumePromise;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(enabled ? 0.22 : 0.0001, now, enabled ? 0.02 : 0.012);
  }

  play(cue: SoundCue, options: SoundOptions = {}) {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      const master = this.master;
      if (!context || !master || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
      const nowMs = performance.now();
      if (nowMs - (this.lastPlayed.get(cue) ?? -Infinity) < CUE_COOLDOWNS[cue]) return;
      this.lastPlayed.set(cue, nowMs);

      const intensity = clamp(options.intensity ?? 0.65, 0.08, 1);
      const profile = options.speciesId ? SPECIES_SOUND[options.speciesId] : DEFAULT_SOUND_PROFILE;
      const pitch = clamp((options.pitch ?? 1) * profile.pitch, 0.62, 1.65);
      this.renderCue(cue, context.currentTime, intensity, pitch, profile);
    }).catch(() => undefined);
  }

  private voice(duration: number, build: (output: GainNode, now: number) => void) {
    const context = this.context;
    const master = this.master;
    if (!context || !master) return;
    this.voiceCount += 1;
    const output = context.createGain();
    output.gain.value = 1;
    output.connect(master);
    build(output, context.currentTime);
    window.setTimeout(() => {
      output.disconnect();
      this.voiceCount = Math.max(0, this.voiceCount - 1);
    }, duration * 1000 + 80);
  }

  private tone(output: AudioNode, now: number, frequency: number, endFrequency: number, duration: number, gainValue: number, type: OscillatorType = "sine") {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(35, frequency), now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, endFrequency), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), now + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.015);
  }

  private noiseBurst(output: AudioNode, now: number, duration: number, gainValue: number, highpass = 700) {
    const context = this.context!;
    const frames = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, frames, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2.8);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    filter.type = "highpass"; filter.frequency.value = highpass; filter.Q.value = 0.7;
    gain.gain.setValueAtTime(Math.max(0.0001, gainValue), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.buffer = buffer; source.connect(filter); filter.connect(gain); gain.connect(output);
    source.start(now); source.stop(now + duration);
  }

  private renderCue(cue: SoundCue, now: number, intensity: number, pitch: number, profile: SpeciesSoundProfile) {
    const cueGain: Record<SoundCue, number> = {
      touch: 0.5, press: 0.68, pull: 0.62, release: 0.9,
      spin: 0.46, wall: 0.78, floor: 0.92, compressed: 0.6,
      soapBubble: 0.44, custardSqueeze: 0.7, custardRetract: 0.4, tongue: 0.48,
      waxStrain: 0.56, waxCrack: 0.8, waxBreak: 1, stickyStretch: 0.58, rocketLaunch: 1
    };
    // Quiet touches stay tiny while hard throws grow noticeably. Each character
    // applies its own loudness, tail length, pitch, and bright overtone mix.
    const volume = (0.035 + Math.pow(intensity, 1.55) * 0.22) * profile.gain * cueGain[cue];
    const d = profile.sustain;
    const sparkle = profile.sparkle;
    const crunch = profile.crunch ?? "airy";
    const crackHighpass = crunch === "airy" ? 1650 : crunch === "crisp" ? 1120 : crunch === "dense" ? 460 : 820;
    const crackTone = crunch === "airy" ? 2250 : crunch === "crisp" ? 1680 : crunch === "dense" ? 760 : 1320;
    const breakPieces = crunch === "airy" ? 10 : crunch === "crisp" ? 7 : crunch === "dense" ? 6 : 9;
    const waxVolume = volume * (crunch === "airy" ? 0.68 : crunch === "crisp" ? 1.08 : crunch === "dense" ? 1.38 : 0.92);
    const definitions: Record<SoundCue, { duration: number; render: (output: GainNode) => void }> = {
      touch: { duration: 0.11 * d, render: (o) => { this.tone(o, now, 420 * pitch, 590 * pitch, 0.075 * d, volume); this.tone(o, now + 0.035, 610 * pitch, 760 * pitch, 0.055 * d, volume * sparkle * 0.42); } },
      press: { duration: 0.18 * d, render: (o) => { this.tone(o, now, 330 * pitch, 215 * pitch, 0.16 * d, volume); this.tone(o, now + 0.025, 510 * pitch, 370 * pitch, 0.11 * d, volume * sparkle * 0.32); } },
      pull: { duration: 0.16 * d, render: (o) => this.tone(o, now, 285 * pitch, (430 + intensity * 90) * pitch, 0.14 * d, volume) },
      release: { duration: 0.26 * d, render: (o) => { this.tone(o, now, 520 * pitch, 220 * pitch, 0.23 * d, volume); this.tone(o, now + 0.055, 720 * pitch, 360 * pitch, 0.15 * d, volume * sparkle * 0.38); } },
      spin: { duration: 0.2 * d, render: (o) => { this.tone(o, now, 410 * pitch, 670 * pitch, 0.13 * d, volume); this.tone(o, now + 0.07, 540 * pitch, 780 * pitch, 0.1 * d, volume * sparkle * 0.46); } },
      wall: { duration: 0.17 * d, render: (o) => { this.tone(o, now, 310 * pitch, 175 * pitch, 0.15 * d, volume); this.tone(o, now + 0.025, 520 * pitch, 350 * pitch, 0.09 * d, volume * sparkle * 0.28); } },
      floor: { duration: 0.21 * d, render: (o) => { this.tone(o, now, 270 * pitch, 145 * pitch, 0.19 * d, volume); this.tone(o, now + 0.04, 430 * pitch, 270 * pitch, 0.12 * d, volume * sparkle * 0.26); } },
      compressed: { duration: 0.14 * d, render: (o) => this.tone(o, now, 360 * pitch, 235 * pitch, 0.12 * d, volume) },
      soapBubble: { duration: 0.21 * d, render: (o) => { this.tone(o, now, 560 * pitch, 820 * pitch, 0.085 * d, volume); this.tone(o, now + 0.06, 690 * pitch, 980 * pitch, 0.1 * d, volume * Math.max(0.5, sparkle)); } },
      custardSqueeze: { duration: 0.28 * d, render: (o) => { this.tone(o, now, 350 * pitch, 155 * pitch, 0.25 * d, volume); this.tone(o, now + 0.06, 270 * pitch, 185 * pitch, 0.16 * d, volume * 0.2); } },
      custardRetract: { duration: 0.16 * d, render: (o) => this.tone(o, now, 245 * pitch, 460 * pitch, 0.14 * d, volume) },
      tongue: { duration: 0.15 * d, render: (o) => { this.tone(o, now, 390 * pitch, 570 * pitch, 0.085 * d, volume); this.tone(o, now + 0.05, 310 * pitch, 240 * pitch, 0.08 * d, volume * 0.22); } },
      waxStrain: { duration: 0.12, render: (o) => {
        const body = crunch === "airy" ? 1120 : crunch === "crisp" ? 820 : crunch === "dense" ? 260 : 610;
        this.tone(o, now, body * pitch, body * 0.48 * pitch, crunch === "dense" ? 0.105 : 0.07, waxVolume * (crunch === "dense" ? 0.72 : 0.48), crunch === "dense" ? "sawtooth" : "triangle");
        this.noiseBurst(o, now + 0.012, crunch === "dense" ? 0.075 : 0.035, waxVolume * (crunch === "crisp" ? 0.46 : 0.26), crackHighpass);
      } },
      waxCrack: { duration: 0.15, render: (o) => { this.noiseBurst(o, now, crunch === "dense" ? 0.09 : 0.06, waxVolume * (crunch === "dense" ? 1.45 : 1.15), crackHighpass); this.tone(o, now, crackTone * pitch, crackTone * 0.38 * pitch, crunch === "dense" ? 0.075 : 0.045, waxVolume * 0.44, crunch === "dense" ? "sawtooth" : "square"); if (crunch === "crisp") this.tone(o, now + 0.035, 1380 * pitch, 620 * pitch, 0.04, waxVolume * 0.32, "triangle"); } },
      waxBreak: { duration: 0.85, render: (o) => {
        // Big impact crack first.
        this.noiseBurst(o, now, crunch === "dense" ? 0.34 : 0.25, waxVolume * (crunch === "dense" ? 1.8 : 1.5), Math.max(280, crackHighpass * 0.48));
        this.noiseBurst(o, now + 0.075, 0.18, waxVolume * (crunch === "airy" ? 0.58 : 0.82), crunch === "icing" ? 980 : Math.max(360, crackHighpass * 0.72));
        // The actual crumble reads as real shell debris (grainy filtered noise
        // with jittered timing/frequency) rather than a clean sweeping-tone
        // arpeggio, which is what made it sound synthetic instead of crunchy.
        const crumbleCount = breakPieces * 3;
        for (let i = 0; i < crumbleCount; i += 1) {
          const spread = i / crumbleCount;
          const t = now + 0.05 + spread * 0.62 + (Math.random() - 0.5) * 0.018;
          const burstDuration = 0.018 + Math.random() * (crunch === "dense" ? 0.05 : 0.032);
          const freq = crackHighpass * (0.55 + Math.random() * 1.3);
          const decay = Math.max(0.15, 1 - spread * 0.85);
          this.noiseBurst(o, t, burstDuration, waxVolume * decay * (crunch === "dense" ? 0.95 : 0.72), freq);
        }
        // A handful of low tonal knocks give the crumble body/weight so it
        // doesn't sit as pure hiss.
        const knocks = Math.min(4, breakPieces);
        for (let i = 0; i < knocks; i += 1) {
          const base = crackTone * (0.42 + Math.random() * 0.22);
          this.tone(o, now + i * 0.1 + Math.random() * 0.02, base * pitch, base * 0.3 * pitch, 0.06, waxVolume * 0.3, crunch === "dense" ? "sawtooth" : "triangle");
        }
      } },
      stickyStretch: { duration: 0.2 * d, render: (o) => { const start = crunch === "dense" ? 105 : crunch === "crisp" ? 175 : 145; this.tone(o, now, start * pitch, (start + (crunch === "airy" ? 155 : 105)) * pitch, 0.17 * d, waxVolume, "sawtooth"); this.noiseBurst(o, now, 0.13, waxVolume * (crunch === "dense" ? 0.3 : 0.18), crunch === "crisp" ? 320 : 180); } },
      rocketLaunch: { duration: 0.55 * d, render: (o) => {
        // Rising ignition tone (pitch builds as thrust ramps up) layered with
        // a sustained filtered-noise thruster hiss — not the generic
        // descending "release" sweep, which read as a missile-launch "pew".
        this.tone(o, now, 90 * pitch, 260 * pitch, 0.42 * d, volume * 1.1, "sawtooth");
        this.tone(o, now + 0.03, 130 * pitch, 300 * pitch, 0.34 * d, volume * 0.35, "square");
        this.noiseBurst(o, now, 0.5 * d, volume * 0.85, 500);
        this.noiseBurst(o, now + 0.05, 0.4 * d, volume * 0.5, 1600);
      } }
    };
    if (profile.material === "elasticBall") {
      // A beach ball should answer with a rubbery, hollow bounce-thump, not a
      // wide descending pitch sweep — a steep sweep (e.g. 620Hz down to
      // 205Hz) reads as a laser/missile blip. Keep the pitch dip narrow and
      // lean on a short low-passed noise transient for the "boink" impact.
      const rubberThump = (o: GainNode, start: number, duration: number, amount = 1) => {
        this.tone(o, now, start, start * 0.8, duration, volume * amount, "sine");
        this.noiseBurst(o, now, 0.022, volume * amount * 0.55, 220);
        this.tone(o, now + 0.006, start * 1.55, start * 1.42, duration * 0.4, volume * amount * 0.16, "sine");
      };
      definitions.touch = { duration: 0.07, render: (o) => rubberThump(o, 300, 0.06, 0.6) };
      definitions.press = { duration: 0.1, render: (o) => rubberThump(o, 235, 0.09, 0.85) };
      definitions.pull = { duration: 0.12, render: (o) => this.tone(o, now, 205, 250 + intensity * 20, 0.11, volume * 0.6, "sine") };
      definitions.release = { duration: 0.15, render: (o) => rubberThump(o, 260, 0.13, 1.05) };
      definitions.wall = { duration: 0.12, render: (o) => rubberThump(o, 210, 0.1, 1.0) };
      definitions.floor = { duration: 0.15, render: (o) => rubberThump(o, 175, 0.13, 1.08) };
      definitions.compressed = { duration: 0.09, render: (o) => rubberThump(o, 165, 0.08, 0.8) };
      definitions.spin = { duration: 0.1, render: (o) => { this.noiseBurst(o, now, 0.06, volume * 0.22, 1600); this.tone(o, now, 300, 340, 0.08, volume * 0.28, "sine"); } };
    }
    const definition = definitions[cue];
    this.voice(definition.duration, definition.render);
  }
}

export const soundEngine = new SoundEngine();
