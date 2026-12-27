// Procedural Web Audio Synthesizer — zero external MP3 dependencies, instant unlock on touch!
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicBaseFreq = 261.63;
  private muted = false;
  private musicEnabled = true;
  private musicPlaying = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.34;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.34, this.ctx.currentTime, 0.03);
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) this.stopMusic();
    else if (this.musicPlaying) this.startMusicLoop();
  }

  setMusicKey(baseFreq: number): void {
    this.musicBaseFreq = baseFreq;
  }

  startMusic(): void {
    this.musicPlaying = true;
    if (this.musicEnabled) this.startMusicLoop();
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startMusicLoop(): void {
    this.stopMusic();
    // Upbeat cozy pastel-arcade groove in major pentatonic
    const scale = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245];
    const melody = [0, 2, 4, 2, 3, 5, 4, 2, 0, 1, 2, 4, 5, 4, 2, 1];
    const bass = [0, 0, 3, 3, 4, 4, 2, 2];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted || !this.musicEnabled || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const idx = this.musicStep % melody.length;
      const noteFreq = this.musicBaseFreq * scale[melody[idx]!]!;
      // Pluck lead
      this.playToneAt(noteFreq, t, 0.14, 'triangle', 0.045, noteFreq * 1.005);
      // Soft offbeat sparkle
      if (idx % 4 === 2) {
        this.playToneAt(noteFreq * 2, t, 0.09, 'sine', 0.025, noteFreq * 2.02);
      }
      // Warm bouncy bass
      if (idx % 2 === 0) {
        const bIdx = Math.floor(idx / 2) % bass.length;
        const bFreq = this.musicBaseFreq * 0.5 * scale[bass[bIdx]!]!;
        this.playToneAt(bFreq, t, 0.19, 'sine', 0.06, bFreq * 0.99);
      }
      this.musicStep += 1;
    }, 185);
  }

  private playToneAt(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), time);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), time + dur);
    }
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, endFreq?: number): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    this.playToneAt(freq, this.ctx.currentTime, dur, type, vol, endFreq);
  }

  playJump(): void {
    this.tone(240, 0.13, 'triangle', 0.18, 520);
  }

  playBonk(heavy = false): void {
    this.tone(heavy ? 185 : 220, heavy ? 0.24 : 0.14, 'square', heavy ? 0.22 : 0.12, 58);
    this.tone(heavy ? 95 : 130, 0.18, 'sine', 0.24, 42);
  }

  playDash(): void {
    this.tone(420, 0.11, 'sawtooth', 0.09, 170);
  }

  playSnap(): void {
    this.tone(680, 0.07, 'triangle', 0.12, 340);
  }

  playZap(): void {
    this.tone(920, 0.09, 'sawtooth', 0.08, 360);
    this.tone(1320, 0.06, 'square', 0.05, 580);
  }

  playWrap(): void {
    this.tone(520, 0.08, 'sine', 0.06, 1040);
  }

  playHorn(): void {
    this.tone(360, 0.18, 'sawtooth', 0.11, 355);
    this.tone(452, 0.18, 'sawtooth', 0.09, 446);
  }

  playHit(crit = false): void {
    if (crit) {
      this.tone(760, 0.11, 'triangle', 0.14, 1140);
    } else {
      this.tone(260 + Math.random() * 60, 0.055, 'triangle', 0.065, 160);
    }
  }

  playXp(comboPitch = 0): void {
    const f = Math.min(1250, 520 + comboPitch * 22);
    this.tone(f, 0.065, 'sine', 0.075, f * 1.18);
  }

  playCoin(): void {
    this.tone(880, 0.07, 'sine', 0.1, 1320);
  }

  playLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => {
      this.playToneAt(n, t + i * 0.075, 0.22, 'triangle', 0.15, n * 1.01);
    });
  }

  playChest(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => {
      this.playToneAt(n, t + i * 0.06, 0.26, 'sine', 0.14, n);
    });
  }

  playBossSpawn(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.playToneAt(165, t, 0.45, 'sawtooth', 0.16, 110);
    this.playToneAt(123, t + 0.18, 0.55, 'sawtooth', 0.18, 82);
  }

  playPlayerHurt(): void {
    this.tone(210, 0.16, 'sawtooth', 0.16, 75);
  }

  playSynergy(): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5];
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => {
      this.playToneAt(n, t + i * 0.065, 0.35, 'triangle', 0.16, n * 1.02);
    });
  }

  playPlop(): void {
    // Hollow wet rock-hole GOP-GOP popping sound!
    this.tone(175, 0.11, 'sine', 0.18, 540);
    if (this.ctx && this.masterGain && !this.muted && this.ctx.state === 'running') {
      this.playToneAt(230, this.ctx.currentTime + 0.075, 0.09, 'triangle', 0.14, 620);
    }
  }

  playClack(): void {
    // Crisp wooden Navratri Dandiya stick clack
    this.tone(1120, 0.045, 'triangle', 0.14, 620);
  }

  playBass(): void {
    // Warm sub-bass pulse from over-ear headphones
    this.tone(115, 0.24, 'sine', 0.25, 44);
    this.tone(220, 0.12, 'triangle', 0.08, 70);
  }

  playScooter(): void {
    // Cheeky Hippie@ Retro Scooter rev-up!
    this.tone(180, 0.22, 'sawtooth', 0.08, 410);
  }
}
