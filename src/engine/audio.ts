class ChiptuneAudio {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  // Upbeat Nusantara Pelog/Slendro-flavored 8-bit arcade melody (Hz)
  private readonly melody = [
    392, 0, 440, 523.25, 587.33, 0, 523.25, 440,
    392, 329.63, 392, 440, 523.25, 0, 659.25, 0,
    587.33, 523.25, 440, 392, 440, 0, 523.25, 587.33,
    659.25, 587.33, 523.25, 440, 392, 0, 329.63, 0,
  ];
  private readonly bass = [
    130.81, 0, 130.81, 196, 146.83, 0, 146.83, 196,
    130.81, 0, 164.81, 196, 174.61, 0, 196, 0,
    146.83, 0, 146.83, 220, 164.81, 0, 196, 0,
    130.81, 196, 164.81, 146.83, 130.81, 0, 98, 0,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setConfig(sfx: boolean, bgm: boolean): void {
    this.sfxEnabled = sfx;
    this.bgmEnabled = bgm;
    if (!bgm) {
      this.stopBgm();
    }
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    endFreq?: number,
    delay = 0
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  private playNoise(duration: number, volume: number, delay = 0): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration + 0.01);
  }

  public sfxClick(): void {
    this.playTone(620, 0.045, 'square', 0.08, 880);
  }

  public sfxPunch(): void {
    this.playNoise(0.055, 0.14);
    this.playTone(220, 0.07, 'square', 0.12, 85);
  }

  public sfxKick(): void {
    this.playNoise(0.08, 0.16);
    this.playTone(170, 0.1, 'sawtooth', 0.14, 58);
  }

  public sfxBlock(): void {
    this.playTone(760, 0.06, 'square', 0.1, 420);
    this.playTone(1120, 0.05, 'triangle', 0.08, 900, 0.015);
  }

  public sfxJump(): void {
    this.playTone(180, 0.11, 'square', 0.07, 460);
  }

  public sfxSpecial(): void {
    this.playTone(300, 0.14, 'sawtooth', 0.12, 740);
    this.playTone(520, 0.16, 'square', 0.09, 980, 0.05);
    this.playNoise(0.12, 0.09, 0.04);
  }

  public sfxUlti(): void {
    this.playTone(220, 0.18, 'sawtooth', 0.16, 880);
    this.playTone(440, 0.24, 'square', 0.14, 1320, 0.08);
    this.playNoise(0.28, 0.18, 0.12);
    this.playTone(140, 0.32, 'triangle', 0.18, 45, 0.15);
  }

  public sfxKo(): void {
    this.playNoise(0.32, 0.22);
    this.playTone(260, 0.42, 'sawtooth', 0.18, 42);
    this.playTone(180, 0.45, 'square', 0.14, 38, 0.08);
  }

  public sfxBell(): void {
    this.playTone(880, 0.25, 'triangle', 0.13, 860);
    this.playTone(1320, 0.2, 'square', 0.07, 1280);
  }

  public sfxBuff(): void {
    this.playTone(523.25, 0.07, 'square', 0.08);
    this.playTone(659.25, 0.07, 'square', 0.08, undefined, 0.06);
    this.playTone(783.99, 0.11, 'square', 0.09, undefined, 0.12);
  }

  public sfxVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === 3 ? 0.35 : 0.12, 'square', 0.1, undefined, idx * 0.11);
    });
  }

  public startBgm(): void {
    if (!this.bgmEnabled || this.bgmTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % this.melody.length;
      const lead = this.melody[idx];
      const bassNote = this.bass[idx];
      const now = this.ctx.currentTime;

      if (lead > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(lead, now);
        g.gain.setValueAtTime(0.032, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
      }
      if (bassNote > 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(bassNote, now);
        g.gain.setValueAtTime(0.048, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      }
      this.bgmStep += 1;
    }, 165);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const audio = new ChiptuneAudio();
