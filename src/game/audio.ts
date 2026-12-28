import type { MapId } from './types.ts';

interface MusicTheme {
  scale: number[];
  // 4 chords (root, 3rd, 5th as scale indices), 1 chord per 8 steps
  chords: Array<[number, number, number]>;
  // 32 steps (-1 = rest)
  melody: number[];
  // 16 steps (eighth notes)
  bass: number[];
  // 16 sparkle arpeggio steps (-1 = rest)
  arp: number[];
  stepMs: number;
  leadType: OscillatorType;
  padVol: number;
  swingMs?: number;
}

const MAJOR = [1, 1.12246, 1.25992, 1.33484, 1.49831, 1.68179, 1.88775, 2, 2.24492, 2.51984];
const LYDIAN = [1, 1.12246, 1.25992, 1.41421, 1.49831, 1.68179, 1.88775, 2, 2.24492, 2.51984];
const MINOR_POP = [1, 1.12246, 1.18921, 1.33484, 1.49831, 1.5874, 1.7818, 2, 2.24492, 2.37841];

// Rich 2-bar procedural synth themes — distinct feel for every Pune / date map!
const MAP_THEMES: Record<MapId, MusicTheme> = {
  bhs: {
    // Upbeat cozy pastel city-pop (I – V – vi – IV)
    scale: MAJOR,
    chords: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7]],
    melody: [
      4, -1, 5, 4, 2, -1, 0, 2,   4, -1, 6, 5, 4, -1, 2, -1,
      5, -1, 7, 5, 4, -1, 2, 4,   5, 4, 3, -1, 2, -1, 1, -1,
    ],
    bass: [0, 0, 4, 0,  4, 4, 1, 4,  5, 5, 2, 5,  3, 3, 4, 2],
    arp: [2, 4, 7, 4,   6, 4, 8, 6,  7, 5, 9, 7,  5, 3, 7, 5],
    stepMs: 145,
    leadType: 'triangle',
    padVol: 0.022,
  },
  osho_garden: {
    // Warm sunlit bamboo breeze (IV – I – ii – V)
    scale: LYDIAN,
    chords: [[3, 5, 7], [0, 2, 4], [1, 3, 5], [4, 6, 8]],
    melody: [
      5, -1, -1, 4, 3, -1, 5, -1,   4, -1, 2, -1, 0, -1, -1, 2,
      3, -1, 5, 4, 3, -1, 1, -1,    4, -1, 6, -1, 7, -1, 4, -1,
    ],
    bass: [3, -1, 5, -1,  0, -1, 4, -1,  1, -1, 5, -1,  4, -1, 2, 1],
    arp: [5, -1, 7, 5,    2, -1, 4, 2,   3, -1, 5, 3,   6, 4, 8, -1],
    stepMs: 162,
    leadType: 'sine',
    padVol: 0.026,
  },
  fc_road: {
    // Bouncy upbeat campus indie-groove (ii – V – I – vi)
    scale: MAJOR,
    chords: [[1, 3, 5], [4, 6, 8], [0, 2, 4], [5, 7, 9]],
    melody: [
      3, 5, -1, 6, 5, -1, 3, 1,   4, 6, -1, 7, 6, -1, 4, 2,
      7, -1, 5, 4, 2, -1, 4, 5,   7, 5, -1, 4, 2, -1, 0, -1,
    ],
    bass: [1, 1, 5, 3,  4, 4, 1, 4,  0, 0, 4, 2,  5, 5, 2, 4],
    arp: [3, 5, 8, 5,   4, 6, 8, 6,  2, 4, 7, 4,  5, 7, 9, 7],
    stepMs: 136,
    leadType: 'triangle',
    padVol: 0.02,
  },
  streets_of_europe: {
    // Cozy warm courtyard waltz-arpeggio (I – iii – IV – V)
    scale: MAJOR,
    chords: [[0, 2, 4], [2, 4, 6], [3, 5, 7], [4, 6, 8]],
    melody: [
      4, -1, 7, -1, 6, 5, 4, -1,   4, -1, 6, -1, 5, 4, 2, -1,
      5, -1, 8, -1, 7, 5, 3, -1,   6, -1, 7, 6, 4, -1, 2, -1,
    ],
    bass: [0, -1, 4, -1,  2, -1, 6, -1,  3, -1, 7, -1,  4, -1, 1, 4],
    arp: [4, 2, 7, 4,     6, 4, 9, 6,    7, 5, 8, 5,    6, 4, 8, 6],
    stepMs: 155,
    leadType: 'sine',
    padVol: 0.028,
  },
  phoenix_mall: {
    // Sparkling electric winter-atrium synth dance (vi – IV – I – V)
    scale: MINOR_POP,
    chords: [[0, 2, 4], [5, 7, 9], [2, 4, 6], [6, 8, 9]],
    melody: [
      4, 4, 7, -1, 6, 4, 2, 4,   5, 5, 8, -1, 7, 5, 3, 5,
      7, 7, 9, -1, 7, 6, 4, 2,   6, 4, 6, 7, 8, -1, 7, -1,
    ],
    bass: [0, 0, 4, 0,  5, 5, 2, 5,  2, 2, 6, 2,  6, 4, 6, 4],
    arp: [2, 4, 7, 4,   5, 7, 9, 7,  4, 6, 9, 6,  6, 8, 9, 8],
    stepMs: 128,
    leadType: 'triangle',
    padVol: 0.022,
  },
};

// Procedural multi-channel Web Audio Synthesizer (zero external MP3s, instant load!)
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: BiquadFilterNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicBaseFreq = 261.63;
  private currentMap: MapId = 'bhs';
  private bossActive = false;
  private muted = false;
  private musicEnabled = true;
  private musicPlaying = false;

  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.36;
      this.masterGain.connect(this.ctx.destination);

      // Gentle warm low-pass filter on the music bus so it never sounds piercing!
      this.musicBus = this.ctx.createBiquadFilter();
      this.musicBus.type = 'lowpass';
      this.musicBus.frequency.value = 2300;
      this.musicBus.Q.value = 0.7;
      this.musicBus.connect(this.masterGain);

      // Cache 0.25s noise buffer for crisp soft percussion (kick/hat/clap)
      const len = Math.floor(this.ctx.sampleRate * 0.25);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.03);
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) this.stopMusic();
    else if (this.musicPlaying) this.startMusicLoop();
  }

  setMusicKey(baseFreq: number, mapId?: MapId): void {
    this.musicBaseFreq = baseFreq;
    if (mapId) this.currentMap = mapId;
    if (this.musicPlaying && this.musicEnabled) this.startMusicLoop();
  }

  setBossActive(active: boolean): void {
    if (this.bossActive === active) return;
    this.bossActive = active;
    if (this.musicBus && this.ctx) {
      this.musicBus.frequency.setTargetAtTime(active ? 3600 : 2300, this.ctx.currentTime, 0.2);
    }
    if (this.musicPlaying && this.musicEnabled) this.startMusicLoop();
  }

  startMusic(): void {
    this.musicPlaying = true;
    if (this.musicEnabled && this.musicTimer === null) this.startMusicLoop();
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicTone(
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    endFreq?: number
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), time);
    if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(this.musicBus);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playHat(time: number, vol: number, open = false): void {
    if (!this.ctx || !this.musicBus || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = open ? 5200 : 7800;
    const g = this.ctx.createGain();
    const dur = open ? 0.09 : 0.032;
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playKick(time: number, vol: number): void {
    this.playMusicTone(148, time, 0.14, 'sine', vol, 46);
  }

  private startMusicLoop(): void {
    this.stopMusic();
    const theme = MAP_THEMES[this.currentMap];
    const stepMs = this.bossActive ? Math.round(theme.stepMs * 0.85) : theme.stepMs;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || !this.musicBus || this.muted || !this.musicEnabled || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime;
      const step = this.musicStep % 32;
      const chordIdx = Math.floor(step / 8);
      const chord = theme.chords[chordIdx]!;

      // 1. Lush warm pad chord stab at start of each bar!
      if (step % 8 === 0) {
        for (const deg of chord) {
          const cf = this.musicBaseFreq * 0.5 * theme.scale[deg]!;
          this.playMusicTone(cf, t, stepMs * 0.0075, 'triangle', theme.padVol);
        }
      }

      // 2. Soft groovy drum beat (kick on 0/4/8..., snare-snap on 4/12..., gentle hats)
      if (step % 8 === 0 || (this.bossActive && step % 4 === 0)) {
        this.playKick(t, this.bossActive ? 0.12 : 0.085);
      } else if (step % 8 === 4) {
        this.playHat(t, this.bossActive ? 0.052 : 0.032, true);
      }
      if (this.bossActive || step % 2 === 1) {
        this.playHat(t, this.bossActive ? 0.022 : 0.012, false);
      }

      // 3. Catchy lead melody
      const melDeg = theme.melody[step]!;
      if (melDeg >= 0) {
        const freq = this.musicBaseFreq * theme.scale[melDeg]!;
        this.playMusicTone(freq, t, stepMs * 0.00145, theme.leadType, this.bossActive ? 0.05 : 0.044, freq * 1.003);
      }

      // 4. Sparkly offbeat chime arpeggio
      if (step % 2 === 1) {
        const arpDeg = theme.arp[Math.floor(step / 2)]!;
        if (arpDeg >= 0) {
          const af = this.musicBaseFreq * 1.0 * theme.scale[arpDeg]!;
          this.playMusicTone(af, t, stepMs * 0.0011, 'sine', this.bossActive ? 0.026 : 0.019);
        }
      }

      // 5. Bouncy bassline on eighth notes
      if (step % 2 === 0) {
        const bDeg = theme.bass[Math.floor(step / 2)]!;
        if (bDeg >= 0) {
          const bf = this.musicBaseFreq * 0.5 * theme.scale[bDeg]!;
          this.playMusicTone(bf, t, stepMs * 0.00155, 'sine', this.bossActive ? 0.095 : 0.072, bf * 0.992);
          if (this.bossActive) {
            this.playMusicTone(bf * 2, t, stepMs * 0.0009, 'sawtooth', 0.015);
          }
        }
      }

      this.musicStep += 1;
    }, stepMs);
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
    if (crit) this.tone(760, 0.11, 'triangle', 0.14, 1140);
    else this.tone(260 + Math.random() * 60, 0.055, 'triangle', 0.065, 160);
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

  playEvolution(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => {
      this.playToneAt(n, t + i * 0.06, 0.45, 'triangle', 0.18, n * 1.015);
    });
  }

  playPlop(): void {
    this.tone(175, 0.11, 'sine', 0.18, 540);
    if (this.ctx && this.masterGain && !this.muted && this.ctx.state === 'running') {
      this.playToneAt(230, this.ctx.currentTime + 0.075, 0.09, 'triangle', 0.14, 620);
    }
  }

  playClack(): void {
    this.tone(1120, 0.045, 'triangle', 0.14, 620);
  }

  playBass(): void {
    this.tone(115, 0.24, 'sine', 0.25, 44);
    this.tone(220, 0.12, 'triangle', 0.08, 70);
  }

  playScooter(): void {
    this.tone(180, 0.22, 'sawtooth', 0.08, 410);
  }

  playSlotTick(step = 0): void {
    const f = 420 + (step % 10) * 45;
    this.tone(f, 0.04, 'triangle', 0.09, f * 0.85);
  }

  playReelStop(): void {
    this.tone(320, 0.07, 'square', 0.08, 220);
  }

  playJackpot(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    notes.forEach((n, i) => {
      this.playToneAt(n, t + i * 0.055, 0.34, 'triangle', 0.17, n * 1.015);
    });
  }
}
