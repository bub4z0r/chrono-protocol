const BASS_PROG_HZ = [
  73.42, // D2
  58.27, // Bb1
  49.0, // G1
  55.0, // A1
];

const ARP_RATIOS = [1, 1.1892, 1.4983, 2, 1.4983, 1.1892, 1.3348, 1.7818];
const LEAD_NOTES = [
  293.66, 349.23, 440.0, 392.0,
  233.08, 293.66, 349.23, 293.66,
  196.0, 293.66, 392.0, 349.23,
  220.0, 261.63, 329.63, 440.0,
];

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFb: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private activeTimelines = 1;
  private playingMusic = false;
  private nextStepTime = 0;
  private stepIdx = 0;
  private schedulerId: number | null = null;

  constructor(muted = false) {
    this.muted = muted;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.34;
        this.musicGain.connect(this.masterGain);

        this.delayNode = this.ctx.createDelay(0.6);
        this.delayNode.delayTime.value = 0.181; // dotted 8th-ish at 124 BPM
        this.delayFb = this.ctx.createGain();
        this.delayFb.gain.value = 0.3;
        const delayFilter = this.ctx.createBiquadFilter();
        delayFilter.type = 'lowpass';
        delayFilter.frequency.value = 2600;
        this.delayNode.connect(delayFilter);
        delayFilter.connect(this.delayFb);
        this.delayFb.connect(this.delayNode);
        delayFilter.connect(this.musicGain);

        // Precompute short noise buffer for snares/hats/sparks
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr * 0.5, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.playingMusic && this.ctx) {
      this.startMusic();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.42, this.ctx.currentTime, 0.03);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setTimelineCount(count: number): void {
    this.activeTimelines = Math.max(1, count);
  }

  startMusic(): void {
    if (!this.ctx || this.playingMusic) return;
    this.playingMusic = true;
    this.nextStepTime = this.ctx.currentTime + 0.08;
    this.schedulerId = window.setInterval(() => this.schedule(), 40);
  }

  stopMusic(): void {
    this.playingMusic = false;
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private schedule(): void {
    if (!this.ctx || !this.playingMusic || this.ctx.state !== 'running') return;
    const stepDur = 60 / 124 / 4; // 16th note at 124 BPM
    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.triggerStep(this.stepIdx, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 64;
    }
  }

  private triggerStep(step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const bar = Math.floor(step / 16) % 4;
    const stepInBar = step % 16;
    const rootHz = BASS_PROG_HZ[bar];

    // Layer 1 (1+ timelines): Analog pulse sub-bass on 8ths
    if (stepInBar % 2 === 0) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const octaveBoost = stepInBar % 4 === 2 ? 2 : 1;
      osc.frequency.setValueAtTime(rootHz * octaveBoost, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(stepInBar % 4 === 0 ? 520 : 340, time);
      filter.frequency.exponentialRampToValueAtTime(110, time + stepDur * 1.8);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.24, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.85);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + stepDur * 2);
    }

    // Layer 2 (2+ timelines): Stereo 16th-note arpeggiator with delay
    if (this.activeTimelines >= 2 && this.delayNode) {
      const ratio = ARP_RATIOS[stepInBar % ARP_RATIOS.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(rootHz * 4 * ratio, time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.095, time + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 0.9);
      osc.connect(gain);
      gain.connect(this.musicGain);
      gain.connect(this.delayNode);
      osc.start(time);
      osc.stop(time + stepDur);
    }

    // Layer 3 (3+ timelines): Punchy synthwave kick/snare/hats
    if (this.activeTimelines >= 3) {
      if (stepInBar % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(138, time);
        osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);
        gain.gain.setValueAtTime(0.45, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(time);
        osc.stop(time + 0.24);
      }
      if ((stepInBar === 4 || stepInBar === 12) && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1850;
        filter.Q.value = 0.8;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.22, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        src.start(time);
        src.stop(time + 0.18);
      }
      if (stepInBar % 2 === 1 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 7200;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.06, time);
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);
        src.start(time);
        src.stop(time + 0.05);
      }
    }

    // Layer 4 (4+ timelines): Detuned supersaw lead motif
    if (this.activeTimelines >= 4 && stepInBar % 4 === 0 && this.delayNode) {
      const note = LEAD_NOTES[(bar * 4 + Math.floor(stepInBar / 4)) % LEAD_NOTES.length];
      for (const detune of [-9, 9]) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(note, time);
        osc.detune.setValueAtTime(detune, time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1900, time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(0.055, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 3.6);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.delayNode);
        osc.start(time);
        osc.stop(time + stepDur * 3.8);
      }
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playFire(friendly = true): void {
    if (friendly) {
      this.tone(860, 210, 0.08, 'triangle', 0.14);
    } else {
      this.tone(360, 120, 0.11, 'sawtooth', 0.11);
    }
  }

  playBounce(remaining = 0): void {
    const base = 700 + (3 - Math.min(3, remaining)) * 240;
    this.tone(base, base * 1.35, 0.09, 'sine', 0.16);
  }

  playShieldBlock(): void {
    this.tone(1400, 920, 0.05, 'sine', 0.07);
  }

  playShieldReflect(): void {
    this.tone(520, 1480, 0.14, 'triangle', 0.24);
    this.tone(1040, 2100, 0.12, 'sine', 0.14);
  }

  playDash(): void {
    this.tone(320, 960, 0.12, 'sine', 0.18);
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3600, now + 0.14);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  playPlateOn(): void {
    this.tone(440, 660, 0.1, 'triangle', 0.18);
    this.tone(660, 880, 0.14, 'sine', 0.1);
  }

  playCoreHit(): void {
    this.tone(240, 90, 0.12, 'square', 0.14);
  }

  playArmorBlock(): void {
    this.tone(280, 190, 0.08, 'square', 0.1);
  }

  playChronoShatter(): void {
    this.tone(587.33, 1174.66, 0.24, 'triangle', 0.24);
    this.tone(880, 1760, 0.34, 'sine', 0.18);
    this.tone(190, 40, 0.35, 'sawtooth', 0.22);
  }

  playTimelineShift(): void {
    this.tone(523.25, 1046.5, 0.26, 'sine', 0.2);
    this.tone(783.99, 1567.98, 0.3, 'triangle', 0.16);
  }

  playRewind(): void {
    this.tone(1100, 170, 0.28, 'sawtooth', 0.16);
    this.tone(740, 120, 0.34, 'triangle', 0.14);
  }

  playVictory(): void {
    const notes = [293.66, 369.99, 440, 587.33, 880];
    notes.forEach((hz, idx) => {
      setTimeout(() => this.tone(hz, hz * 1.01, 0.36, 'triangle', 0.18), idx * 75);
    });
  }

  playDeath(): void {
    this.tone(260, 55, 0.32, 'sawtooth', 0.22);
  }
}
