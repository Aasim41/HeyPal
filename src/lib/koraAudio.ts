'use client';

/**
 * Offline Web Audio API Ambient Sound Mixer for Focus Timer.
 * Three genuinely distinct, zero-MP3 procedural soundscapes:
 * - Soft Rain: pink mist + gentle breeze swell + soft randomized raindrop patter
 * - Brown Noise: steady ultra-deep Brownian blanket (zero modulation, pure masking)
 * - Cafe Ambience: multi-formant distant chatter cadence + occasional cup clink & steam hiss
 */
class AmbientMixer {
  private ctx: AudioContext | null = null;
  private gains: Record<'rain' | 'brown' | 'cafe', GainNode | null> = {
    rain: null,
    brown: null,
    cafe: null,
  };
  private volumes: Record<'rain' | 'brown' | 'cafe', number> = {
    rain: 0,
    brown: 0,
    cafe: 0,
  };
  private started = false;
  private rainDropTimer: number | null = null;
  private cafeEventTimer: number | null = null;
  private rainBus: GainNode | null = null;
  private cafeBus: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'white' | 'brown' | 'pink', seconds = 4): AudioBuffer {
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    } else if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.4;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  private scheduleRaindrop() {
    if (!this.ctx || !this.rainBus || this.volumes.rain <= 0.01) return;
    const now = this.ctx.currentTime;
    // Soft droplet burst
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const startFreq = 1600 + Math.random() * 2200;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.45, now + 0.045);

    const dropGain = this.ctx.createGain();
    dropGain.gain.setValueAtTime(0.0001, now);
    dropGain.gain.linearRampToValueAtTime(0.03 + Math.random() * 0.04, now + 0.006);
    dropGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05 + Math.random() * 0.04);

    osc.connect(dropGain).connect(this.rainBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  private scheduleCafeEvent() {
    if (!this.ctx || !this.cafeBus || this.volumes.cafe <= 0.01) return;
    const now = this.ctx.currentTime;
    const roll = Math.random();

    if (roll < 0.55) {
      // Subtle ceramic cup / saucer clink
      const f1 = 2150 + Math.random() * 700;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(f1, now);
      osc2.frequency.setValueAtTime(f1 * 1.52, now);

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + Math.random() * 0.12);

      osc1.connect(g);
      osc2.connect(g);
      g.connect(this.cafeBus);
      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.34);
      osc2.stop(now + 0.34);
    } else {
      // Gentle espresso steam wand puff
      const src = this.ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(this.ctx, 'white', 1.8);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.frequency.linearRampToValueAtTime(3400, now + 0.9);
      bp.Q.value = 1.8;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.45);

      src.connect(bp).connect(g).connect(this.cafeBus);
      src.start(now);
      src.stop(now + 1.55);
    }
  }

  private startEventLoops() {
    if (this.rainDropTimer === null) {
      this.rainDropTimer = window.setInterval(() => {
        if (Math.random() < 0.65) this.scheduleRaindrop();
        if (Math.random() < 0.28) window.setTimeout(() => this.scheduleRaindrop(), 90 + Math.random() * 110);
      }, 220);
    }
    if (this.cafeEventTimer === null) {
      this.cafeEventTimer = window.setInterval(() => {
        if (Math.random() < 0.48) this.scheduleCafeEvent();
      }, 3600);
    }
  }

  private initNodes() {
    if (this.started || typeof window === 'undefined') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // ── 1. SOFT RAIN (airy high-mid mist + gentle breeze swell + droplets) ──
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rainGain.connect(ctx.destination);
    this.rainBus = rainGain;
    this.gains.rain = rainGain;

    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.createNoiseBuffer(ctx, 'pink', 4);
    rainSrc.loop = true;

    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 700;

    const rainBp = ctx.createBiquadFilter();
    rainBp.type = 'bandpass';
    rainBp.frequency.value = 1850;
    rainBp.Q.value = 0.55;

    const rainSwell = ctx.createGain();
    rainSwell.gain.value = 0.55;
    const rainLfo = ctx.createOscillator();
    rainLfo.type = 'sine';
    rainLfo.frequency.value = 0.11;
    const rainLfoAmp = ctx.createGain();
    rainLfoAmp.gain.value = 0.18;
    rainLfo.connect(rainLfoAmp).connect(rainSwell.gain);
    rainLfo.start();

    rainSrc.connect(rainHp).connect(rainBp).connect(rainSwell).connect(rainGain);
    rainSrc.start();

    // ── 2. BROWN NOISE (steady ultra-deep warm low-end blanket, zero modulation) ──
    const brownSrc = ctx.createBufferSource();
    brownSrc.buffer = this.createNoiseBuffer(ctx, 'brown', 5);
    brownSrc.loop = true;

    const brownLow = ctx.createBiquadFilter();
    brownLow.type = 'lowpass';
    brownLow.frequency.value = 230;
    brownLow.Q.value = 0.5;

    const brownWarm = ctx.createBiquadFilter();
    brownWarm.type = 'lowshelf';
    brownWarm.frequency.value = 110;
    brownWarm.gain.value = 7;

    const brownGain = ctx.createGain();
    brownGain.gain.value = 0;
    brownSrc.connect(brownLow).connect(brownWarm).connect(brownGain).connect(ctx.destination);
    brownSrc.start();
    this.gains.brown = brownGain;

    // ── 3. CAFE AMBIENCE (distinct mid-range vocal formant chatter + room air + cups/steam) ──
    const cafeGain = ctx.createGain();
    cafeGain.gain.value = 0;
    cafeGain.connect(ctx.destination);
    this.cafeBus = cafeGain;
    this.gains.cafe = cafeGain;

    // Distant chatter voice layer A (male/low vocal formant 460 Hz)
    const chatterA = ctx.createBufferSource();
    chatterA.buffer = this.createNoiseBuffer(ctx, 'pink', 4);
    chatterA.loop = true;
    const formA = ctx.createBiquadFilter();
    formA.type = 'bandpass';
    formA.frequency.value = 460;
    formA.Q.value = 2.6;
    const modA = ctx.createGain();
    modA.gain.value = 0.42;
    const lfoA = ctx.createOscillator();
    lfoA.frequency.value = 1.15;
    const lfoAGain = ctx.createGain();
    lfoAGain.gain.value = 0.34;
    lfoA.connect(lfoAGain).connect(modA.gain);
    lfoA.start();
    chatterA.connect(formA).connect(modA).connect(cafeGain);
    chatterA.start();

    // Distant chatter voice layer B (higher vocal formant 980 Hz + pitch drift)
    const chatterB = ctx.createBufferSource();
    chatterB.buffer = this.createNoiseBuffer(ctx, 'white', 4);
    chatterB.loop = true;
    const formB = ctx.createBiquadFilter();
    formB.type = 'bandpass';
    formB.frequency.value = 980;
    formB.Q.value = 3.1;
    const pitchLfo = ctx.createOscillator();
    pitchLfo.frequency.value = 0.38;
    const pitchAmt = ctx.createGain();
    pitchAmt.gain.value = 210;
    pitchLfo.connect(pitchAmt).connect(formB.frequency);
    pitchLfo.start();
    const modB = ctx.createGain();
    modB.gain.value = 0.24;
    const lfoB = ctx.createOscillator();
    lfoB.frequency.value = 1.7;
    const lfoBGain = ctx.createGain();
    lfoBGain.gain.value = 0.2;
    lfoB.connect(lfoBGain).connect(modB.gain);
    lfoB.start();
    chatterB.connect(formB).connect(modB).connect(cafeGain);
    chatterB.start();

    // Warm airy room wall bed (distinctly mid-focused, NOT sub-bass like brown noise)
    const roomSrc = ctx.createBufferSource();
    roomSrc.buffer = this.createNoiseBuffer(ctx, 'pink', 3);
    roomSrc.loop = true;
    const roomBp = ctx.createBiquadFilter();
    roomBp.type = 'bandpass';
    roomBp.frequency.value = 680;
    roomBp.Q.value = 0.85;
    const roomGain = ctx.createGain();
    roomGain.gain.value = 0.28;
    roomSrc.connect(roomBp).connect(roomGain).connect(cafeGain);
    roomSrc.start();

    this.started = true;
    this.startEventLoops();
  }

  async setVolume(channel: 'rain' | 'brown' | 'cafe', volume01: number) {
    if (typeof window === 'undefined') return;
    const clamped = Math.max(0, Math.min(1, volume01));
    this.volumes[channel] = clamped;
    if (!this.started && clamped <= 0) return;
    this.initNodes();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    const node = this.gains[channel];
    if (node && this.ctx) {
      const scale = channel === 'brown' ? 0.55 : channel === 'cafe' ? 0.65 : 0.45;
      node.gain.setTargetAtTime(clamped * scale, this.ctx.currentTime, 0.12);
    }
  }

  stopAll() {
    this.volumes = { rain: 0, brown: 0, cafe: 0 };
    if (!this.ctx) return;
    (['rain', 'brown', 'cafe'] as const).forEach((ch) => {
      const node = this.gains[ch];
      if (node && this.ctx) node.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    });
  }
}

export const ambientMixer = new AmbientMixer();
