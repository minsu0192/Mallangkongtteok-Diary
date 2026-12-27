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

// HQ tuning notes (2026-12-16). Peak budget into the compressor, worst case
// single cue at intensity 1 (verified by scripts/verify-sound.mjs):
//   SFX master 0.34 x cue volume <=0.26 x cueGain <=1 x layer sum <=1.35
//     => <=0.12 peak; character voice <=0.16 x 0.34 = 0.054;
//   BGM melody 0.048 x musicGain 0.5 x partial sum 1.43 = 0.034;
//   ambience bed RMS <=0.010. Everything sits under the compressor
//   threshold (-16dB = 0.158) alone, so the compressor only glues
//   overlaps instead of pumping on every touch.
// Phone speakers reproduce little below ~300Hz, so low fundamentals are
// kept for body/headphones but every cue also carries 2x/4x harmonics or
// a short transient in the 500Hz-4kHz band that actually reads on device.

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
  custard: { pitch: 0.86, gain: 0.98, sustain: 1.2, sparkle: 0.24 , material: "pastry" },
  soap: { pitch: 1.34, gain: 0.68, sustain: 0.76, sparkle: 0.86 , material: "jelly" },
  waterMochi: { pitch: 1.2, gain: 0.76, sustain: 0.94, sparkle: 0.92 , material: "jelly" },
  cloud: { pitch: 0.82, gain: 0.72, sustain: 1.34, sparkle: 0.2 , material: "airy" },
  greenApple: { pitch: 1.12, gain: 1.04, sustain: 0.72, sparkle: 0.72, material: "crispy" },
  cottonCandy: { pitch: 0.96, gain: 0.94, sustain: 1.08, sparkle: 0.34 , material: "pastry" },
  // 곰돌이: lowest, warmest profile — slow sustain, harmonic-rich (see renderCue).
  chocolateIceCream: { pitch: 0.82, gain: 0.95, sustain: 1.15, sparkle: 0.22, material: "softBody" },
  // 야옹이: clear, slightly bright so the "냥" cue cuts through BGM.
  donut: { pitch: 1.04, gain: 0.86, sustain: 0.9, sparkle: 0.3, material: "softBody" },
  crystalBall: { pitch: 1.18, gain: 0.82, sustain: 1.16, sparkle: 0.72 , material: "softBody" },

  rocket: { pitch: 0.72, gain: 1.08, sustain: 0.82, sparkle: 0.3 },
  fullMoon: { pitch: 1.18, gain: 0.72, sustain: 1.18, sparkle: 0.88 , material: "airy" },
  clock: { pitch: 1.42, gain: 0.82, sustain: 0.68, sparkle: 0.64 , material: "wooden" },
  star: { pitch: 1.3, gain: 0.78, sustain: 1.25, sparkle: 1 , material: "airy" },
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
  private readonly suspendReasons = new Set<"ad" | "visibility" | "video">();
  private readonly suspendReasonSince = new Map<"ad" | "visibility" | "video", number>();
  private lastResumeAttemptAt = -Infinity;
  private lastGestureUnlockAt = -Infinity;
  private lastVoiceAt = -Infinity;
  private lastRewardAt = -Infinity;
  private lastCueStreak: { cue: SoundCue; at: number; streak: number } | null = null;

  async unlock() {
    // No `enabled` gate here: the music toggle is independent of the
    // sound-effects toggle, so BGM/ambience must unlock even when
    // effects are off. Effect cues guard on `enabled` at their call sites.
    if (typeof window === "undefined") return;
    const AudioContextClass = window.AudioContext ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!this.context) {
      this.context = new AudioContextClass();
      // iOS WebView can park the context in a non-standard "interrupted"
      // state after ads, videos, calls, or backgrounding. Watch for it
      // and retry recovery instead of staying silent until some later
      // touch cue happens to call unlock().
      this.context.addEventListener("statechange", () => {
        const context = this.context;
        if (!context) return;
        if (context.state === "running") {
          this.nextStepTime = Math.max(this.nextStepTime, context.currentTime + 0.1);
          this.startScheduler();
          if (this.musicEnabled && (!this.ambienceNodes || this.ambienceDirty)) this.applyAmbience();
        } else {
          this.tryResume();
        }
      });
      this.compressor = this.context.createDynamicsCompressor();
      // Gentle glue only: single cues peak below threshold (see budget
      // above), so this catches cue+BGM overlaps without pumping.
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 2.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.18;
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? 0.34 : 0.0001;
      // SFX tone shaping: cut sub-90Hz energy phone speakers cannot
      // reproduce (it only eats compressor headroom) and add a mild
      // presence shelf so transients read at low device volume.
      const sfxHighpass = this.context.createBiquadFilter();
      sfxHighpass.type = "highpass";
      sfxHighpass.frequency.value = 90;
      sfxHighpass.Q.value = 0.5;
      const sfxPresence = this.context.createBiquadFilter();
      sfxPresence.type = "highshelf";
      sfxPresence.frequency.value = 3400;
      sfxPresence.gain.value = -1.5;
      this.master.connect(sfxHighpass);
      sfxHighpass.connect(sfxPresence);
      sfxPresence.connect(this.compressor);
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
    // 광고·영상·백그라운드 일시정지 중에는 unlock이 소리를 되살리면 안 된다.
    const resumePromise = this.context.state !== "running" && this.suspendReasons.size === 0
      && (typeof document === "undefined" || !document.hidden)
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
    if (this.suspendReasons.size > 0 && this.context.state === "running") {
      await this.context.suspend().catch(() => undefined);
    }
    this.startScheduler();
    // unlock() runs on every touch cue; only (re)build the ambience bed
    // when none is playing, otherwise beds stack and overlap.
    if (this.musicEnabled && (!this.ambienceNodes || this.ambienceDirty)) this.applyAmbience();
  }

  // Called on every app pointerdown (throttled here). A touch that
  // reached the app is proof the user is back in the app: it clears a
  // stale "visibility" reason, and an "ad" reason older than 10s whose
  // dismissed event never arrived (a still-playing full-screen ad
  // swallows touches natively, so they cannot reach this handler; the
  // 10s grace covers the brief load before the ad UI appears). The
  // "video" reason is never cleared here because the unlock-video
  // modal is in-app and its touches do reach the window.
  async unlockFromGesture() {
    const nowMs = performance.now();
    if (typeof document === "undefined" || !document.hidden) {
      this.suspendReasons.delete("visibility");
      this.suspendReasonSince.delete("visibility");
    }
    // "ad" 사유는 터치로 풀지 않는다. 광고 표시가 늦어진 경우 터치가
    // 광고 위에 음악을 되살릴 수 있어, dismissed의 resumeAfterAd만 푼다.
    if (this.context?.state === "running") return;
    if (nowMs - this.lastGestureUnlockAt < 800) {
      // Even when throttled, a just-cleared stale reason should let the
      // scheduler/statechange recovery path revive audio right away.
      this.tryResume(true);
      return;
    }
    this.lastGestureUnlockAt = nowMs;
    await this.unlock();
  }

  // Retry resuming whenever nothing legitimately holds audio paused.
  // Covers "suspended" and iOS's non-standard "interrupted" alike:
  // anything that is not "running"/"closed" gets a resume attempt.
  // Throttled so the 200ms scheduler tick cannot spam resume() calls;
  // a failed attempt (e.g. outside a user gesture) is retried on later
  // ticks and on the next touch.
  private tryResume(force = false) {
    const context = this.context;
    if (!context || context.state === "running" || context.state === "closed") return;
    if (this.suspendReasons.size > 0) return;
    if (typeof document !== "undefined" && document.hidden) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.lastResumeAttemptAt < 1000) return;
    this.lastResumeAttemptAt = nowMs;
    void context.resume().then(() => {
      if (this.suspendReasons.size > 0 || (typeof document !== "undefined" && document.hidden)) {
        void context.suspend().catch(() => undefined); return;
      }
      if (context.state !== "running") return;
      this.nextStepTime = Math.max(this.nextStepTime, context.currentTime + 0.1);
      this.startScheduler();
      if (this.musicEnabled && (!this.ambienceNodes || this.ambienceDirty)) this.applyAmbience();
    }).catch(() => undefined);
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
    if (!context) return;
    if (context.state !== "running") {
      // A visible document definitively ends a "visibility" suspension
      // even if its visibilitychange resume was missed.
      if (typeof document !== "undefined" && !document.hidden && this.suspendReasons.has("visibility")) {
        this.suspendReasons.delete("visibility");
        this.suspendReasonSince.delete("visibility");
      }
      // Self-heal: if no reason legitimately holds audio paused, keep
      // retrying (throttled) instead of staying silent forever.
      this.tryResume();
      return;
    }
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
      if (note > 0) {
        // Deterministic per-step velocity (+-10%) so the loop breathes
        // without random drift; downbeats stay a touch stronger.
        const velocity = 0.92 + ((step * 37) % 5) * 0.04 + (step % 8 === 0 ? 0.06 : 0);
        this.musicBoxNote(midiToFreq(note), this.nextStepTime, 0.048 * velocity);
      }
      if (step % 16 === 0) {
        const bass = BGM_BASS[Math.floor(step / 16) % BGM_BASS.length];
        this.musicBoxNote(midiToFreq(bass + 12), this.nextStepTime, 0.03);
        this.musicBoxNote(midiToFreq(bass + 19), this.nextStepTime + BGM_STEP_SECONDS * 4, 0.018);
      }
      this.bgmStep += 1;
      this.nextStepTime += BGM_STEP_SECONDS;
    }
  }

  private musicBoxNote(freq: number, start: number, gainValue: number) {
    if (!this.musicGain) return;
    // Music-box tine: fundamental + 2x body + 3x sheen + a short
    // inharmonic 4.2x partial for the metallic pluck attack. Partial
    // sum 1.43x, compensated by the lower 0.048 melody gain.
    this.tone(this.musicGain, start, freq, freq * 0.999, 1.4, gainValue, "sine", { attack: 0.003 });
    this.tone(this.musicGain, start, freq * 2, freq * 1.998, 0.7, gainValue * 0.28, "sine", { attack: 0.003 });
    this.tone(this.musicGain, start, freq * 3, freq * 2.997, 0.32, gainValue * 0.1, "sine", { attack: 0.002 });
    this.tone(this.musicGain, start, freq * 4.2, freq * 4.18, 0.14, gainValue * 0.05, "sine", { attack: 0.0015 });
  }

  private birdChirp() {
    if (!this.ambienceGain || !this.context) return;
    const now = this.context.currentTime;
    const base = 2400 + Math.random() * 900;
    const chirps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < chirps; i += 1) {
      this.tone(this.ambienceGain, now + i * 0.13, base, base * 1.28, 0.09, 0.02, "sine");
    }
  }

  private cricketChirp() {
    if (!this.ambienceGain || !this.context) return;
    const now = this.context.currentTime;
    // Soft night chirp, not a high tick: lower, slower and quieter.
    for (let i = 0; i < 2; i += 1) {
      this.tone(this.ambienceGain, now + i * 0.16, 2900, 2750, 0.11, 0.004, "sine", { attack: 0.035 });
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
      sea: { type: "lowpass", freq: 520, level: 0.05, lfoHz: 0.09, lfoDepth: 0.026 },
      forest: { type: "bandpass", freq: 900, level: 0.02, lfoHz: 0.05, lfoDepth: 0.007 },
      night: { type: "lowpass", freq: 380, level: 0.018, lfoHz: 0.04, lfoDepth: 0.005 },
      indoor: { type: "lowpass", freq: 300, level: 0.011, lfoHz: 0.03, lfoDepth: 0.002 },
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
    const bedHighpass = context.createBiquadFilter();
    bedHighpass.type = "highpass";
    bedHighpass.frequency.value = 70;
    bedHighpass.Q.value = 0.5;
    source.connect(bedHighpass);
    bedHighpass.connect(filter);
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

  suspendForVideo() {
    this.suspendFor("video");
  }

  resumeAfterVideo() {
    this.resumeFor("video");
  }

  // Pause app audio while the page is backgrounded, then resume on return
  // (unless an ad is still holding its own suspension).
  suspendForVisibility() {
    this.suspendFor("visibility");
  }

  resumeForVisibility() {
    this.resumeFor("visibility");
  }

  private suspendFor(reason: "ad" | "visibility" | "video") {
    if (!this.suspendReasons.has(reason)) {
      this.suspendReasonSince.set(reason, performance.now());
    }
    this.suspendReasons.add(reason);
    if (this.context && this.context.state === "running") {
      void this.context.suspend().catch(() => undefined);
    }
  }

  private resumeFor(reason: "ad" | "visibility" | "video") {
    this.suspendReasons.delete(reason);
    this.suspendReasonSince.delete(reason);
    if (this.suspendReasons.size > 0) return;
    // No SFX-toggle gate: BGM may be on while effects are off.
    // tryResume covers "interrupted" as well as "suspended"; if this
    // attempt is rejected outside a user gesture, the scheduler tick
    // and the next touch keep retrying.
    this.tryResume(true);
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
    this.master.gain.setTargetAtTime(enabled ? 0.34 : 0.0001, now, enabled ? 0.02 : 0.012);
  }

  playCharacterVoice(speciesId: MalangSpeciesId, strong = false) {
    if (!this.enabled || typeof window === "undefined") return;
    const voiceNowMs = performance.now();
    // Strong (hard-press) cues may answer sooner; normal cues keep a
    // relaxed gap so voices never machine-gun while stroking.
    if (voiceNowMs - this.lastVoiceAt < (strong ? 500 : 900)) return;
    this.lastVoiceAt = voiceNowMs;
    if (speciesId === "donut") {
      void this.unlock().then(() => {
        const context = this.context;
        if (!context || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
        const now = context.currentTime;
        this.voice(0.62, (output) => {
          // 야옹이 "냥~": a clear rising-then-falling meow. The 2x/3x
          // harmonics (formant-ish, ~1-2kHz) are what make it read as a
          // cat on a phone speaker; fundamental alone sounds like a beep.
          // Peak sum <= 0.15 pre-master, in line with other voices.
          const meowPitch = 0.97 + Math.random() * 0.06;
          const g = strong ? 1.18 : 1;
          const f0 = (strong ? 500 : 460) * meowPitch;
          const f1 = (strong ? 740 : 680) * meowPitch;
          const f2 = (strong ? 380 : 350) * meowPitch;
          this.tone(output, now, f0, f1, 0.2, 0.07 * g, "sine", { attack: 0.025 });
          this.tone(output, now, f0 * 2, f1 * 2, 0.18, 0.026 * g, "sine", { attack: 0.03 });
          this.tone(output, now + 0.15, f1, f2, 0.4, 0.1 * g, "sine", { attack: 0.02 });
          this.tone(output, now + 0.15, f1 * 2, f2 * 2, 0.34, 0.038 * g, "sine", { attack: 0.025 });
          this.tone(output, now + 0.17, f1 * 3, f2 * 3, 0.22, 0.012 * g, "sine", { attack: 0.03 });
          // Tiny breath transient at the onset, like a real "ㄴ" attack.
          this.noiseBand(output, now, 0.05, 0.008 * g, "bandpass", 1800, 1.2);
        });
      }).catch(() => undefined);
      return;
    }
    if (speciesId === "chocolateIceCream") {
      void this.unlock().then(() => {
        const context = this.context;
        if (!context || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
        const now = context.currentTime;
        this.voice(0.85, (output) => {
          // 곰돌이 "곰~": low, slow, chesty. Fundamental ~185Hz is weak
          // on phone speakers, so the 2x (0.42x) and 3x (0.14x) harmonics
          // carry the warmth while the fundamental gives headphone body.
          // Slow 45ms attack = 든든하고 느긋한 형, no sharp onset.
          const bearPitch = 0.97 + Math.random() * 0.05;
          const g = strong ? 1.2 : 1;
          const f0 = (strong ? 208 : 196) * bearPitch;
          const f1 = (strong ? 175 : 165) * bearPitch;
          this.tone(output, now, f0, f0 * 1.04, 0.3, 0.085 * g, "sine", { attack: 0.045 });
          this.tone(output, now, f0 * 2, f0 * 2.08, 0.3, 0.036 * g, "sine", { attack: 0.05 });
          this.tone(output, now, f0 * 3, f0 * 3.1, 0.22, 0.012 * g, "sine", { attack: 0.055 });
          this.tone(output, now + 0.26, f0 * 1.02, f1, 0.5, 0.1 * g, "sine", { attack: 0.04 });
          this.tone(output, now + 0.26, f0 * 2.04, f1 * 2, 0.46, 0.042 * g, "sine", { attack: 0.045 });
          this.tone(output, now + 0.26, f0 * 3.06, f1 * 3, 0.34, 0.014 * g, "sine", { attack: 0.05 });
          // Soft breath under the second syllable.
          this.noiseBand(output, now + 0.24, 0.4, 0.006 * g, "lowpass", 600, 0.5);
        });
      }).catch(() => undefined);
      return;
    }
    // Short synthesized voice cue per species: base pitch, syllable contour
    // (frequency multipliers), wave shape and loudness. Zero bundle cost.
    const VOICES: Record<Exclude<MalangSpeciesId, "donut" | "chocolateIceCream">, { base: number; contour: number[]; wave: OscillatorType; gain: number; gap: number }> = {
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
      crystalBall: { base: 622, contour: [1, 0.94, 1.12], wave: "sine", gain: 0.055, gap: 0.14 },
      rocket: { base: 330, contour: [1, 1.5, 2], wave: "triangle", gain: 0.07, gap: 0.1 },
      fullMoon: { base: 740, contour: [1, 1.12, 1.26], wave: "sine", gain: 0.045, gap: 0.16 },
      clock: { base: 880, contour: [1, 1, 1.19], wave: "triangle", gain: 0.05, gap: 0.09 },
      star: { base: 988, contour: [1, 1.26, 1.5], wave: "sine", gain: 0.05, gap: 0.17 },
    };
    const voiceProfile = VOICES[speciesId];
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running" || this.voiceCount >= MAX_VOICES) return;
      const lift = strong ? 1.12 : 1;
      const wobble = 0.975 + Math.random() * 0.05;
      const gapJitter = 0.92 + Math.random() * 0.16;
      this.voice(0.9, (output, now) => {
        voiceProfile.contour.forEach((mult, i) => {
          const freq = voiceProfile.base * mult * lift * wobble;
          const start = now + i * voiceProfile.gap * gapJitter;
          const last = i === voiceProfile.contour.length - 1;
          // Syllables taper like speech instead of equal beeps.
          const taper = last ? 0.85 : 1;
          const g = voiceProfile.gain * (strong ? 1.2 : 1) * taper;
          this.tone(output, start, freq, freq * (last ? 0.9 : 1.05), 0.19, g, voiceProfile.wave, { attack: 0.018 });
          this.tone(output, start, freq * 2, freq * 1.9, 0.13, g * 0.2, "sine", { attack: 0.02 });
          this.tone(output, start, freq * 3, freq * 2.85, 0.08, g * 0.06, "sine", { attack: 0.022 });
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
        // Gentle alarm chime instead of rapid ticking bells.
        [1046.5, 1318.5, 1046.5].forEach((bell, i) => {
          const start = now + i * 0.19;
          this.tone(output, start, bell, bell * 0.995, 0.24, 0.055, "sine", { attack: 0.012 });
          this.tone(output, start, bell * 0.5, bell * 0.498, 0.26, 0.02, "sine", { attack: 0.014 });
        });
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
        // Pulling the clock rings a soft rising chime, not a tick burst.
        [880, 1046.5, 1318.5, 1568].forEach((bell, i) => {
          const start = now + i * 0.16;
          this.tone(output, start, bell, bell * 0.995, 0.26, 0.052, "sine", { attack: 0.012 });
          this.tone(output, start, bell * 0.5, bell * 0.498, 0.28, 0.018, "sine", { attack: 0.014 });
        });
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
    const rewardNowMs = performance.now();
    if (rewardNowMs - this.lastRewardAt < 600) return;
    this.lastRewardAt = rewardNowMs;
    void this.unlock().then(() => {
      const context = this.context;
      if (!context || context.state !== "running") return;
      const notes = kind === "unlock"
        ? [659.25, 783.99, 987.77, 1318.51]
        : kind === "boost"
          ? [783.99, 987.77, 1174.66]
          : [659.25, 987.77, 1318.51];
      this.voice(1.1, (output, now) => {
        // Low root under the arpeggio gives body on headphones; the
        // arpeggio itself stays in the phone-friendly 650-1350Hz band.
        this.tone(output, now, 523.25, 523.25, 0.6, 0.045, "sine", { attack: 0.01 });
        notes.forEach((freq, i) => {
          const start = now + i * 0.11;
          const accent = i === notes.length - 1 ? 1 : 0.88;
          this.tone(output, start, freq, freq * 0.998, 0.42, 0.1 * accent, "triangle", { attack: 0.004 });
          this.tone(output, start, freq * 2, freq * 1.996, 0.3, 0.026 * accent, "sine", { attack: 0.004 });
          this.tone(output, start, freq * 3, freq * 2.994, 0.16, 0.008 * accent, "sine", { attack: 0.003 });
        });
        const tail = now + notes.length * 0.11 + 0.05;
        this.noiseBand(output, tail, 0.22, 0.006, "lowpass", 2400, 0.5);
        this.tone(output, tail, 1567.98, 1567.98, 0.5, 0.04, "sine", { attack: 0.006 });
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

  private tone(output: AudioNode, now: number, frequency: number, endFrequency: number, duration: number, gainValue: number, type: OscillatorType = "sine", options: { attack?: number } = {}) {
    const context = this.context!;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(35, frequency), now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, endFrequency), now + duration);
    // Two-stage decay: hold 38% of peak at 35% of the duration, then
    // fall away. A single exponential is -27dB by its midpoint and
    // sounds like a thin blip; this keeps the same peak (balance
    // unchanged) with roughly +4dB more body energy.
    const attack = Math.min(options.attack ?? 0.006, duration * 0.4);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), now + attack);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue * 0.38), now + attack + duration * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(output);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.015);
  }


  // Filtered noise for material transients (crisp, wood tick, breath,
  // rocket rumble). Envelope decays in the buffer itself so the onset
  // transient is immediate; gain only sets the peak.
  private noiseBand(output: AudioNode, now: number, duration: number, gainValue: number, type: BiquadFilterType, frequency: number, q = 0.7, endFrequency?: number) {
    const context = this.context!;
    const frames = Math.max(1, Math.floor(context.sampleRate * duration));
    const buffer = context.createBuffer(1, frames, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2.8);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    filter.type = type; filter.frequency.setValueAtTime(frequency, now); filter.Q.value = q;
    if (endFrequency) filter.frequency.exponentialRampToValueAtTime(endFrequency, now + duration);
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
    // Micro-variation against repetition fatigue: +-1% pitch (about
    // +-17 cents, inaudible as "wrong note", audible as "not a loop")
    // and +-7% gain on every cue.
    pitch *= 0.99 + Math.random() * 0.02;
    const gainJitter = 0.93 + Math.random() * 0.14;
    // Rapid repeats of the same cue step down 12% each (max 3 steps,
    // -32%) so stroking/bouncing does not get harsh; a 280ms pause
    // resets to full level.
    const nowMs = performance.now();
    const prev = this.lastCueStreak;
    const streak = prev && prev.cue === cue && nowMs - prev.at < 280 ? Math.min(prev.streak + 1, 3) : 0;
    this.lastCueStreak = { cue, at: nowMs, streak };
    const volume = (0.032 + Math.pow(intensity, 1.45) * 0.228) * profile.gain * cueGain[cue]
      * gainJitter * Math.pow(0.88, streak);
    const d = profile.sustain;
    const sparkle = profile.sparkle;
    const definitions: Record<SoundCue, { duration: number; render: (output: GainNode) => void }> = {
      touch: { duration: 0.07 * d, render: (o) => this.tone(o, now, 150 * pitch, 158 * pitch, 0.06 * d, volume * 0.52, "sine") },
      press: { duration: 0.11 * d, render: (o) => this.tone(o, now, 136 * pitch, 104 * pitch, 0.1 * d, volume * 0.7, "sine") },
      pull: { duration: 0.12 * d, render: (o) => {
        this.tone(o, now, 140 * pitch, 164 * pitch, 0.11 * d, volume * 0.42, "sine", { attack: 0.02 });
        this.tone(o, now, 280 * pitch, 328 * pitch, 0.1 * d, volume * 0.14, "sine", { attack: 0.025 });
      } },
      release: { duration: 0.15 * d, render: (o) => {
        this.tone(o, now, 164 * pitch, 124 * pitch, 0.13 * d, volume * 0.78, "sine");
        this.tone(o, now + 0.018, 98 * pitch, 84 * pitch, 0.105 * d, volume * 0.28, "sine");
        // Elastic "boing" harmonic that survives phone speakers.
        this.tone(o, now, 328 * pitch, 248 * pitch, 0.1 * d, volume * 0.2, "sine");
      } },
      spin: { duration: 0.09 * d, render: (o) => this.tone(o, now, 142 * pitch, 156 * pitch, 0.075 * d, volume * 0.24, "sine") },
      wall: { duration: 0.12 * d, render: (o) => this.tone(o, now, 118 * pitch, 84 * pitch, 0.105 * d, volume * 0.76, "sine") },
      floor: { duration: 0.15 * d, render: (o) => this.tone(o, now, 104 * pitch, 72 * pitch, 0.135 * d, volume * 0.86, "sine") },
      compressed: { duration: 0.1 * d, render: (o) => this.tone(o, now, 124 * pitch, 94 * pitch, 0.085 * d, volume * 0.6, "sine") },
      soapBubble: { duration: 0.15 * d, render: (o) => this.tone(o, now, 310 * pitch, 390 * pitch, 0.12 * d, volume * 0.42, "sine") },
      custardSqueeze: { duration: 0.2 * d, render: (o) => this.tone(o, now, 118 * pitch, 72 * pitch, 0.18 * d, volume * 0.66, "sine") },
      custardRetract: { duration: 0.13 * d, render: (o) => this.tone(o, now, 108 * pitch, 138 * pitch, 0.115 * d, volume * 0.38, "sine") },
      tongue: { duration: 0.11 * d, render: (o) => this.tone(o, now, 176 * pitch, 138 * pitch, 0.095 * d, volume * 0.42, "sine") },
      rocketLaunch: { duration: 0.48 * d, render: (o) => {
        this.tone(o, now, 76 * pitch, 110 * pitch, 0.4 * d, volume * 0.5, "sine");
        this.tone(o, now + 0.025, 110 * pitch, 148 * pitch, 0.38 * d, volume * 0.22, "sine");
        this.tone(o, now + 0.04, 220 * pitch, 296 * pitch, 0.34 * d, volume * 0.1, "sine");
        // Exhaust rumble sweeping up through the audible band.
        this.noiseBand(o, now, 0.42 * d, volume * 0.3, "bandpass", 320, 0.8, 900);
      } }
    };
    if (profile.material === "elasticBall") {
      // A beach ball should answer with a rubbery, hollow bounce-thump, not a
      // wide descending pitch sweep — a steep sweep (e.g. 620Hz down to
      // 205Hz) reads as a laser/missile blip. Keep the pitch dip narrow and
      // lean on a short low-passed noise transient for the "boink" impact.
      const rubberThump = (o: GainNode, start: number, duration: number, amount = 1) => {
        this.tone(o, now, start * pitch, start * pitch * 0.8, duration, volume * amount, "sine");
        this.tone(o, now, start * pitch * 2, start * pitch * 1.7, duration * 0.6, volume * amount * 0.16, "sine");
        this.noiseBand(o, now, 0.03, volume * amount * 0.08, "bandpass", 900, 1);
      };
      definitions.touch = { duration: 0.07, render: (o) => rubberThump(o, 300, 0.06, 0.6) };
      definitions.press = { duration: 0.1, render: (o) => rubberThump(o, 235, 0.09, 0.85) };
      definitions.pull = { duration: 0.12, render: (o) => this.tone(o, now, 205 * pitch, (250 + intensity * 20) * pitch, 0.11, volume * 0.6, "sine", { attack: 0.02 }) };
      definitions.release = { duration: 0.15, render: (o) => rubberThump(o, 260, 0.13, 1.05) };
      definitions.wall = { duration: 0.12, render: (o) => rubberThump(o, 210, 0.1, 1.0) };
      definitions.floor = { duration: 0.15, render: (o) => rubberThump(o, 175, 0.13, 1.08) };
      definitions.compressed = { duration: 0.09, render: (o) => rubberThump(o, 165, 0.08, 0.8) };
      definitions.spin = { duration: 0.08, render: (o) => this.tone(o, now, 176 * pitch, 188 * pitch, 0.07, volume * 0.2, "sine") };
    }
    if (profile.material === "softBody") {
      const softThump = (o: GainNode, start: number, duration: number, amount = 1) => {
        this.tone(o, now, start * pitch, start * pitch * 0.88, duration, volume * amount, "sine", { attack: 0.012 });
        // Warm 2x/3x body: for 곰돌이 (pitch 0.82) this puts energy at
        // ~270/405Hz where phone speakers actually reproduce it.
        this.tone(o, now, start * pitch * 2, start * pitch * 1.76, duration * 0.85, volume * amount * 0.34, "sine", { attack: 0.014 });
        this.tone(o, now, start * pitch * 3, start * pitch * 2.64, duration * 0.55, volume * amount * 0.11, "sine", { attack: 0.016 });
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
        this.noiseBand(o, now, 0.045, volume * amount * 0.07, "lowpass", 900, 0.5);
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
        // Actual crunch transient — tones alone never read as "crispy".
        this.noiseBand(o, now, 0.055, volume * amount * 0.055, "lowpass", 1800, 0.5);
        this.noiseBand(o, now + 0.028, 0.05, volume * amount * 0.032, "lowpass", 1600, 0.5);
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
      const woodTap = (o: GainNode, start: number, amount: number) => {
        // Rounded wooden knock: soft attack and no sharp tick transient.
        this.tone(o, now, start * pitch, start * pitch * 0.78, 0.085, volume * amount * 0.82, "sine", { attack: 0.012 });
        this.tone(o, now, start * pitch * 2.2, start * pitch * 1.95, 0.055, volume * amount * 0.1, "sine", { attack: 0.014 });
      };
      definitions.touch = { duration: 0.065, render: (o) => woodTap(o, 154, 0.32) };
      definitions.press = { duration: 0.085, render: (o) => woodTap(o, 138, 0.5) };
      definitions.pull = { duration: 0.09, render: (o) => this.tone(o, now, 122 * pitch, 130 * pitch, 0.075, volume * 0.22, "sine") };
      definitions.release = { duration: 0.085, render: (o) => woodTap(o, 168, 0.58) };
      definitions.wall = { duration: 0.08, render: (o) => woodTap(o, 126, 0.56) };
      definitions.floor = { duration: 0.09, render: (o) => woodTap(o, 112, 0.64) };
      definitions.spin = { duration: 0.06, render: (o) => woodTap(o, 146, 0.18) };
    }
    const definition = definitions[cue];
    this.voice(definition.duration, (output) => {
      definition.render(output);
      // Bright overtone + transient layer: most cue fundamentals sit
      // below 300Hz where phone speakers are weak, so this is what
      // actually reads as "clear" on device without raising overall
      // volume. The overtone is the cue fundamental's 4th harmonic
      // (not a fixed 720Hz ping), so it fuses with the body tone
      // instead of sounding like a separate UI blip.
      if (sparkle > 0.05 && cue !== "rocketLaunch") {
        const cueBase: Record<SoundCue, number> = {
          touch: 150, press: 136, pull: 140, release: 164, spin: 142,
          wall: 118, floor: 104, compressed: 124, soapBubble: 310,
          custardSqueeze: 118, custardRetract: 108, tongue: 176,
          rocketLaunch: 76,
        };
        const base = cueBase[cue] * pitch * 4;
        // Soft overtone only. The old highpassed noise transient made
        // every touch read as a sharp "tick" on phone speakers.
        this.tone(output, now + 0.006, base, base * 0.96, 0.095, volume * 0.11 * sparkle, "sine", { attack: 0.014 });
      }
    });
  }
}

export const soundEngine = new SoundEngine();
