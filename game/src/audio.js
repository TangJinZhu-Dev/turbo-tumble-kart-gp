// Zero-dependency procedural WebAudio sound effects, continuous speed-reactive
// kart engine synthesizer, drift screech, and upbeat retro-arcade looping music.

import { clamp, PHYSICS } from './constants.js';

// Midi note to frequency helper
function midiToFreq(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

// Upbeat 16-step chord/melody patterns (non-fatiguing warm square/triangle synth)
const MELODY_PATTERN = [
  72, 0, 76, 79, 84, 0, 79, 76,
  74, 0, 77, 81, 86, 84, 81, 77,
  72, 0, 76, 79, 88, 0, 84, 79,
  79, 81, 83, 84, 86, 0, 79, 0,
];
const BASS_PATTERN = [
  48, 48, 60, 48, 48, 48, 60, 48,
  50, 50, 62, 50, 53, 53, 65, 53,
  48, 48, 60, 48, 45, 45, 57, 45,
  43, 43, 55, 43, 43, 47, 50, 55,
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.muted = false;
    this.ready = false;

    // Continuous engine + drift nodes
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.driftNoise = null;
    this.driftFilter = null;
    this.driftGain = null;

    // Sequencer state
    this.musicPlaying = false;
    this.musicKeyOffset = 0;
    this.stepIndex = 0;
    this.stepAccum = 0;
    this.tempoBpm = 132;
  }

  unlock() {
    if (this.ready) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.78;
      this.sfxBus.connect(this.master);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.24;
      this.musicBus.connect(this.master);

      this._initEngineNodes();
      this._initDriftNoise();
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  _initEngineNodes() {
    const ctx = this.ctx;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    this.engineOsc1 = ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;

    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 110;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxBus);

    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  _initDriftNoise() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    this.driftFilter = ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1350;
    this.driftFilter.Q.value = 2.6;

    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0.0001;

    src.connect(this.driftFilter);
    this.driftFilter.connect(this.driftGain);
    this.driftGain.connect(this.sfxBus);
    src.start();
    this.driftNoise = src;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setMusicState(playing, keyOffset = 0) {
    this.musicPlaying = playing;
    this.musicKeyOffset = keyOffset;
  }

  update(dt, playerKart, mode) {
    if (!this.ready || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Engine & drift continuous synthesis
    if (playerKart && (mode === 'racing' || mode === 'countdown')) {
      const ratio = clamp(Math.abs(playerKart.speed) / PHYSICS.maxSpeed, 0, 1.45);
      const boostLift = playerKart.boostTimer > 0 || playerKart.starTimer > 0 ? 1.24 : 1.0;
      const baseFreq = (52 + ratio * 128) * boostLift;

      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(220 + ratio * 920 * boostLift, now, 0.05);
      const targetVol = mode === 'countdown' ? 0.05 : 0.065 + ratio * 0.065;
      this.engineGain.gain.setTargetAtTime(targetVol, now, 0.05);

      const isDrifting = playerKart.drifting && playerKart.speed > 4500 && mode === 'racing';
      const driftVol = isDrifting ? 0.048 + playerKart.driftTier * 0.015 : 0.0001;
      const driftFreq = 1150 + playerKart.driftTier * 360;
      this.driftGain.gain.setTargetAtTime(driftVol, now, 0.04);
      this.driftFilter.frequency.setTargetAtTime(driftFreq, now, 0.05);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.driftGain.gain.setTargetAtTime(0.0001, now, 0.06);
    }

    // Background synth sequencer
    if (this.musicPlaying && !this.muted) {
      const tempo = playerKart && playerKart.lap === 3 ? this.tempoBpm * 1.1 : this.tempoBpm;
      const stepDuration = 60 / tempo / 2; // eighth notes
      this.stepAccum += dt;
      if (this.stepAccum >= stepDuration) {
        this.stepAccum -= stepDuration;
        this._playMusicStep(this.stepIndex, stepDuration);
        this.stepIndex = (this.stepIndex + 1) % MELODY_PATTERN.length;
      }
    }
  }

  _playMusicStep(step, dur) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const melNote = MELODY_PATTERN[step];
    const bassNote = BASS_PATTERN[step];

    if (melNote > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(melNote + this.musicKeyOffset);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.88);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + dur * 0.92);
    }

    if (bassNote > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToFreq(bassNote + this.musicKeyOffset);
      filter.type = 'lowpass';
      filter.frequency.value = 460;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + dur * 0.9);
    }

    // Soft rhythmic kick pulse on every 4th step
    if (step % 4 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      gain.gain.setValueAtTime(0.26, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  }

  _tone(freq, dur, type = 'sine', vol = 0.18, slideTo = null, delay = 0) {
    if (!this.ready || !this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  playMenuClick() {
    this._tone(540, 0.08, 'triangle', 0.16, 780);
  }

  playCountdown(step) {
    if (step > 0) {
      this._tone(440, 0.22, 'square', 0.15);
    } else {
      // Bright GO! triad
      this._tone(523.25, 0.36, 'sawtooth', 0.14);
      this._tone(659.25, 0.36, 'triangle', 0.15, null, 0.03);
      this._tone(783.99, 0.42, 'triangle', 0.16, null, 0.06);
      this._tone(1046.5, 0.48, 'sine', 0.14, null, 0.09);
    }
  }

  playHop() {
    this._tone(210, 0.09, 'triangle', 0.14, 340);
  }

  playDriftTier(tier) {
    const base = tier === 1 ? 520 : tier === 2 ? 680 : 880;
    this._tone(base, 0.12, 'triangle', 0.18, base * 1.35);
    this._tone(base * 1.5, 0.14, 'sine', 0.12, base * 1.8, 0.04);
  }

  playBoost(strong = false) {
    this._tone(strong ? 260 : 210, 0.38, 'sawtooth', 0.16, strong ? 820 : 620);
    this._tone(strong ? 520 : 420, 0.32, 'triangle', 0.14, strong ? 1120 : 860, 0.04);
  }

  playShortcut() {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((f, idx) => this._tone(f, 0.16, 'triangle', 0.18, f * 1.06, idx * 0.05));
    this._tone(293.66, 0.32, 'sawtooth', 0.12, 880, 0.02);
  }

  playItemPickup() {
    this._tone(587, 0.09, 'triangle', 0.17, 880);
    this._tone(880, 0.12, 'sine', 0.16, 1175, 0.07);
  }

  playRouletteTick() {
    this._tone(720 + Math.random() * 240, 0.04, 'square', 0.06);
  }

  playItemReady() {
    this._tone(659, 0.11, 'triangle', 0.16);
    this._tone(988, 0.18, 'triangle', 0.18, null, 0.08);
  }

  playBubbleFire() {
    this._tone(320, 0.18, 'sine', 0.20, 980);
    this._tone(640, 0.14, 'triangle', 0.12, 420, 0.05);
  }

  playOilDrop() {
    this._tone(260, 0.16, 'sine', 0.16, 110);
  }

  playShieldUp() {
    this._tone(440, 0.22, 'sine', 0.16, 880);
    this._tone(660, 0.26, 'triangle', 0.14, 1320, 0.06);
  }

  playShieldBreak() {
    this._tone(780, 0.18, 'sawtooth', 0.14, 240);
  }

  playRainbowStar() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, idx) => this._tone(f, 0.16, 'triangle', 0.15, null, idx * 0.055));
  }

  playLightning() {
    this._tone(920, 0.32, 'sawtooth', 0.18, 90);
    this._tone(480, 0.36, 'square', 0.12, 65, 0.06);
  }

  playSpinOut() {
    this._tone(620, 0.45, 'sawtooth', 0.16, 180);
    this._tone(490, 0.40, 'triangle', 0.12, 150, 0.12);
  }

  playBump() {
    this._tone(150, 0.12, 'triangle', 0.22, 55);
  }

  playReset() {
    this._tone(360, 0.22, 'sine', 0.14, 720);
  }

  playLap(isFinal) {
    const notes = isFinal ? [587, 740, 880, 1175] : [523, 659, 784];
    notes.forEach((f, idx) => this._tone(f, 0.2, 'triangle', 0.18, null, idx * 0.08));
  }

  playFinish(rank) {
    const win = rank <= 3;
    const arp = win
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [440, 523.25, 587.33, 659.25];
    arp.forEach((f, idx) => {
      this._tone(f, 0.34, 'triangle', 0.18, null, idx * 0.09);
      this._tone(f * 0.5, 0.34, 'sine', 0.1, null, idx * 0.09);
    });
  }
}
