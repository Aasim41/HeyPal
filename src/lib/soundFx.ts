// Synthesized Fintech Sound FX & Haptics Engine (0 KB audio files)
// Uses HTML5 Web Audio API Oscillators & Envelopes

class SoundEngine {
  private ctx: AudioContext | null = null;
  private lastTapAt = 0;
  private lastCustomSoundAt = 0;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return true;
  }

  public isHapticsEnabled(): boolean {
    return true;
  }

  public triggerHaptic(pattern: number | number[] = 12) {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(pattern);
      }
    } catch {}
  }

  // 0. Crisp UI Tap (for buttons & navigation feedback)
  public playTap() {
    const ts = Date.now();
    if (ts - this.lastTapAt < 40 || ts - this.lastCustomSoundAt < 120) return;
    this.lastTapAt = ts;

    this.triggerHaptic(10);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(680, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.032);

      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };

      osc.start(now);
      osc.stop(now + 0.035);
    } catch {}
  }

  // 1. Subtle Coin Clink (for cards, vault & micro-interactions)
  public playCoin() {
    this.lastCustomSoundAt = Date.now();
    this.triggerHaptic(15);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(2200, now + 0.04);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.08);
    } catch {}
  }

  // 2. Uplifting Success Chime (for saved entries, goals & confirmations)
  public playSuccess() {
    this.lastCustomSoundAt = Date.now();
    this.triggerHaptic([22, 30, 28]);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const freqs = [740, 1108];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startTime = now + idx * 0.06;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startTime);

        gain.gain.setValueAtTime(0.12, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.32);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + 0.32);
      });
    } catch {}
  }

  // 3. Soft Thud (for delete, cancel & dismiss actions)
  public playSoftThud() {
    this.lastCustomSoundAt = Date.now();
    this.triggerHaptic([18, 25]);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.07);

      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.075);
    } catch {}
  }

  // 4. Fintech "Cha-Ching / Cash Register" Bell (for payments logged & settled)
  public playChaChing() {
    this.lastCustomSoundAt = Date.now();
    this.triggerHaptic([35, 45, 55]);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'square';
      click.frequency.setValueAtTime(180, now);
      clickGain.gain.setValueAtTime(0.07, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      click.connect(clickGain);
      clickGain.connect(ctx.destination);
      click.start(now);
      click.stop(now + 0.03);

      const bellPitches = [1320, 1980];
      bellPitches.forEach((p, i) => {
        const bell = ctx.createOscillator();
        const bellGain = ctx.createGain();
        const bellStart = now + 0.04 + i * 0.08;

        bell.type = 'sine';
        bell.frequency.setValueAtTime(p, bellStart);

        bellGain.gain.setValueAtTime(0.16, bellStart);
        bellGain.gain.exponentialRampToValueAtTime(0.0001, bellStart + 0.5);

        bell.connect(bellGain);
        bellGain.connect(ctx.destination);

        bell.start(bellStart);
        bell.stop(bellStart + 0.5);
      });
    } catch {}
  }
}

export const soundFX = new SoundEngine();
