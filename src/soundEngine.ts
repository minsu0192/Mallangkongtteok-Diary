import type { MalangSpeciesId } from "./malangSpecies";
import { safeStorageGet, safeStorageSet } from "./safeStorage";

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
  | "rocketLaunch";

export type SoundOptions = {
  intensity?: number;
  pitch?: number;
  speciesId?: MalangSpeciesId;
};

const SOUND_ENABLED_KEY = "mallangkong:sound-enabled";
const MUSIC_ENABLED_KEY = "mallangkong:music-enabled";

export type AmbienceKind = "sea" | "forest" | "night" | "indoor";
const MAX_VOICES = 8;

const CUE_COOLDOWNS: Record<SoundCue, number> = {
  touch: 55,
  press: 150,
  pull: 180,
  release: 130,
  spin: 150,
  wall: 100,
  floor: 120,
  compressed: 120,
  soapBubble: 80,
  custardSqueeze: 180,
  custardRetract: 180,
  tongue: 260,
  rocketLaunch: 800
};

type SpeciesSoundProfile = {
  pitch: number;
  gain: number;
  sustain: number;
  sparkle: number;
  material?: "elasticBall" | "softBody" | "earthy" | "pastry" | "crispy" | "jelly" | "airy" | "wooden";
};

const DEFAULT_SOUND_PROFILE: SpeciesSoundProfile = { pitch: 1, gain: 1, sustain: 1, sparkle: 0.45 };
const SPECIES_SOUND: Record<MalangSpeciesId, SpeciesSoundProfile> = {
  potato: { pitch: 1.08, gain: 0.88, sustain: 1.04, sparkle: 0.34, material: "softBody" },
  saltBread: { pitch: 1.08, gain: 0.9, sustain: 0.96, sparkle: 0.38 , material: "pastry" },
  beachBall: { pitch: 1, gain: 1, sustain: 0.72, sparkle: 0.24, material: "elasticBall" },
  peach: { pitch: 1.14, gain: 0.8, sustain: 1.02, sparkle: 0.62 },
  custard: { pitch: 0.86, gain: 0.98, sustain: 1.2, sparkle: 0.16 , material: "pastry" },
  soap: { pitch: 1.34, gain: 0.68, sustain: 0.76, sparkle: 0.86 , material: "jelly" },
  waterMochi: { pitch: 1.2, gain: 0.76, sustain: 0.94, sparkle: 0.92 , material: "jelly" },
  cloud: { pitch: 0.82, gain: 0.72, sustain: 1.34, sparkle: 0.12 , material: "airy" },
  greenApple: { pitch: 1.12, gain: 1.04, sustain: 0.72, sparkle: 0.72, material: "crispy" },
  cottonCandy: { pitch: 0.96, gain: 0.94, sustain: 1.08, sparkle: 0.34 , material: "pastry" },
  chocolateIceCream: { pitch: 0.9, gain: 0.82, sustain: 0.88, sparkle: 0.12, material: "softBody" },
  donut: { pitch: 1.02, gain: 0.76, sustain: 0.86, sparkle: 0.18, material: "softBody" },
  crystalBall: { pitch: 1.18, gain: 0.82, sustain: 1.16, sparkle: 0.72 , material: "softBody" },

  rocket: { pitch: 0.72, gain: 1.08, sustain: 0.82, sparkle: 0.3 },
  fullMoon: { pitch: 1.18, gain: 0.72, sustain: 1.18, sparkle: 0.88 , material: "airy" },
  clock: { pitch: 1.42, gain: 0.82, sustain: 0.68, sparkle: 0.64 , material: "wooden" },
};
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function getSoundEnabled() {
  if (typeof window === "undefined") return true;
  return safeStorageGet(SOUND_ENABLED_KEY) !== "false";
}

export function setSoundEnabled(enabled: boolean) {
safeStorageSet(SOUND_ENABLED_KEY, enabled ? "true" : "false");
  soundEngine.setEnabled(enabled);
}

export function getMusicEnabled() {
  if (typeof window === "undefined") return true;
  return safeStorageGet(MUSIC_ENABLED_KEY) !== "false";
}

export function setMusicEnabled(enabled: boolean) {
  safeStorageSet(MUSIC_ENABLED_KEY, enabled ? "true" : "false");
  soundEngine.setMusicEnabled(enabled);
}

// Original music-box loop (64 eighth notes, C-major pentatonic). Synthesized
// at runtime, so BGM adds zero bytes to the bundle.
const BGM_MELODY = [
  72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 72, 74, 76, 0, 0, 0,
  72, 0, 76, 79, 84, 0, 81, 79, 76, 74, 72, 74, 72, 0, 0, 0,
  69, 0, 72, 76, 79, 0, 76, 74, 72, 0, 74, 76, 74, 0, 0, 0,
  72, 0, 76, 79, 81, 79, 76, 74, 72, 74, 76, 0, 72, 0, 0, 0,
];
const BGM_BASS = [48, 45, 41, 43];
const BGM_STEP_SECONDS = 0.42;
const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private enabled = getSoundEnabled();
  private voiceCount = 0;
  private readonly lastPlayed = new Map<SoundCue, number>();
  private lastInteractionPlayedAt = -Infinity;
  private lastAlarmAt = -Infinity;
  private lastClockPullAlarmAt = -Infinity;
  private lastRabbitPopAt = -Infinity;
  private lastHeartSparkleAt = -Infinity;
  private lastWindAt = -Infinity;
  private musicEnabled = getMusicEnabled();
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private bgmStep = 0;
  private ambienceKind: AmbienceKind = "sea";
  private ambienceNodes: { stop: () => void } | null = null;
  // Set when the ambience kind changed while the context was suspended
  // (ad / background), so the bed is rebuilt on resume instead of the
  // previous scene's bed lingering.
  private ambienceDirty = false;
  // Why audio is suspended. Audio only resumes once every reason is
  // cleared, so e.g. returning from the background cannot restart BGM
  // over a rewarded ad that is still playing (and vice versa).
  private readonly suspendReasons = new Set<"ad" | "visibility">();
  private lastVoiceAt = -Infinity;

  async unlock() {
    // No `enabled` gate here: the music toggle is independent of the
    // sound-effects toggle, so BGM/ambience must unlock even when
    // effects are off. Effect cues guard on `enabled` at their call sites.
    if (typeof window === "undefined") return;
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
      this.master.gain.value = this.enabled ? 0.3 : 0.0001;
      this.master.connect(this.compressor);
      this.compressor.connect(this.context.destination);
      // Music/ambience connect straight to the compressor, bypassing the
      // effects master gain, so turning effects off does not silence BGM.
      this.musicGain = this.context.createGain();
      this.musicGain.gain.value = 0.5;
      this.musicGain.connect(this.compressor);
      this.ambienceGain = this.context.createGain();
      this.ambienceGain.gain.value = 0.6;
      this.ambienceGain.connect(this.compressor);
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
    this.startScheduler();
    // unlock() runs on every touch cue; only (re)build the ambience bed
    // when none is playing, otherwise beds stack and overlap.
    if (this.musicEnabled && (!this.ambienceNodes || this.ambienceDirty)) this.applyAmbience();
  }

  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (enabled) {
      // Skip any steps that elapsed while music was off so notes don't
      // burst-play in a backlog when re-enabled.
      if (this.context) this.nextStepTime = Math.max(this.nextStepTime, this.context.currentTime + 0.1);
      void this.unlock().catch(() => undefined);
    } else {
      // The toggle covers BGM + ambience, so stop the ambience bed too.
      this.ambienceNodes?.stop();
      this.ambienceNodes = null;
    }
  }

  setAmbience(kind: AmbienceKind) {
    if (kind === this.ambienceKind && this.ambienceNodes && !this.ambienceDirty) return;
    this.ambienceKind = kind;
    if (!this.context || this.context.state !== "running") {
      // Suspended (ad/background) or not unlocked yet: drop the old bed
      // now and rebuild with the new kind when audio resumes, instead
      // of the previous scene's ambience lingering after resume.
      this.ambienceNodes?.stop();
      this.ambienceNodes = null;
      this.ambienceDirty = true;
      return;
    }
    this.applyAmbience();
  }

  private startScheduler() {
    if (this.schedulerTimer !== null || !this.context) return;
    this.nextStepTime = this.context.currentTime + 0.1;
    this.schedulerTimer = window.setInterval(() => this.scheduleTick(), 200);
  }

  private scheduleTick() {
    const context = this.context;
    if (!context || context.state !== "running") return;
    if (!this.musicEnabled || !this.musicGain) return;
    if (this.ambienceDirty) this.applyAmbience();
    // Ambience chirps (birds / crickets) ride the same tick.
    if (this.ambienceKind === "forest" && Math.random() < 0.16) this.birdChirp();
    if (this.ambienceKind === "night" && Math.random() < 0.5) this.cricketChirp();
    // If the scheduler fell behind (tab hidden, music toggled, ad pause),
    // jump to now instead of burst-scheduling every missed step.
    if (this.nextStepTime < context.currentTime) this.nextStepTime = context.currentTime + 0.1;
    while (this.nextStepTime < context.currentTime + 0.65) {
      const step = this.bgmStep % BGM_MELODY.length;
      const note = BGM_MELODY[step];
      if (note > 0) this.musicBoxNote(midiToFreq(note), this.nextStepTime, 0.055);
      if (step % 16 === 0) {
        const bass = BGM_BASS[Math.floor(step / 16) % BGM_BASS.length];
        this.musicBoxNote(midiToFreq(bass + 12), this.nextStepTime, 0.032);
        this.musicBoxNote(midiToFreq(bass + 19), this.nextStepTime + BGM_STEP_SECONDS * 4, 0.02);
      }
      this.bgmStep += 1;
      this.nextStepTime += BGM_STEP_SECONDS;
    }
  }

  private musicBoxNote(freq: number, start: number, gainValue: number) {
    if (!this.musicGain) return;
    this.tone(this.musicGain, start, freq, freq * 0.999, 1.15, gainValue, "sine");
    this.tone(this.musicGain, start, freq * 3, freq * 2.997, 0.32, gainValue * 0.16, "sine");
  }

  private birdChirp() {
    if (!this.ambienceGain || !this.context) return;
    const now = this.context.currentTime;
    const base = 2400 + Math.random() * 900;
    const chirps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < chirps; i += 1) {
      this.tone(this.ambienceGain, now + i * 0.13, base, base * 1.28, 0.09, 0.012, "sine");
    }
  }

  private cricketChirp() {
    if (!this.ambienceGain || !this.context) return;
    const now = this.context.currentTime;
    for (let i = 0; i < 3; i += 1) {
      this.tone(this.ambienceGain, now + i * 0.07, 4300, 4250, 0.045, 0.006, "sine");
    }
  }

  private applyAmbience() {
    const context = this.context;
    if (!this.musicEnabled || !context || !this.ambienceGain || context.state !== "running") return;
    this.ambienceDirty = false;
    this.ambienceNodes?.stop();
    this.ambienceNodes = null;
    // Looping smoothed-noise bed; filter/gain shape it per scene.
    const frames = context.sampleRate * 3;
    const buffer = context.createBuffer(1, frames, context.sampleRate);
    const data = buffer.getChannelData(0);
    let smooth = 0;
    for (let i = 0; i < frames; i += 1) {
      smooth = smooth * 0.96 + (Math.random() * 2 - 1) * 0.04;
      data[i] = smooth * 3.2;
    }
    // Crossfade the loop seam.
    const fade = Math.floor(context.sampleRate * 0.25);
    for (let i = 0; i < fade; i += 1) {
      const t = i / fade;
      data[i] = data[i] * t + data[frames - fade + i] * (1 - t);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const now = context.currentTime;
    const presets: Record<AmbienceKind, { type: BiquadFilterType; freq: number; level: number; lfoHz: number; lfoDepth: number }> = {
      sea: { type: "lowpass", freq: 520, level: 0.055, lfoHz: 0.09, lfoDepth: 0.032 },
      forest: { type: "bandpass", freq: 900, level: 0.012, lfoHz: 0.05, lfoDepth: 0.005 },
      night: { type: "lowpass", freq: 380, level: 0.014, lfoHz: 0.04, lfoDepth: 0.005 },
      indoor: { type: "lowpass", freq: 300, level: 0.008, lfoHz: 0.03, lfoDepth: 0.002 },
    };
    const preset = presets[this.ambienceKind];
    filter.type = preset.type;
    filter.frequency.value = preset.freq;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(preset.level, now + 1.6);
    const lfo = context.createOscillator();
    const lfoGain = context.createGain();
    lfo.frequency.value = preset.lfoHz;
    lfoGain.gain.value = preset.lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambienceGain);
    source.start();
    lfo.start();
    this.ambienceNodes = {
      stop: () => {
        const stopAt = context.currentTime;
        gain.gain.cancelScheduledValues(stopAt);
        gain.gain.setTargetAtTime(0.0001, stopAt, 0.35);
        window.setTimeout(() => {
          try { source.stop(); } catch { /* already stopped */ }
          try { lfo.stop(); } catch { /* already stopped */ }
          gain.disconnect();
        }, 1400);
      },
    };
  }

  // Pause app audio while a full-screen ad plays (Apps in Toss policy),
  // then resume afterwards. Suspension is tracked per reason: clearing
  // one reason must not resume audio while another still applies.
  suspendForAd() {
    this.suspendFor("ad");
  }

  resumeAfterAd() {
    this.resumeFor("ad");
  }

  // Pause app audio while the page is backgrounded, then resume on return
  // (unless an ad is still holding its own suspension).
  suspendForVisibility() {
    this.suspendFor("visibility");
  }

  resumeForVisibility() {
    this.resumeFor("visibility");
  }

  private suspendFor(reason: "ad" | "visibility") {
    this.suspendReasons.add(reason);
    if (this.context && this.context.state === "running") {
      void this.context.suspend().catch(() => undefined);
    }
  }

  private resumeFor(reason: "ad" | "visibility") {
    this.suspendReasons.delete(reason);
    if (this.suspendReasons.size > 0) return;
    // No SFX-toggle gate: BGM may be on while effects are off.
    if (this.context && this.context.state === "suspended") {
      void this.context.resume().catch(() => undefined);
    }
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) void this.unlock().catch(() => undefined);
    if (!enabled && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (!this.master || !this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(enabled ? 0.3 : 0.0001, now, enabled ? 0.02 : 0.012);
  }

  playCharacterVoice(speciesId: MalangSpeciesId, strong = false) {
    if (!this.enabled || typeof window === "undefined") return;
    const voiceNowMs = performance.now();
    if (voiceNowMs - this.lastVoiceAt < 850) return;
    this.lastVoiceAt = voiceNowMs;
    if (speciesId === "donut") {
      void this.unlock().then(() => {
        const context = this.context;
        if (!context || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
        const now = context.currentTime;
        this.voice(0.34, (output) => {
          // A warm, slightly varied two-syllable meow without metallic overtones.
          const meowPitch = 0.96 + Math.random() * 0.08;
          this.tone(output, now, (strong ? 470 : 430) * meowPitch, (strong ? 650 : 590) * meowPitch, 0.22, strong ? 0.095 : 0.075, "sine");
          this.tone(output, now + 0.14, (strong ? 700 : 650) * meowPitch, (strong ? 350 : 320) * meowPitch, 0.38, strong ? 0.13 : 0.105, "sine");
          this.tone(output, now + 0.18, (strong ? 880 : 820) * meowPitch, (strong ? 520 : 470) * meowPitch, 0.28, strong ? 0.018 : 0.014, "sine");
        });
      }).catch(() => undefined);
      return;
    }
    // Short synthesized voice cue per species: base pitch, syllable contour
    // (frequency multipliers), wave shape and loudness. Zero bundle cost.
    const VOICES: Record<Exclude<MalangSpeciesId, "donut">, { base: number; contour: number[]; wave: OscillatorType; gain: number; gap: number }> = {
      potato: { base: 392, contour: [1, 0.92], wave: "sine", gain: 0.07, gap: 0.16 },
      saltBread: { base: 523, contour: [1, 1.26, 0.94], wave: "triangle", gain: 0.065, gap: 0.11 },
      beachBall: { base: 587, contour: [1, 1.34, 1.5], wave: "sine", gain: 0.08, gap: 0.1 },
      peach: { base: 659, contour: [1, 1.12], wave: "sine", gain: 0.055, gap: 0.18 },
      custard: { base: 440, contour: [1, 0.89, 1.06], wave: "sine", gain: 0.07, gap: 0.14 },
      soap: { base: 784, contour: [1, 1.19, 1.41], wave: "sine", gain: 0.045, gap: 0.09 },
      waterMochi: { base: 698, contour: [0.94, 1.18], wave: "sine", gain: 0.05, gap: 0.13 },
      cloud: { base: 349, contour: [1, 1.06], wave: "sine", gain: 0.045, gap: 0.22 },
      greenApple: { base: 494, contour: [1, 1.5, 1.26], wave: "triangle", gain: 0.075, gap: 0.09 },
      cottonCandy: { base: 466, contour: [1, 1.12, 1.06], wave: "sine", gain: 0.06, gap: 0.15 },
      chocolateIceCream: { base: 415, contour: [1, 1.26, 1.12], wave: "triangle", gain: 0.075, gap: 0.12 },
      crystalBall: { base: 622, contour: [1, 0.94, 1.12], wave: "sine", gain: 0.055, gap: 0.14 },
      rocket: { base: 330, contour: [1, 1.5, 2], wave: "triangle", gain: 0.07, gap: 0.1 },
      fullMoon: { base: 740, contour: [1, 1.12, 1.26], wave: "sine", gain: 0.045, gap: 0.16 },
      clock: { base: 880, contour: [1, 1, 1.19], wave: "triangle", gain: 0.05, gap: 0.09 },
    };
    const voiceProfile = VOICES[speciesId];
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
      const lift = strong ? 1.12 : 1;
      const wobble = 0.97 + Math.random() * 0.06;
      this.voice(0.9, (output, now) => {
        voiceProfile.contour.forEach((mult, i) => {
          const freq = voiceProfile.base * mult * lift * wobble;
          const start = now + i * voiceProfile.gap;
          this.tone(output, start, freq, freq * (i === voiceProfile.contour.length - 1 ? 0.9 : 1.05), 0.17, voiceProfile.gain * (strong ? 1.25 : 1), voiceProfile.wave);
          this.tone(output, start, freq * 2, freq * 1.9, 0.12, voiceProfile.gain * 0.18, "sine");
        });
      });
    }).catch(() => undefined);
  }

  playAlarm() {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const nowMs = performance.now();
      if (nowMs - this.lastAlarmAt < 900) return;
      this.lastAlarmAt = nowMs;
      this.voice(0.72, (output, now) => {
        for (let i = 0; i < 10; i += 1) {
          const start = now + i * 0.058;
          const bell = i % 2 === 0 ? 1280 : 1580;
          this.tone(output, start, bell, bell * 0.985, 0.052, 0.09, "triangle");
          this.tone(output, start, bell * 0.5, bell * 0.49, 0.055, 0.028, "sine");
        }
      });
    }).catch(() => undefined);
  }

  playClockPullAlarm() {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const nowMs = performance.now();
      if (nowMs - this.lastClockPullAlarmAt < 850) return;
      this.lastClockPullAlarmAt = nowMs;
      this.voice(0.88, (output, now) => {
        for (let i = 0; i < 13; i += 1) {
          const start = now + i * 0.06;
          const lift = i * 16;
          const bell = (i % 2 === 0 ? 1260 : 1570) + lift;
          this.tone(output, start, bell, bell * 0.99, 0.055, 0.085, "triangle");
          this.tone(output, start, bell * 0.5, bell * 0.495, 0.058, 0.026, "sine");
        }
      });
    }).catch(() => undefined);
  }

  playRabbitPop(count = 1) {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const nowMs = performance.now();
      if (nowMs - this.lastRabbitPopAt < 110) return;
      this.lastRabbitPopAt = nowMs;
      this.voice(0.46, (output, now) => {
        const pops = Math.min(3, Math.max(1, count));
        for (let i = 0; i < pops; i += 1) {
          const start = now + i * 0.105;
          const base = 430 + i * 90 + Math.random() * 35;
          this.tone(output, start, base, base * 1.72, 0.16, 0.085, "sine");
          this.tone(output, start + 0.018, base * 1.45, base * 1.12, 0.13, 0.018, "sine");
        }
      });
    }).catch(() => undefined);
  }

  playHeartSparkle(count = 1) {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const nowMs = performance.now();
      if (nowMs - this.lastHeartSparkleAt < 180) return;
      this.lastHeartSparkleAt = nowMs;
      this.voice(0.5, (output, now) => {
        const notes = Math.min(3, Math.max(1, count));
        for (let i = 0; i < notes; i += 1) {
          const start = now + i * 0.11;
          const base = 610 + i * 120 + Math.random() * 28;
          this.tone(output, start, base, base * 1.32, 0.2, 0.06, "sine");
          this.tone(output, start + 0.035, base * 1.55, base * 1.3, 0.17, 0.014, "sine");
        }
      });
    }).catch(() => undefined);
  }

  playWind(intensity = 0.7) {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const nowMs = performance.now();
      if (nowMs - this.lastWindAt < 850) return;
      this.lastWindAt = nowMs;
      this.voice(0.74, (output, now) => {
        const duration = 0.7;
        const frames = Math.floor(context.sampleRate * duration);
        const buffer = context.createBuffer(1, frames, context.sampleRate);
        const data = buffer.getChannelData(0);
        let smooth = 0;
        for (let i = 0; i < frames; i += 1) { smooth = smooth * 0.94 + (Math.random() * 2 - 1) * 0.06; data[i] = smooth; }
        const source = context.createBufferSource();
        const filter = context.createBiquadFilter();
        const gain = context.createGain();
        filter.type = "lowpass"; filter.frequency.setValueAtTime(620, now); filter.frequency.exponentialRampToValueAtTime(820, now + 0.36); filter.frequency.exponentialRampToValueAtTime(580, now + duration); filter.Q.value = 0.45;
        gain.gain.setValueAtTime(0.0001, now); gain.gain.linearRampToValueAtTime(0.012 * intensity, now + 0.16); gain.gain.setValueAtTime(0.012 * intensity, now + 0.5); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        source.buffer = buffer; source.connect(filter); filter.connect(gain); gain.connect(output); source.start(now); source.stop(now + duration);
        this.tone(output, now + 0.04, 500, 620, 0.48, 0.032 * intensity, "sine");
      });
    }).catch(() => undefined);
  }


  // Celebration arpeggio for unlock / mission / ad-boost moments. Notes sit in
  // the 700-1500Hz band phone speakers reproduce well, with a sparkle tail.
  playReward(kind: "unlock" | "mission" | "boost" = "mission") {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const notes = kind === "unlock"
        ? [659.25, 783.99, 987.77, 1318.51]
        : kind === "boost"
          ? [783.99, 987.77, 1174.66]
          : [659.25, 987.77, 1318.51];
      this.voice(1.1, (output, now) => {
        notes.forEach((freq, i) => {
          const start = now + i * 0.11;
          this.tone(output, start, freq, freq * 0.998, 0.42, 0.11, "triangle");
          this.tone(output, start, freq * 2, freq * 1.996, 0.3, 0.028, "sine");
        });
        const tail = now + notes.length * 0.11 + 0.05;
        this.noiseBurst(output, tail, 0.22, 0.02, 5200);
        this.tone(output, tail, 1567.98, 1567.98, 0.5, 0.045, "sine");
      });
    }).catch(() => undefined);
  }

  play(cue: SoundCue, options: SoundOptions = {}) {
    if (!this.enabled) return;
    void this.unlock().then(() => {
      const context = this.context;
      const master = this.master;
      if (!context || !master || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
      const nowMs = performance.now();
      const isInteractionCue = cue !== "soapBubble" && cue !== "custardSqueeze" && cue !== "custardRetract" && cue !== "tongue" && cue !== "rocketLaunch";
      if (isInteractionCue && nowMs - this.lastInteractionPlayedAt < 42) return;
      if (nowMs - (this.lastPlayed.get(cue) ?? -Infinity) < CUE_COOLDOWNS[cue]) return;
      this.lastPlayed.set(cue, nowMs);
      if (isInteractionCue) this.lastInteractionPlayedAt = nowMs;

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
      rocketLaunch: 1
    };
    // Quiet touches stay tiny while hard throws grow noticeably. Each character
    // applies its own loudness, tail length, pitch, and bright overtone mix.
    const volume = (0.035 + Math.pow(intensity, 1.55) * 0.22) * profile.gain * cueGain[cue];
    const d = profile.sustain;
    const sparkle = profile.sparkle;
    const definitions: Record<SoundCue, { duration: number; render: (output: GainNode) => void }> = {
      touch: { duration: 0.07 * d, render: (o) => this.tone(o, now, 150 * pitch, 158 * pitch, 0.06 * d, volume * 0.52, "sine") },
      press: { duration: 0.11 * d, render: (o) => this.tone(o, now, 128 * pitch, 96 * pitch, 0.1 * d, volume * 0.7, "sine") },
      pull: { duration: 0.12 * d, render: (o) => this.tone(o, now, 132 * pitch, 148 * pitch, 0.11 * d, volume * 0.42, "sine") },
      release: { duration: 0.15 * d, render: (o) => {
        this.tone(o, now, 158 * pitch, 118 * pitch, 0.13 * d, volume * 0.78, "sine");
        this.tone(o, now + 0.018, 92 * pitch, 78 * pitch, 0.105 * d, volume * 0.28, "sine");
      } },
      spin: { duration: 0.09 * d, render: (o) => this.tone(o, now, 142 * pitch, 156 * pitch, 0.075 * d, volume * 0.24, "sine") },
      wall: { duration: 0.12 * d, render: (o) => this.tone(o, now, 112 * pitch, 76 * pitch, 0.105 * d, volume * 0.76, "sine") },
      floor: { duration: 0.15 * d, render: (o) => this.tone(o, now, 96 * pitch, 62 * pitch, 0.135 * d, volume * 0.86, "sine") },
      compressed: { duration: 0.1 * d, render: (o) => this.tone(o, now, 116 * pitch, 86 * pitch, 0.085 * d, volume * 0.6, "sine") },
      soapBubble: { duration: 0.15 * d, render: (o) => this.tone(o, now, 310 * pitch, 390 * pitch, 0.12 * d, volume * 0.42, "sine") },
      custardSqueeze: { duration: 0.2 * d, render: (o) => this.tone(o, now, 118 * pitch, 72 * pitch, 0.18 * d, volume * 0.66, "sine") },
      custardRetract: { duration: 0.13 * d, render: (o) => this.tone(o, now, 108 * pitch, 138 * pitch, 0.115 * d, volume * 0.38, "sine") },
      tongue: { duration: 0.11 * d, render: (o) => this.tone(o, now, 176 * pitch, 138 * pitch, 0.095 * d, volume * 0.42, "sine") },
      rocketLaunch: { duration: 0.48 * d, render: (o) => {
        this.tone(o, now, 68 * pitch, 102 * pitch, 0.4 * d, volume * 0.5, "sine");
        this.tone(o, now + 0.025, 102 * pitch, 138 * pitch, 0.38 * d, volume * 0.22, "sine");
      } }
    };
    if (profile.material === "elasticBall") {
      // A beach ball should answer with a rubbery, hollow bounce-thump, not a
      // wide descending pitch sweep — a steep sweep (e.g. 620Hz down to
      // 205Hz) reads as a laser/missile blip. Keep the pitch dip narrow and
      // lean on a short low-passed noise transient for the "boink" impact.
      const rubberThump = (o: GainNode, start: number, duration: number, amount = 1) => {
        this.tone(o, now, start, start * 0.8, duration, volume * amount, "sine");
      };
      definitions.touch = { duration: 0.07, render: (o) => rubberThump(o, 300, 0.06, 0.6) };
      definitions.press = { duration: 0.1, render: (o) => rubberThump(o, 235, 0.09, 0.85) };
      definitions.pull = { duration: 0.12, render: (o) => this.tone(o, now, 205, 250 + intensity * 20, 0.11, volume * 0.6, "sine") };
      definitions.release = { duration: 0.15, render: (o) => rubberThump(o, 260, 0.13, 1.05) };
      definitions.wall = { duration: 0.12, render: (o) => rubberThump(o, 210, 0.1, 1.0) };
      definitions.floor = { duration: 0.15, render: (o) => rubberThump(o, 175, 0.13, 1.08) };
      definitions.compressed = { duration: 0.09, render: (o) => rubberThump(o, 165, 0.08, 0.8) };
      definitions.spin = { duration: 0.08, render: (o) => this.tone(o, now, 176, 188, 0.07, volume * 0.2, "sine") };
    }
    if (profile.material === "softBody") {
      const softThump = (o: GainNode, start: number, duration: number, amount = 1) => {
        this.tone(o, now, start * pitch, start * pitch * 0.88, duration, volume * amount, "sine");
      };
      definitions.touch = { duration: 0.065, render: (o) => softThump(o, 245, 0.055, 0.48) };
      definitions.press = { duration: 0.11, render: (o) => softThump(o, 205, 0.095, 0.72) };
      definitions.pull = { duration: 0.12, render: (o) => this.tone(o, now, 190 * pitch, 225 * pitch, 0.105, volume * 0.52, "sine") };
      definitions.release = { duration: 0.14, render: (o) => softThump(o, 230, 0.12, 0.82) };
      definitions.wall = { duration: 0.11, render: (o) => softThump(o, 185, 0.095, 0.76) };
      definitions.floor = { duration: 0.14, render: (o) => softThump(o, 165, 0.12, 0.86) };
      definitions.compressed = { duration: 0.09, render: (o) => softThump(o, 175, 0.075, 0.62) };
      definitions.spin = { duration: 0.09, render: (o) => this.tone(o, now, 225 * pitch, 255 * pitch, 0.075, volume * 0.28, "sine") };
    }
    if (profile.material === "earthy") {
      definitions.touch = { duration: 0.075, render: (o) => this.tone(o, now, 112 * pitch, 104 * pitch, 0.065, volume * 0.46, "sine") };
      definitions.press = { duration: 0.13, render: (o) => this.tone(o, now, 104 * pitch, 72 * pitch, 0.115, volume * 0.72, "sine") };
      definitions.pull = { duration: 0.13, render: (o) => this.tone(o, now, 98 * pitch, 112 * pitch, 0.115, volume * 0.36, "sine") };
      definitions.release = { duration: 0.16, render: (o) => this.tone(o, now, 124 * pitch, 76 * pitch, 0.14, volume * 0.78, "sine") };
      definitions.wall = { duration: 0.13, render: (o) => this.tone(o, now, 92 * pitch, 58 * pitch, 0.115, volume * 0.78, "sine") };
      definitions.floor = { duration: 0.16, render: (o) => this.tone(o, now, 82 * pitch, 52 * pitch, 0.14, volume * 0.86, "sine") };
    }
    if (profile.material === "pastry") {
      const pastryPuff = (o: GainNode, start: number, duration: number, amount: number) => {
        this.tone(o, now, start * pitch, start * pitch * 0.82, duration, volume * amount, "sine");
        this.tone(o, now + 0.006, start * pitch * 1.18, start * pitch, duration * 0.38, volume * amount * 0.08, "sine");
      };
      definitions.touch = { duration: 0.065, render: (o) => pastryPuff(o, 172, 0.055, 0.42) };
      definitions.press = { duration: 0.115, render: (o) => pastryPuff(o, 148, 0.1, 0.66) };
      definitions.pull = { duration: 0.12, render: (o) => this.tone(o, now, 142 * pitch, 154 * pitch, 0.105, volume * 0.34, "sine") };
      definitions.release = { duration: 0.145, render: (o) => pastryPuff(o, 178, 0.125, 0.74) };
      definitions.wall = { duration: 0.115, render: (o) => pastryPuff(o, 132, 0.1, 0.7) };
      definitions.floor = { duration: 0.145, render: (o) => pastryPuff(o, 116, 0.125, 0.8) };
    }
    if (profile.material === "crispy") {
      const crisp = (o: GainNode, amount: number, low = 1700) => {
        const base = low * 0.22;
        this.tone(o, now, base * pitch, base * pitch * 0.9, 0.075, volume * amount * 0.42, "sine");
        this.tone(o, now + 0.025, base * pitch * 1.36, base * pitch * 1.22, 0.065, volume * amount * 0.16, "sine");
      };
      definitions.touch = { duration: 0.09, render: (o) => crisp(o, 0.52, 2100) };
      definitions.press = { duration: 0.11, render: (o) => crisp(o, 0.82, 1650) };
      definitions.pull = { duration: 0.1, render: (o) => crisp(o, 0.46, 2300) };
      definitions.release = { duration: 0.12, render: (o) => crisp(o, 0.92, 1450) };
      definitions.wall = { duration: 0.11, render: (o) => crisp(o, 0.8, 1350) };
      definitions.floor = { duration: 0.13, render: (o) => crisp(o, 1, 1100) };
      definitions.compressed = { duration: 0.1, render: (o) => crisp(o, 0.76, 1550) };
      definitions.spin = { duration: 0.08, render: (o) => crisp(o, 0.3, 2700) };
    }
    if (profile.material === "jelly") {
      definitions.touch = { duration: 0.1, render: (o) => this.tone(o, now, 184 * pitch, 202 * pitch, 0.085, volume * 0.38, "sine") };
      definitions.press = { duration: 0.14, render: (o) => this.tone(o, now, 168 * pitch, 132 * pitch, 0.125, volume * 0.56, "sine") };
      definitions.pull = { duration: 0.14, render: (o) => this.tone(o, now, 156 * pitch, 174 * pitch, 0.12, volume * 0.3, "sine") };
      definitions.release = { duration: 0.17, render: (o) => this.tone(o, now, 204 * pitch, 146 * pitch, 0.15, volume * 0.62, "sine") };
      definitions.wall = { duration: 0.13, render: (o) => this.tone(o, now, 152 * pitch, 104 * pitch, 0.115, volume * 0.62, "sine") };
      definitions.floor = { duration: 0.16, render: (o) => this.tone(o, now, 136 * pitch, 92 * pitch, 0.14, volume * 0.7, "sine") };
    }
    if (profile.material === "airy") {
      definitions.touch = { duration: 0.12, render: (o) => this.tone(o, now, 126 * pitch, 132 * pitch, 0.105, volume * 0.24, "sine") };
      definitions.press = { duration: 0.18, render: (o) => this.tone(o, now, 118 * pitch, 92 * pitch, 0.16, volume * 0.38, "sine") };
      definitions.pull = { duration: 0.17, render: (o) => this.tone(o, now, 112 * pitch, 124 * pitch, 0.15, volume * 0.2, "sine") };
      definitions.release = { duration: 0.2, render: (o) => this.tone(o, now, 138 * pitch, 98 * pitch, 0.18, volume * 0.42, "sine") };
      definitions.wall = { duration: 0.16, render: (o) => this.tone(o, now, 104 * pitch, 76 * pitch, 0.14, volume * 0.38, "sine") };
      definitions.floor = { duration: 0.19, render: (o) => this.tone(o, now, 96 * pitch, 68 * pitch, 0.17, volume * 0.44, "sine") };
    }
    if (profile.material === "wooden") {
      const woodTap = (o: GainNode, start: number, amount: number) => this.tone(o, now, start * pitch, start * pitch * 0.72, 0.055, volume * amount, "triangle");
      definitions.touch = { duration: 0.065, render: (o) => woodTap(o, 154, 0.32) };
      definitions.press = { duration: 0.085, render: (o) => woodTap(o, 138, 0.5) };
      definitions.pull = { duration: 0.09, render: (o) => this.tone(o, now, 122 * pitch, 130 * pitch, 0.075, volume * 0.22, "sine") };
      definitions.release = { duration: 0.085, render: (o) => woodTap(o, 168, 0.58) };
      definitions.wall = { duration: 0.08, render: (o) => woodTap(o, 126, 0.56) };
      definitions.floor = { duration: 0.09, render: (o) => woodTap(o, 112, 0.64) };
      definitions.spin = { duration: 0.06, render: (o) => woodTap(o, 146, 0.18) };
    }
    const definition = definitions[cue];
    // Slight random detune keeps repeated touches from sounding identical.
    const detune = 0.985 + Math.random() * 0.03;
    this.voice(definition.duration, (output) => {
      definition.render(output);
      // Bright overtone + transient layer: most cue fundamentals sit below
      // 300Hz where phone speakers are weak, so this is what actually reads
      // as "clear" on device without raising overall volume.
      if (sparkle > 0.05 && cue !== "rocketLaunch") {
        const base = 720 * pitch * detune;
        this.tone(output, now + 0.004, base, base * 0.94, 0.09, volume * 0.16 * sparkle, "sine");
        this.noiseBurst(output, now, 0.035, volume * 0.1 * sparkle, 2600);
      }
    });
  }
}

export const soundEngine = new SoundEngine();
