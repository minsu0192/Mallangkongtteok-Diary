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
  | "tongue";

export type SoundOptions = {
  intensity?: number;
  pitch?: number;
  speciesId?: MalangSpeciesId;
};

const SOUND_ENABLED_KEY = "mallangkong:sound-enabled";
const MAX_VOICES = 12;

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
  tongue: 260
};

const SPECIES_PITCH: Partial<Record<MalangSpeciesId, number>> = {
  potato: 0.92,
  saltBread: 1.08,
  beachBall: 1.24,
  peach: 1.12,
  custard: 0.96,
  soap: 1.3,
  waterMochi: 1.16,
  cloud: 1.04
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
  private noiseBuffer: AudioBuffer | null = null;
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
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.18;
      this.master = this.context.createGain();
      this.master.gain.value = 0.32;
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
    this.master.gain.setTargetAtTime(enabled ? 0.32 : 0.0001, now, enabled ? 0.02 : 0.012);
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
      const speciesPitch = options.speciesId ? SPECIES_PITCH[options.speciesId] ?? 1 : 1;
      const pitch = clamp((options.pitch ?? 1) * speciesPitch, 0.62, 1.65);
      this.renderCue(cue, context.currentTime, intensity, pitch);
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

  private noise(output: AudioNode, now: number, duration: number, gainValue: number, frequency: number, type: BiquadFilterType = "bandpass") {
    const context = this.context!;
    if (!this.noiseBuffer) {
      this.noiseBuffer = context.createBuffer(1, Math.ceil(context.sampleRate * 0.5), context.sampleRate);
      const channel = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < channel.length; i += 1) channel[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = type === "bandpass" ? 1.8 : 0.7;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    source.start(now);
    source.stop(now + duration + 0.015);
  }

  private renderCue(cue: SoundCue, now: number, intensity: number, pitch: number) {
    const volume = 0.3 + intensity * 0.5;
    const definitions: Record<SoundCue, { duration: number; render: (output: GainNode) => void }> = {
      touch: { duration: 0.08, render: (o) => this.tone(o, now, 220 * pitch, 320 * pitch, 0.07, volume, "sine") },
      press: { duration: 0.15, render: (o) => { this.tone(o, now, 165 * pitch, 105 * pitch, 0.14, volume * 0.75, "triangle"); this.noise(o, now, 0.1, volume * 0.22, 620 * pitch, "lowpass"); } },
      pull: { duration: 0.12, render: (o) => this.tone(o, now, 180 * pitch, (240 + intensity * 150) * pitch, 0.11, volume * 0.68, "triangle") },
      release: { duration: 0.22, render: (o) => { this.tone(o, now, 320 * pitch, 145 * pitch, 0.2, volume, "sine"); this.tone(o, now + 0.035, 480 * pitch, 240 * pitch, 0.13, volume * 0.28, "sine"); } },
      spin: { duration: 0.16, render: (o) => this.noise(o, now, 0.15, volume * 0.42, 1250 * pitch, "bandpass") },
      wall: { duration: 0.13, render: (o) => { this.tone(o, now, 125 * pitch, 70 * pitch, 0.12, volume, "triangle"); this.noise(o, now, 0.07, volume * 0.25, 420, "lowpass"); } },
      floor: { duration: 0.18, render: (o) => { this.tone(o, now, 105 * pitch, 52 * pitch, 0.17, volume, "sine"); this.noise(o, now, 0.09, volume * 0.3, 340, "lowpass"); } },
      compressed: { duration: 0.11, render: (o) => this.noise(o, now, 0.1, volume * 0.5, 760 * pitch, "lowpass") },
      soapBubble: { duration: 0.2, render: (o) => { this.tone(o, now, 420 * pitch, 650 * pitch, 0.09, volume * 0.55); this.tone(o, now + 0.055, 520 * pitch, 820 * pitch, 0.11, volume * 0.42); } },
      custardSqueeze: { duration: 0.24, render: (o) => { this.tone(o, now, 145 * pitch, 205 * pitch, 0.22, volume * 0.55, "triangle"); this.noise(o, now, 0.2, volume * 0.2, 520, "lowpass"); } },
      custardRetract: { duration: 0.14, render: (o) => this.tone(o, now, 260 * pitch, 175 * pitch, 0.13, volume * 0.65, "sine") },
      tongue: { duration: 0.13, render: (o) => { this.tone(o, now, 360 * pitch, 520 * pitch, 0.08, volume * 0.62, "sine"); this.tone(o, now + 0.045, 250 * pitch, 190 * pitch, 0.075, volume * 0.34, "triangle"); } }
    };
    const definition = definitions[cue];
    this.voice(definition.duration, definition.render);
  }
}

export const soundEngine = new SoundEngine();
