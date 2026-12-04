/**
 * Zero-dependency Web Audio API party sound engine:
 * - Synthesized snare drumroll with crescendo
 * - Mechanical slot-reel click ticks
 * - Triumphant celebration fanfare + sparkle shimmer
 */
export class StageSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private drumrollTimer: ReturnType<typeof setTimeout> | null = null;
  private drumrollActive = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (Ctx) this.ctx = new Ctx();
    }
    if (this.ctx?.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private triggerSnareHit(ctx: AudioContext, volume: number) {
    const now = ctx.currentTime;

    // Snare wire noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1850;
    filter.Q.value = 0.9;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.07);

    // Drum body thump
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.045);
    oscGain.gain.setValueAtTime(volume * 0.65, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  startDrumroll(enabled: boolean) {
    this.stopDrumroll();
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.drumrollActive = true;
    const startTime = performance.now();

    const step = () => {
      if (!this.drumrollActive) return;
      const elapsed = performance.now() - startTime;
      // Ramp intensity & speed over ~5.8s
      const progress = Math.min(elapsed / 5800, 1);
      const volume = 0.055 + progress * 0.095;
      const intervalMs = Math.max(44, Math.round(92 - progress * 46));

      this.triggerSnareHit(ctx, volume);
      this.drumrollTimer = setTimeout(step, intervalMs);
    };

    step();
  }

  stopDrumroll() {
    this.drumrollActive = false;
    if (this.drumrollTimer) {
      clearTimeout(this.drumrollTimer);
      this.drumrollTimer = null;
    }
  }

  playReelTick(enabled: boolean, pitchOffset = 0) {
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520 + pitchOffset * 28, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.035);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playCelebrationFanfare(enabled: boolean) {
    this.stopDrumroll();
    if (!enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Bright fanfare melody: C5 -> E5 -> G5 -> C6 (with brassy harmonics)
    const melody = [
      { freq: 523.25, delay: 0.0, dur: 0.16, vol: 0.12 },
      { freq: 659.25, delay: 0.1, dur: 0.16, vol: 0.12 },
      { freq: 783.99, delay: 0.2, dur: 0.18, vol: 0.13 },
      { freq: 1046.5, delay: 0.31, dur: 0.72, vol: 0.16 },
    ];

    for (const note of melody) {
      const start = now + note.delay;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "triangle";
      osc.frequency.value = note.freq;
      osc2.type = "sine";
      osc2.frequency.value = note.freq * 2;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.25;

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(note.vol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.dur);

      osc.connect(gain);
      osc2.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc2.start(start);
      osc.stop(start + note.dur + 0.02);
      osc2.stop(start + note.dur + 0.02);
    }

    // Warm C-major chord bed under final high C6
    const chord = [261.63, 329.63, 392.0, 523.25];
    for (const freq of chord) {
      const start = now + 0.31;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.055, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.85);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.88);
    }

    // High cymbal crash / sparkle shimmer
    const crash = ctx.createBufferSource();
    crash.buffer = this.getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 5500;
    const crashGain = ctx.createGain();
    const crashStart = now + 0.3;
    crashGain.gain.setValueAtTime(0.09, crashStart);
    crashGain.gain.exponentialRampToValueAtTime(0.001, crashStart + 0.24);
    crash.connect(hp);
    hp.connect(crashGain);
    crashGain.connect(ctx.destination);
    crash.start(crashStart);
    crash.stop(crashStart + 0.25);
  }

  dispose() {
    this.stopDrumroll();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
