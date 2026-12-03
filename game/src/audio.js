// All sound is synthesized live with Web Audio: an engine hum that climbs
// with speed, a skid hiss, countdown beeps and a finish fanfare. No audio
// files, no network, and nothing to load before the race starts.
import { AUDIO } from './config.js';

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.skidSource = null;
    this.skidGain = null;
    this.muted = false;
    this.started = false;
  }

  /** Create the context on a user gesture; browsers block sound before one. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : AUDIO.masterGain;
    this.master.connect(this.ctx.destination);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = AUDIO.engineBaseHz;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = AUDIO.engineBaseHz * 1.5;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    const noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = noise;
    this.skidSource.loop = true;
    const skidFilter = this.ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1100;
    skidFilter.Q.value = 0.8;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(skidFilter);
    skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.skidSource.start();
    this.started = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : AUDIO.masterGain;
  }

  /** Engine pitch and skid volume follow the player's car each frame. */
  update(speed, topSpeed, drifting, offTrack, racing) {
    if (!this.ctx || !this.started) return;
    const ratio = Math.min(1, Math.abs(speed) / topSpeed);
    const hz = AUDIO.engineBaseHz + (AUDIO.engineTopHz - AUDIO.engineBaseHz) * ratio;
    const now = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(hz, now, 0.05);
    this.engineOsc2.frequency.setTargetAtTime(hz * 1.494, now, 0.05);
    this.engineGain.gain.setTargetAtTime(racing ? 0.05 + ratio * 0.06 : 0, now, 0.1);
    const skid = drifting || offTrack ? 0.09 : 0;
    this.skidGain.gain.setTargetAtTime(skid, now, 0.08);
  }

  beep(freq, seconds, when = 0) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.05);
  }

  countdownTick(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.18);
  }

  /** A short rising arpeggio for the chequered flag. */
  fanfare() {
    [523, 659, 784, 1047].forEach((freq, i) => this.beep(freq, 0.35, i * 0.14));
  }

  /** A soft two-note chime when a lap is banked. */
  lapChime() {
    this.beep(660, 0.16);
    this.beep(880, 0.22, 0.12);
  }
}
