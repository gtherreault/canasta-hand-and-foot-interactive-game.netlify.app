import { DEAL_CARD_STAGGER_MS, computeDealSoundOffsetsMs } from './handDisplay';

class SoundEffects {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // Smoothly tapered white noise for authentic card-stock paper glide
      const env = Math.sin((i / length) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private scheduleCardSlide(
    ctx: AudioContext,
    startTime: number,
    pitchFactor: number = 1,
    volume: number = 0.085
  ) {
    // Layer 1: Crisp bandpass-filtered card paper swish across felt
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.6, startTime);
    filter.frequency.setValueAtTime(2450 * pitchFactor, startTime);
    filter.frequency.exponentialRampToValueAtTime(1180 * pitchFactor, startTime + 0.052);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.0001, startTime);
    noiseGain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.058);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(startTime);
    noise.stop(startTime + 0.065);

    // Layer 2: Soft tactile card-landing tap on felt table
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(175 * pitchFactor, startTime + 0.012);
    thump.frequency.exponentialRampToValueAtTime(76, startTime + 0.048);

    thumpGain.gain.setValueAtTime(0.0001, startTime + 0.012);
    thumpGain.gain.linearRampToValueAtTime(volume * 0.42, startTime + 0.018);
    thumpGain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.052);

    thump.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thump.start(startTime + 0.012);
    thump.stop(startTime + 0.056);
  }

  public playCardSlide(pitchFactor = 1) {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleCardSlide(ctx, ctx.currentTime, pitchFactor, 0.085);
  }

  /**
   * Plays a crisp, musical staggered card-deal flurry synchronized with the round-start spring deal wave,
   * followed by a distinct starter-discard snap onto the center felt.
   */
  public playRoundDealSequence(
    cardCount: number = 11,
    staggerMs: number = DEAL_CARD_STAGGER_MS
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const offsetsMs = computeDealSoundOffsetsMs(cardCount, staggerMs);
    if (offsetsMs.length === 0) return;

    const baseTime = ctx.currentTime + 0.02;
    offsetsMs.forEach((offsetMs, idx) => {
      const progress = offsetsMs.length > 1 ? idx / (offsetsMs.length - 1) : 0;
      const pitchFactor = 0.94 + progress * 0.14;
      const vol = 0.068 + progress * 0.022;
      this.scheduleCardSlide(ctx, baseTime + offsetMs / 1000, pitchFactor, vol);
    });

    // Final crisp starter discard card snap right as the last cards settle
    const lastOffsetSec = (offsetsMs[offsetsMs.length - 1] ?? 0) / 1000;
    this.scheduleCardSlide(ctx, baseTime + lastOffsetSec + 0.095, 1.16, 0.105);
  }

  public playTap() {
    const ctx = this.getContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }

  /**
   * Snappy two-card deck flick synchronized with drawing cards into hand.
   */
  public playDrawSnap(cardCount: number = 2) {
    const ctx = this.getContext();
    if (!ctx) return;
    const count = Math.max(1, Math.min(2, cardCount));
    const now = ctx.currentTime;
    for (let i = 0; i < count; i++) {
      this.scheduleCardSlide(ctx, now + i * 0.058, 1.04 + i * 0.08, 0.078);
    }
  }

  /**
   * Crisp felt-table card placement snap paired with a subtle bright harmonic cue for melds/extensions.
   */
  public playMeldSnap() {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.scheduleCardSlide(ctx, now, 1.12, 0.085);
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + 0.025 + idx * 0.052;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.068, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.14);
    });
  }

  /**
   * Clean single-card felt slap for discarding onto the center pile.
   */
  public playDiscardSnap() {
    const ctx = this.getContext();
    if (!ctx) return;
    this.scheduleCardSlide(ctx, ctx.currentTime, 0.9, 0.095);
  }

  public playMeld() {
    const ctx = this.getContext();
    if (!ctx) return;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.06;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  public playCanasta() {
    const ctx = this.getContext();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.07;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  public playReaction() {
    const ctx = this.getContext();
    if (!ctx) return;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = ctx.currentTime + idx * 0.065;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.055, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }
}

export const soundFx = new SoundEffects();

