// Web Audio Synthesizer for instant stage SFX + fallback melodies (no external files required)

export type StageSfxType =
  | "drumroll"
  | "fanfare"
  | "applause"
  | "correct"
  | "wrong"
  | "birthday";

class StageSfxEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(type: StageSfxType) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    switch (type) {
      case "drumroll":
        this.playDrumroll(ctx);
        break;
      case "fanfare":
        this.playFanfare(ctx);
        break;
      case "applause":
        this.playApplause(ctx);
        break;
      case "correct":
        this.playCorrect(ctx);
        break;
      case "wrong":
        this.playWrong(ctx);
        break;
      case "birthday":
        this.playBirthdayMelody(ctx);
        break;
    }
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    wave: OscillatorType = "triangle",
    gainPeak = 0.22
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.03);
  }

  private playDrumroll(ctx: AudioContext) {
    const now = ctx.currentTime;
    const totalBeats = 24;
    for (let i = 0; i < totalBeats; i++) {
      const t = now + i * 0.075;
      const intensity = 0.08 + (i / totalBeats) * 0.22;
      // Snare-like short filtered noise burst + low tom body
      const bufferSize = Math.floor(ctx.sampleRate * 0.06);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (bufferSize * 0.3));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1200 + i * 35;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(intensity, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(t);
    }
    // Final cymbal crash
    this.playTone(ctx, 130, now + totalBeats * 0.075, 0.35, "sine", 0.28);
  }

  private playFanfare(ctx: AudioContext) {
    const now = ctx.currentTime;
    // Triumphant brass chord progression: C5 -> E5 -> G5 -> C6!
    const notes: Array<[number, number, number]> = [
      [523.25, 0.0, 0.16],
      [659.25, 0.14, 0.16],
      [783.99, 0.28, 0.16],
      [1046.5, 0.44, 0.75],
      [783.99, 0.44, 0.75],
      [523.25, 0.44, 0.75],
    ];
    for (const [freq, offset, dur] of notes) {
      this.playTone(ctx, freq, now + offset, dur, "sawtooth", 0.12);
      this.playTone(ctx, freq, now + offset, dur, "triangle", 0.14);
    }
  }

  private playApplause(ctx: AudioContext) {
    const now = ctx.currentTime;
    // Layered filtered noise bursts simulating audience clapping
    for (let i = 0; i < 18; i++) {
      const t = now + Math.random() * 1.4;
      const dur = 0.07 + Math.random() * 0.06;
      const bufferSize = Math.floor(ctx.sampleRate * dur);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let j = 0; j < bufferSize; j++) {
        data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (bufferSize * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 900 + Math.random() * 1400;
      filter.Q.value = 1.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(t);
    }
  }

  private playCorrect(ctx: AudioContext) {
    const now = ctx.currentTime;
    this.playTone(ctx, 659.25, now, 0.15, "sine", 0.24);
    this.playTone(ctx, 880, now + 0.12, 0.35, "sine", 0.26);
    this.playTone(ctx, 1318.5, now + 0.22, 0.42, "triangle", 0.18);
  }

  private playWrong(ctx: AudioContext) {
    const now = ctx.currentTime;
    this.playTone(ctx, 220, now, 0.22, "sawtooth", 0.18);
    this.playTone(ctx, 165, now + 0.18, 0.38, "sawtooth", 0.2);
  }

  private playBirthdayMelody(ctx: AudioContext) {
    const now = ctx.currentTime;
    // Happy Birthday To You (first 2 joyful phrases)
    const seq: Array<[number, number, number]> = [
      [392.0, 0.0, 0.25], // G4
      [392.0, 0.28, 0.18], // G4
      [440.0, 0.5, 0.45], // A4
      [392.0, 1.0, 0.45], // G4
      [523.25, 1.5, 0.45], // C5
      [493.88, 2.0, 0.85], // B4

      [392.0, 3.0, 0.25], // G4
      [392.0, 3.28, 0.18], // G4
      [440.0, 3.5, 0.45], // A4
      [392.0, 4.0, 0.45], // G4
      [587.33, 4.5, 0.45], // D5
      [523.25, 5.0, 0.9], // C5
    ];
    for (const [freq, offset, dur] of seq) {
      this.playTone(ctx, freq, now + offset, dur, "triangle", 0.2);
      this.playTone(ctx, freq * 2, now + offset, dur * 0.7, "sine", 0.06);
    }
  }
}

export const stageSfx = new StageSfxEngine();

/** Smoothly fade HTMLAudioElement volume from current to target over durationMs */
export function fadeAudioVolume(
  audio: HTMLAudioElement,
  targetVolume: number,
  durationMs = 700
): () => void {
  const clampedTarget = Math.max(0, Math.min(1, targetVolume));
  const startVolume = Math.max(0, Math.min(1, audio.volume));
  if (durationMs <= 0 || Math.abs(clampedTarget - startVolume) < 0.01) {
    audio.volume = clampedTarget;
    return () => {};
  }

  const startTime = performance.now();
  let rafId = 0;
  let cancelled = false;

  const step = (now: number) => {
    if (cancelled) return;
    const progress = Math.min(1, (now - startTime) / durationMs);
    audio.volume = Math.max(0, Math.min(1, startVolume + (clampedTarget - startVolume) * progress));
    if (progress < 1) {
      rafId = requestAnimationFrame(step);
    }
  };
  rafId = requestAnimationFrame(step);

  return () => {
    cancelled = true;
    cancelAnimationFrame(rafId);
  };
}
